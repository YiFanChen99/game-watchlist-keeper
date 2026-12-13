import { describe, expect, it } from 'vitest';

import type { SheetGame } from '../../src/annotate/types';
import { wantLevelOf } from '../../src/annotate/wantLevel';

const today = new Date().toDateString();

describe('wantLevelOf', () => {
    const game = (K: SheetGame['K']): SheetGame => ({ B: 'Game', K, G: today });

    it('takes the lowest numeric level of the matched games', () => {
        expect(wantLevelOf([game(3), game(2)])).toBe(2);
    });

    it('reads the level of an owned game, e.g. 2 for `2-已有`', () => {
        expect(wantLevelOf([game('2-已有')])).toBe(2);
    });

    it('is null when no matched game has a numeric level', () => {
        expect(wantLevelOf([game('No')])).toBeNull();
        expect(wantLevelOf([])).toBeNull();
    });
});
