import { Column } from '@watchlist/game-record-writer';
import { SheetApiError, type SheetApi } from '@watchlist/sheet-api';
import { isApplied } from './appliedLog';
import type { NotifiedGame } from './notification';
import { appendSaleCuts, formatSaleCuts } from './saleCuts';

/** The `STEAM` header the cuts are appended to. */
export const saleCutsColumn = Column.sale;
const nameColumn = Column.name;

/** What a run does with one game of the notification. */
export type PlannedGame = {
    game: NotifiedGame;
    appId: number | null;
} & (
    | {
        action: 'write';
        /** 1-based `STEAM` row. */
        row: number;
        sheetName: string;
        /** What the notification adds, e.g. `90, !92`. */
        cuts: string;
        before: string;
        after: string;
    }
    | { action: 'skip'; reason: string }
);

export interface PlanOptions {
    notificationId: string;
    games: readonly NotifiedGame[];
    /** ITAD game id → its Steam app ids (`resolveSteamAppIds`). */
    steamAppIds: ReadonlyMap<string, readonly number[]>;
    /** `parseAppliedLog` of the local log. */
    applied: ReadonlySet<string>;
    sheetApi: Pick<SheetApi, 'readRow'>;
    /** How many rows are read at once. */
    concurrency?: number;
}

function cellText(value: string | number | undefined): string {
    return String(value ?? '').trim();
}

/** The row of the first of `appIds` the sheet has, with that app id; `null` when it has none. */
async function findRow(appIds: readonly number[], sheetApi: PlanOptions['sheetApi']) {
    for (const appId of appIds) {
        try {
            return { appId, ...(await sheetApi.readRow(appId, [nameColumn, saleCutsColumn])) };
        } catch (error) {
            if (!(error instanceof SheetApiError && error.code === 'not-found')) {
                throw error;
            }
        }
    }
    return null;
}

async function planGame(game: NotifiedGame, options: PlanOptions): Promise<PlannedGame> {
    const appIds = game.itadId ? (options.steamAppIds.get(game.itadId) ?? []) : [];
    const skip = (reason: string, appId = appIds[0] ?? null): PlannedGame => ({ game, appId, action: 'skip', reason });
    if (!game.itadId) {
        return skip('頁面上沒有 ITAD id');
    }
    if (appIds.length === 0) {
        return skip('ITAD 對不到 Steam AppID');
    }
    const cuts = formatSaleCuts(game.deals);
    if (cuts === null) {
        return skip('頁面上沒有折扣');
    }
    const done = appIds.find(appId => isApplied(options.applied, options.notificationId, appId));
    if (done !== undefined) {
        return skip('這張通知已經寫過', done);
    }
    const found = await findRow(appIds, options.sheetApi);
    if (!found) {
        return skip(`STEAM 沒有這款（AppID ${appIds.join('、')}）`);
    }
    const before = cellText(found.values[saleCutsColumn]);
    return {
        game, appId: found.appId, action: 'write', row: found.row, sheetName: cellText(found.values[nameColumn]), cuts, before,
        after: appendSaleCuts(before, cuts),
    };
}

/** What to write for each game, in the notification's order; reads each game's row, writes nothing. */
export async function planSales(options: PlanOptions): Promise<PlannedGame[]> {
    const results: PlannedGame[] = new Array<PlannedGame>(options.games.length);
    let next = 0;
    async function worker(): Promise<void> {
        while (next < options.games.length) {
            const index = next++;
            results[index] = await planGame(options.games[index]!, options);
        }
    }
    await Promise.all(Array.from({ length: Math.max(1, options.concurrency ?? 4) }, worker));
    return results;
}

/**
 * Write the planned games one at a time, each to the row it was read from (refused if rows moved
 * since), calling `onWritten` after each so the log is kept before the next write.
 * Stops at the first failure.
 */
export async function applySales(
    planned: readonly PlannedGame[],
    sheetApi: Pick<SheetApi, 'updateRowByNumber'>,
    onWritten: (game: PlannedGame & { action: 'write' }) => Promise<void> | void,
): Promise<void> {
    for (const game of planned) {
        if (game.action !== 'write' || game.appId === null) {
            continue;
        }
        await sheetApi.updateRowByNumber(game.row, game.appId, { [saleCutsColumn]: game.after });
        await onWritten(game);
    }
}
