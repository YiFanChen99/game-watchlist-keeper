import { describe, expect, it } from 'vitest';

import { effectiveLevelOf } from '../../src/filter/effectiveLevel';

const week = 7 * 24 * 60;

const levelOf = (accountLevel: number, durationMinutes: number | null = week, regionCount: number | null = null) =>
    effectiveLevelOf({ accountLevel, durationMinutes, regionCount }).level;

/** The effective level for each required level from none to Lv5. */
const levelsOf = (durationMinutes: number | null, regionCount: number | null = null) =>
    [0, 1, 2, 3, 4, 5].map(accountLevel => levelOf(accountLevel, durationMinutes, regionCount));

describe('effectiveLevelOf', () => {
    it('is the required level when nothing adjusts it', () => {
        expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map(level => levelOf(level))).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    });

    it('counts the time to enter as the level of the shortest bound it is within', () => {
        const levels = [60, 70, 71, 180, 181, 720, 721].map(minutes => levelOf(0, minutes));
        expect(levels).toEqual([5, 5, 3, 3, 1, 1, 0]);
    });

    it('counts the regions as the level of the narrowest bound they are within', () => {
        const levels = [1, 3, 4, 30, 31, 90, 91, 240, 241, 243].map(regions => levelOf(0, week, regions));
        expect(levels).toEqual([7, 7, 5, 5, 3, 3, 1, 1, 0, 0]);
    });

    it('multiplies the shares, so a higher required level is raised by a different amount', () => {
        expect(levelsOf(720)).toEqual([1, 2, 4, 4, 5, 6]);
        expect(levelsOf(180)).toEqual([3, 4, 6, 6, 6, 7]);
        expect(levelsOf(60)).toEqual([5, 6, 7, 7, 7, 8]);
        expect(levelsOf(week, 240)).toEqual(levelsOf(720));
    });

    it('multiplies a short time and a region restriction together', () => {
        // 44% × 75% = 33%, closest to Lv4's 38%.
        expect(levelOf(0, 180, 240)).toBe(4);
        // 75% × 44% × 75% = 25%, closest to Lv5's 27%.
        expect(levelOf(1, 180, 240)).toBe(5);
    });

    it('adjusts nothing for an unknown duration, and an unknown or empty region count', () => {
        expect(levelOf(2, null, null)).toBe(2);
        expect(levelOf(2, week, 0)).toBe(2);
    });

    it('explains the shares and the closest level', () => {
        expect(effectiveLevelOf({ accountLevel: 1, durationMinutes: 170, regionCount: null }).explanation)
            .toBe('Lv1 75% × 3 小時內 44% = 33%\n最接近 Lv4（38%）');
        expect(effectiveLevelOf({ accountLevel: 5, durationMinutes: 60, regionCount: 100 }).explanation)
            .toBe('Lv5 27% × 70 分內 27% × 開放 100 區 75% = 5.5%\n最接近 Lv8（5%）');
        // A single share has no product to show.
        expect(effectiveLevelOf({ accountLevel: 0, durationMinutes: week, regionCount: 60 }).explanation)
            .toBe('開放 60 區 44%\n最接近 Lv3（44%）');
    });
});
