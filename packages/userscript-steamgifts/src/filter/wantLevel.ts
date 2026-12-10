import type { SheetGame } from '../types';

/** The list row attribute that carries the want level from the annotation to the filter. */
const wantLevelDataKey = 'ekkoWant';

/**
 * The lowest numeric 購買/期待度 of the matched games, e.g. 2 for `W3/2` or `W2-已有`;
 * null when none is numeric, e.g. `W-No`.
 */
export function wantLevelOf(games: SheetGame[]): number | null {
    const levels = games.map(game => Number.parseInt(String(game.K), 10)).filter(level => Number.isInteger(level));
    return levels.length ? Math.min(...levels) : null;
}

/** Writes the want level on a list row as `data-ekko-want`; removes it when there is no level. */
export function writeWantLevel(row: HTMLElement, level: number | null): void {
    if (level === null) {
        delete row.dataset[wantLevelDataKey];
    } else {
        row.dataset[wantLevelDataKey] = String(level);
    }
}

/** The want level written on a list row, or null when there is none or it is not an integer. */
export function readWantLevel(row: HTMLElement): number | null {
    const value = row.dataset[wantLevelDataKey];
    if (value === undefined) {
        return null;
    }
    const level = Number(value);
    return Number.isInteger(level) ? level : null;
}
