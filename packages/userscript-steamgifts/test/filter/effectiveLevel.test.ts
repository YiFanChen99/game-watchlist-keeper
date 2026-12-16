import { describe, expect, it } from 'vitest';

import { effectiveLevelOf } from '../../src/filter/effectiveLevel';

const week = 7 * 24 * 60;

const levelOf = (accountLevel: number, durationMinutes: number | null = week, regionCount: number | null = null, copies = 1) =>
    effectiveLevelOf({ accountLevel, durationMinutes, regionCount, copies }).level;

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

    it('counts several copies by the entrants left for each, N ** -0.75', () => {
        const levels = [1, 2, 3, 4, 5, 10, 20, 50, 1200].map(copies => levelOf(0, week, null, copies));
        expect(levels).toEqual([0, 2, 3, 4, 5, 6, 7, 8, 10]);
        // 75% × 44% = 33%, closest to Lv4's 38%.
        expect(levelOf(1, week, null, 3)).toBe(4);
        // 27% × 59% = 16%, closest to Lv6's 17%.
        expect(levelOf(0, 60, null, 2)).toBe(6);
    });

    it('adjusts nothing for an unknown duration, and an unknown or empty region count', () => {
        expect(levelOf(2, null, null)).toBe(2);
        expect(levelOf(2, week, 0)).toBe(2);
    });

    it('names the required level and the bounds it is made of', () => {
        const criteriaOf = (accountLevel: number, durationMinutes: number, regionCount: number | null, copies = 1) =>
            effectiveLevelOf({ accountLevel, durationMinutes, regionCount, copies }).criteria;
        expect(criteriaOf(0, 59, 60)).toBe('70min, Re90');
        expect(criteriaOf(3, 170, null)).toBe('Lv3, 3H');
        expect(criteriaOf(1, 720, 240)).toBe('Lv1, 12H, Re240');
        expect(criteriaOf(0, week, 2)).toBe('Re3');
        expect(criteriaOf(1, 170, 90, 3)).toBe('Lv1, 3H, Re90, 3 Copies');
    });
});
