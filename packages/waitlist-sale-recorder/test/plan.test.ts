import { SheetApiError, type RowResponse, type RowValues } from '@watchlist/sheet-api';
import { describe, expect, it, vi } from 'vitest';
import { appliedLogLine, isApplied, parseAppliedLog } from '../src/appliedLog';
import type { NotifiedGame } from '../src/notification';
import { applySales, planSales, type PlannedGame } from '../src/plan';

const notificationId = '01900000-0000-7000-8000-000000000000';

function game(name: string, itadId: string | null, deals: NotifiedGame['deals']): NotifiedGame {
    return { name, slug: name.toLowerCase(), itadId, deals };
}

const steam = (cut: number) => ({ cut, price: 1, shop: 'Steam' });

/** Sheet rows by app id: [row, 名稱, 特賣]. */
function fakeSheet(rows: Record<number, [number, string, string | number]>) {
    return {
        readRow: vi.fn((appId: number): Promise<RowResponse> => {
            const found = rows[appId];
            if (!found) {
                return Promise.reject(new SheetApiError('not-found'));
            }
            return Promise.resolve({ row: found[0], values: { 名稱: found[1], 特賣: found[2] } });
        }),
    };
}

describe('planSales', () => {
    it('appends to each game\'s row, and says why a game is skipped', async () => {
        const games = [
            game('Forager', 'a', [steam(70)]),
            game('Dome Keeper', 'b', [{ cut: 92, price: 0.5, shop: 'Gamesporium' }, steam(90)]),
            game('No Banner', null, [steam(50)]),
            game('Not On Steam', 'c', [steam(50)]),
            game('Not In Sheet', 'd', [steam(50)]),
            game('Done Before', 'e', [steam(50)]),
            game('Moved Store Page', 'f', [steam(76)]),
        ];
        const steamAppIds = new Map([['a', [1]], ['b', [2]], ['d', [4]], ['e', [5]], ['f', [60, 61]]]);
        const applied = parseAppliedLog(appliedLogLine(notificationId, 5, new Date(0), '50'));
        const sheetApi = fakeSheet({
            1: [10, 'Forager', 60], 2: [11, 'Dome Keeper / 圓頂', ''], 5: [12, 'Done Before', '50'], 61: [13, 'Moved Store Page', ''],
        });

        const planned = await planSales({ notificationId, games, steamAppIds, applied, sheetApi, concurrency: 2 });

        expect(planned.map(entry => entry.action === 'write'
            ? [entry.game.name, entry.row, entry.sheetName, entry.before, entry.after]
            : [entry.game.name, entry.reason])).toEqual([
            ['Forager', 10, 'Forager', '60', '60, 70'],
            ['Dome Keeper', 11, 'Dome Keeper / 圓頂', '', '90, !92'],
            ['No Banner', '頁面上沒有 ITAD id'],
            ['Not On Steam', 'ITAD 對不到 Steam AppID'],
            ['Not In Sheet', 'STEAM 沒有這款（AppID 4）'],
            ['Done Before', '這張通知已經寫過'],
            ['Moved Store Page', 13, 'Moved Store Page', '', '76'],
        ]);
        expect(planned.at(-1)?.appId).toBe(61);
        expect(sheetApi.readRow).not.toHaveBeenCalledWith(5, expect.anything());
    });

    it('fails on other sheet errors', async () => {
        const sheetApi = { readRow: vi.fn(() => Promise.reject(new SheetApiError('unauthorized'))) };
        await expect(planSales({
            notificationId, games: [game('Forager', 'a', [steam(70)])], steamAppIds: new Map([['a', [1]]]), applied: new Set(), sheetApi,
        })).rejects.toThrow('unauthorized');
    });
});

describe('applySales', () => {
    const write = (name: string, appId: number, row: number, after: string): PlannedGame => ({
        game: game(name, 'x', []), appId, action: 'write', row, sheetName: name, cuts: after, before: '', after,
    });

    it('writes each planned row in order, then reports it, skipping the skipped games', async () => {
        const calls: string[] = [];
        const sheetApi = {
            updateRowByNumber: vi.fn((row: number, appId: number, values: RowValues) => {
                calls.push(`write ${row} ${appId} ${values['特賣']}`);
                return Promise.resolve({ row });
            }),
        };
        await applySales([
            write('A', 1, 10, '70'),
            { game: game('B', null, []), appId: null, action: 'skip', reason: 'x' },
            write('C', 3, 12, '60, 50'),
        ], sheetApi, entry => {
            calls.push(`logged ${entry.appId}`);
        });
        expect(calls).toEqual(['write 10 1 70', 'logged 1', 'write 12 3 60, 50', 'logged 3']);
    });

    it('stops at the first failed write', async () => {
        const onWritten = vi.fn();
        const sheetApi = { updateRowByNumber: vi.fn(() => Promise.reject(new SheetApiError('not-found'))) };
        await expect(applySales([write('A', 1, 10, '70'), write('C', 3, 12, '50')], sheetApi, onWritten)).rejects.toThrow('not-found');
        expect(sheetApi.updateRowByNumber).toHaveBeenCalledTimes(1);
        expect(onWritten).not.toHaveBeenCalled();
    });
});

describe('appliedLog', () => {
    it('reads back the lines it writes, per notification', () => {
        const text = appliedLogLine(notificationId, 751780, new Date('2026-12-24T00:00:00Z'), '90, !92') + '\r\n';
        expect(text).toBe(`${notificationId}\t751780\t2026-12-24T00:00:00.000Z\t90, !92\n\r\n`);
        const applied = parseAppliedLog(text);
        expect(isApplied(applied, notificationId, 751780)).toBe(true);
        expect(isApplied(applied, notificationId, 1)).toBe(false);
        expect(isApplied(applied, 'another', 751780)).toBe(false);
    });
});
