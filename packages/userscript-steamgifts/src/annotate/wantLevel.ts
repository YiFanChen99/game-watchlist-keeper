import type { SheetGame } from './types';

/**
 * The lowest numeric 購買/期待度 of the matched games, e.g. 2 for `W3/2` or `W2-已有`;
 * null when none is numeric, e.g. `W-No`.
 */
export function wantLevelOf(games: SheetGame[]): number | null {
    const levels = games.map(game => Number.parseInt(String(game.K), 10)).filter(level => Number.isInteger(level));
    return levels.length ? Math.min(...levels) : null;
}
