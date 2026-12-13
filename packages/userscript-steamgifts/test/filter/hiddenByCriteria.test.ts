import { describe, expect, it } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria } from '../../src/filter/criteria';
import { isHiddenByCriteria } from '../../src/filter/hiddenByCriteria';
import type { GiveawayRow } from '../../src/page/giveawayRows';

const row: GiveawayRow = {
    entered: false,
    levelRestricted: false,
    regionRestricted: false,
    wantLevel: 3,
};

/** Criteria with only the given fields changed from the defaults. */
const criteria = (changes: Partial<FilterCriteria>): FilterCriteria => ({ ...defaultFilterCriteria, ...changes });

describe('isHiddenByCriteria', () => {
    it('hides nothing with the default criteria', () => {
        expect(isHiddenByCriteria({ ...row, entered: true, levelRestricted: true, regionRestricted: true, wantLevel: 1 }, defaultFilterCriteria, false)).toBe(false);
    });

    describe('hideEntered', () => {
        it('hides an entered giveaway', () => {
            expect(isHiddenByCriteria({ ...row, entered: true }, criteria({ hideEntered: true }), false)).toBe(true);
        });

        it('keeps an entered giveaway on a search page', () => {
            expect(isHiddenByCriteria({ ...row, entered: true }, criteria({ hideEntered: true }), true)).toBe(false);
        });

        it('keeps a giveaway not entered', () => {
            expect(isHiddenByCriteria(row, criteria({ hideEntered: true }), false)).toBe(false);
        });

        it('still applies the other conditions on a search page', () => {
            const settings = criteria({ hideEntered: true, hideRegionRestricted: true });
            expect(isHiddenByCriteria({ ...row, entered: true, regionRestricted: true }, settings, true)).toBe(true);
        });
    });

    describe('wantLevel atLeast', () => {
        it('hides a level below the minimum and keeps the minimum itself', () => {
            expect(isHiddenByCriteria({ ...row, wantLevel: 2 }, criteria({ wantLevel: 3 }), false)).toBe(true);
            expect(isHiddenByCriteria({ ...row, wantLevel: 3 }, criteria({ wantLevel: 3 }), false)).toBe(false);
        });

        it('keeps an unmatched giveaway when keepUnmatched is on', () => {
            const settings = criteria({ wantLevel: 3, keepUnmatched: true });
            expect(isHiddenByCriteria({ ...row, wantLevel: null }, settings, false)).toBe(false);
        });

        it('hides an unmatched giveaway when keepUnmatched is off', () => {
            const settings = criteria({ wantLevel: 3, keepUnmatched: false });
            expect(isHiddenByCriteria({ ...row, wantLevel: null }, settings, false)).toBe(true);
        });

        it('ignores keepUnmatched when no want level is set', () => {
            expect(isHiddenByCriteria({ ...row, wantLevel: null }, criteria({ keepUnmatched: false }), false)).toBe(false);
        });
    });

    describe('wantLevel atMost', () => {
        const atMost = (changes: Partial<FilterCriteria>) => criteria({ wantLevelBound: 'atMost', ...changes });

        it('hides a level above the bound and keeps the bound itself', () => {
            const hiddenLevels = [1, 2, 3, 4, 5].filter(wantLevel => isHiddenByCriteria({ ...row, wantLevel }, atMost({ wantLevel: 3 }), false));
            expect(hiddenLevels).toEqual([4, 5]);
        });

        it('keeps an unmatched giveaway when keepUnmatched is on, and hides it when off', () => {
            const unmatched = { ...row, wantLevel: null };
            expect(isHiddenByCriteria(unmatched, atMost({ wantLevel: 3, keepUnmatched: true }), false)).toBe(false);
            expect(isHiddenByCriteria(unmatched, atMost({ wantLevel: 3, keepUnmatched: false }), false)).toBe(true);
        });
    });

    describe('hideLevelRestricted', () => {
        it('hides a giveaway that requires an account level, and keeps one that does not', () => {
            const settings = criteria({ hideLevelRestricted: true });
            expect(isHiddenByCriteria({ ...row, levelRestricted: true }, settings, false)).toBe(true);
            expect(isHiddenByCriteria(row, settings, false)).toBe(false);
        });
    });

    describe('hideRegionRestricted', () => {
        it('hides a region-restricted giveaway, and keeps one that is not', () => {
            const settings = criteria({ hideRegionRestricted: true });
            expect(isHiddenByCriteria({ ...row, regionRestricted: true }, settings, false)).toBe(true);
            expect(isHiddenByCriteria(row, settings, false)).toBe(false);
        });
    });

    describe('overlapping conditions', () => {
        it('stays hidden while any condition still hides it', () => {
            const both = { ...row, entered: true, levelRestricted: true };
            const settings = criteria({ hideEntered: true, hideLevelRestricted: true });
            expect(isHiddenByCriteria(both, settings, false)).toBe(true);
            // Turning off one of the two must not reveal the row while the other still applies.
            expect(isHiddenByCriteria(both, criteria({ hideLevelRestricted: true }), false)).toBe(true);
            expect(isHiddenByCriteria(both, criteria({ hideEntered: true }), false)).toBe(true);
            expect(isHiddenByCriteria(both, defaultFilterCriteria, false)).toBe(false);
        });
    });
});
