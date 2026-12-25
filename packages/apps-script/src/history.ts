/**
 * Moving or copying a game from `STEAM` to the `歷史` worksheet: the cells of its new row, from the old one.
 * Both worksheets locate columns by their header names, never by letter.
 */
import { Column } from '@watchlist/game-record-writer';

import type { CellValue } from './dump';

export const historyWorksheetName = '歷史';
/** A moved game goes in a blank row inserted here; the rows from here move down one. */
export const historyInsertRow = 31;

/** `STEAM` column that only the move reads: the stores the game is owned on besides Steam, e.g. `Ep`. */
export const ownedStoresColumn = '已有序號';

/** `歷史` header names the new row gets; the others stay blank. */
export const HistoryColumn = {
    /** The same `=HYPERLINK(...)` formula as in `STEAM`. */
    name: '名稱',
    category: '類別',
    expectation: '期待',
    owned: 'Owned',
    note: '註記',
    year: '年份',
} as const;

/** A menu item that puts a `STEAM` game in `歷史`: everything the items do differently. */
export interface HistoryAction {
    /** What the item does, as its messages say it. */
    verb: string;
    /** Whether the game is now owned on Steam, so Owned starts with `O`. */
    ownedOnSteam: boolean;
    /** The whole 註記, or null to join it from `STEAM`'s 評價度, 特 and 備註. */
    fixedNote: string | null;
    /** Whether the `STEAM` row is deleted afterwards. */
    deletesSource: boolean;
}

export const moveAction: HistoryAction = { verb: '搬', ownedOnSteam: true, fixedNote: null, deletesSource: true };
/** The game stays in `STEAM`, with its notes there. */
export const copyAction: HistoryAction = { verb: '複製', ownedOnSteam: false, fixedNote: '-', deletesSource: false };

/** A moved game is owned on Steam; other stores follow it, e.g. `O, Ep`. */
const steamOwnedMark = 'O';
/** 期待 left for the user to fill in later: this, then `STEAM`'s want level, e.g. `期待度2`. */
export const expectationTodoPrefix = '期待度';

/** A `歷史` cell to write, by header name; `formula` only for the name. */
export type HistoryWrite =
    | { header: string; value: string | number }
    | { header: string; formula: string };

/** A refusal shown to the user as it is. */
export class MoveError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'MoveError';
    }
}

/** The 0-based column of `header`, refusing a worksheet without it. */
export function requireColumn(columns: ReadonlyMap<string, number>, header: string, worksheet: string): number {
    const index = columns.get(header);
    if (index === undefined) {
        throw new MoveError(`「${worksheet}」工作表沒有「${header}」欄。`);
    }
    return index;
}

function text(cell: CellValue | undefined): string {
    return cell === undefined || cell instanceof Date ? '' : String(cell).trim();
}

/**
 * The year of 上市: a date cell in the spreadsheet's time zone, else the first 4-digit year in its text.
 *
 * @param formatYear Formats a date cell's year in the spreadsheet's time zone.
 * @returns `''` when there is no year, e.g. for `Coming soon`.
 */
export function releaseYear(cell: CellValue | undefined, formatYear: (date: Date) => string): number | '' {
    const yearText = cell instanceof Date ? formatYear(cell) : /\d{4}/.exec(text(cell))?.[0];
    return yearText ? Number(yearText) : '';
}

/**
 * 期待 from what the user typed: a number stays a number; blank leaves a marker to fill in later.
 *
 * @param wantLevel `STEAM`'s 購買/期待度1~5, shown in the prompt and kept in the marker.
 */
export function parseExpectation(input: string, wantLevel: CellValue | undefined): string | number {
    const trimmed = input.trim();
    if (!trimmed) {
        return `${expectationTodoPrefix}${text(wantLevel)}`;
    }
    return Number.isFinite(Number(trimmed)) ? Number(trimmed) : trimmed;
}

/** One game of `歷史`: its row, its name as shown, and the app id its name links, if any. */
export interface HistoryEntry {
    row: number;
    name: string;
    appId: number | null;
}

/**
 * How sure a `歷史` row is the same game, strongest first:
 * - `appId`: its name links the same app id.
 * - `name`: one `/`-separated part of the names is the same.
 * - `similar`: one part holds the other as whole words, e.g. `Monster Train` in `Monster Train 2`.
 *   Only shown: on the sheet's data about half are other games, e.g. `Haven` for `Space Haven`.
 */
export type MatchKind = 'appId' | 'name' | 'similar';

export interface HistoryMatch extends HistoryEntry {
    kind: MatchKind;
}

const matchRank: Record<MatchKind, number> = { appId: 0, name: 1, similar: 2 };

/** Case, full-width letters and runs of spaces do not tell names apart. */
function nameParts(name: string): string[] {
    return name.split('/')
        .map(part => part.normalize('NFKC').toLowerCase().replace(/\s+/g, ' ').trim())
        .filter(Boolean);
}

/** `part` within `whole`, not inside a longer word: `lost` in `lost in play`, not `urbo` in `turbo`. */
function holdsWords(whole: string, part: string): boolean {
    const isWordCharacter = (character: string | undefined) => character !== undefined && /[a-z0-9]/.test(character);
    for (let at = whole.indexOf(part); at !== -1; at = whole.indexOf(part, at + 1)) {
        if (!isWordCharacter(whole[at - 1]) && !isWordCharacter(whole[at + part.length])) {
            return true;
        }
    }
    return false;
}

function matchKind(appId: number, parts: readonly string[], entry: HistoryEntry): MatchKind | null {
    if (entry.appId === appId) {
        return 'appId';
    }
    const entryParts = nameParts(entry.name);
    if (parts.some(part => entryParts.includes(part))) {
        return 'name';
    }
    const overlaps = parts.some(part => entryParts.some(entryPart => {
        const [shorter, longer] = part.length <= entryPart.length ? [part, entryPart] : [entryPart, part];
        return shorter.length >= 2 && holdsWords(longer, shorter);
    }));
    return overlaps ? 'similar' : null;
}

/**
 * The `歷史` rows that may be the moving game.
 *
 * @param name The `STEAM` name as shown, aliases separated by `/`.
 * @returns `target`: the topmost row of the strongest kind, when it is `appId` or `name`; the move inserts
 *          above it, next to the game's earlier record. `others`: every other match, strongest first.
 */
export function findInHistory(
    name: string,
    appId: number,
    entries: readonly HistoryEntry[],
): { target: HistoryMatch | null; others: HistoryMatch[] } {
    const parts = nameParts(name);
    const matches = entries
        .flatMap(entry => {
            const kind = matchKind(appId, parts, entry);
            return kind ? [{ ...entry, kind }] : [];
        })
        .sort((a, b) => matchRank[a.kind] - matchRank[b.kind] || a.row - b.row);
    const [first, ...rest] = matches;
    return first && first.kind !== 'similar' ? { target: first, others: rest } : { target: null, others: matches };
}

const matchLabels: Record<MatchKind, string> = { appId: '同一個 AppID', name: '名稱相同', similar: '名稱相似' };
/** Other matches the prompt lists; the rest are counted. */
const listedOthers = 3;

/**
 * The prompt's text: the want level to go by, then where the row goes and any other matches.
 */
export function describeMove(wantLevel: string, { target, others }: ReturnType<typeof findInHistory>): string {
    const lines = [`購買/期待度：${wantLevel}`];
    if (target) {
        lines.push(`${historyWorksheetName}已有：第 ${target.row} 列「${target.name}」（${matchLabels[target.kind]}），插在它上面`);
    }
    if (others.length) {
        const listed = others.slice(0, listedOthers).map(match => `第 ${match.row} 列「${match.name}」（${matchLabels[match.kind]}）`);
        const more = others.length > listedOthers ? `等 ${others.length} 筆` : '';
        lines.push(`${target ? '另外' : `插在第 ${historyInsertRow} 列；`}也有：${listed.join('、')}${more}`);
    }
    return lines.join('\n');
}

/**
 * The cells of the game's `歷史` row.
 *
 * @param columns `STEAM` header names to 0-based columns.
 * @param cells The `STEAM` row's values (`Range.getValues()`).
 * @param nameFormula The `STEAM` row's name formula, copied as it is so the link goes along.
 */
export function planHistoryRow(
    action: HistoryAction,
    columns: ReadonlyMap<string, number>,
    cells: readonly CellValue[],
    nameFormula: string,
    expectation: string | number,
    formatYear: (date: Date) => string,
): HistoryWrite[] {
    const cell = (header: string) => cells[requireColumn(columns, header, 'STEAM')];
    const owned = [action.ownedOnSteam ? steamOwnedMark : '', text(cell(ownedStoresColumn))].filter(Boolean);
    // 評價度，特，備註, skipping blanks; the year goes in 年份.
    const note = [Column.reviewScore, Column.special, Column.detail].map(header => text(cell(header))).filter(Boolean);
    return [
        { header: HistoryColumn.name, formula: nameFormula },
        { header: HistoryColumn.category, value: text(cell(Column.mode)) },
        { header: HistoryColumn.expectation, value: expectation },
        { header: HistoryColumn.owned, value: owned.join(', ') },
        { header: HistoryColumn.note, value: action.fixedNote ?? note.join('，') },
        { header: HistoryColumn.year, value: releaseYear(cell(Column.releaseDate), formatYear) },
    ];
}
