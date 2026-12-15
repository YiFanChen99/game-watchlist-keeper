import { describe, expect, it } from 'vitest';

import { effectiveAccountLevel, regionLevelOf } from '../../src/filter/regionLevels';
import type { GiveawayRow } from '../../src/page/giveawayRows';

const row: GiveawayRow = { entered: false, accountLevel: 0, regionRestricted: true, regionCount: null, wantLevel: 3 };

describe('regionLevelOf', () => {
    it('counts each region count as the level of the narrowest bound it is within', () => {
        const levels = [1, 3, 4, 30, 31, 90, 91, 240, 241, 249].map(count => [count, regionLevelOf(count)]);
        expect(levels).toEqual([[1, 6], [3, 6], [4, 4], [30, 4], [31, 3], [90, 3], [91, 1], [240, 1], [241, 0], [249, 0]]);
    });

    it('counts no count, or 0, as no level', () => {
        expect(regionLevelOf(null)).toBe(0);
        expect(regionLevelOf(0)).toBe(0);
    });
});

describe('effectiveAccountLevel', () => {
    it('takes the higher of the required level and the regions\' level, without adding them', () => {
        expect(effectiveAccountLevel({ ...row, accountLevel: 2, regionCount: 30 })).toBe(4);
        expect(effectiveAccountLevel({ ...row, accountLevel: 5, regionCount: 30 })).toBe(5);
        expect(effectiveAccountLevel({ ...row, accountLevel: 1, regionCount: 200 })).toBe(1);
        expect(effectiveAccountLevel({ ...row, accountLevel: 2, regionCount: null })).toBe(2);
    });
});
