import { describe, expect, it } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria } from '../../src/filter/criteria';
import { isHiddenByCriteria } from '../../src/filter/hiddenByCriteria';
import type { GiveawayRow } from '../../src/page/giveawayRows';

const row: GiveawayRow = {
    entered: false,
    accountLevel: 0,
    regionRestricted: false,
    regionCount: null,
    wantLevel: 3,
};

/** Criteria with only the given fields changed from the defaults. */
const criteria = (changes: Partial<FilterCriteria>): FilterCriteria => ({ ...defaultFilterCriteria, ...changes });

describe('isHiddenByCriteria', () => {
    it('hides nothing with the default criteria', () => {
        expect(isHiddenByCriteria({ ...row, entered: true, accountLevel: 2, regionRestricted: true, wantLevel: 1 }, defaultFilterCriteria, false)).toBe(false);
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

    describe('the 中 preset (at least, keeping unmatched giveaways)', () => {
        const middle = (changes: Partial<FilterCriteria>) => criteria({ preset: 'middle', ...changes });

        it('hides a want level below the bound and keeps the bound itself', () => {
            const hiddenLevels = [1, 2, 3, 4, 5].filter(wantLevel => isHiddenByCriteria({ ...row, wantLevel }, middle({ wantLevel: 3 }), false));
            expect(hiddenLevels).toEqual([1, 2]);
        });

        it('hides an account level below the bound, including none, and keeps the bound itself', () => {
            const hiddenLevels = [0, 1, 2, 3].filter(accountLevel => isHiddenByCriteria({ ...row, accountLevel }, middle({ accountLevel: 2 }), false));
            expect(hiddenLevels).toEqual([0, 1]);
        });

        it('keeps only the giveaways that pass both levels', () => {
            const settings = middle({ wantLevel: 3, accountLevel: 2 });
            expect(isHiddenByCriteria({ ...row, wantLevel: 3, accountLevel: 2 }, settings, false)).toBe(false);
            expect(isHiddenByCriteria({ ...row, wantLevel: 2, accountLevel: 2 }, settings, false)).toBe(true);
            expect(isHiddenByCriteria({ ...row, wantLevel: 3, accountLevel: 1 }, settings, false)).toBe(true);
        });

        it('keeps an unmatched giveaway, but still applies the account level to it', () => {
            const unmatched = { ...row, wantLevel: null };
            expect(isHiddenByCriteria({ ...unmatched, accountLevel: 2 }, middle({ wantLevel: 3, accountLevel: 2 }), false)).toBe(false);
            expect(isHiddenByCriteria({ ...unmatched, accountLevel: 1 }, middle({ wantLevel: 3, accountLevel: 2 }), false)).toBe(true);
        });

        it('leaves out a level set to none', () => {
            expect(isHiddenByCriteria({ ...row, wantLevel: 1, accountLevel: 0 }, middle({ wantLevel: null, accountLevel: null }), false)).toBe(false);
        });
    });

    describe('the 高 preset (at least, hiding unmatched giveaways)', () => {
        it('hides an unmatched giveaway while a want level is set', () => {
            const unmatched = { ...row, wantLevel: null };
            expect(isHiddenByCriteria(unmatched, criteria({ preset: 'high', wantLevel: 4 }), false)).toBe(true);
            expect(isHiddenByCriteria(unmatched, criteria({ preset: 'high', wantLevel: null }), false)).toBe(false);
        });
    });

    describe('the 退 preset (at most)', () => {
        const withdraw = (changes: Partial<FilterCriteria>) => criteria({ preset: 'withdraw', ...changes });

        it('hides the levels above the bounds and keeps the bounds themselves', () => {
            const hiddenWant = [1, 2, 3, 4, 5].filter(wantLevel => isHiddenByCriteria({ ...row, wantLevel }, withdraw({ wantLevel: 2 }), false));
            expect(hiddenWant).toEqual([3, 4, 5]);
            const hiddenAccount = [0, 1, 2, 3].filter(accountLevel => isHiddenByCriteria({ ...row, accountLevel }, withdraw({ accountLevel: 2 }), false));
            expect(hiddenAccount).toEqual([3]);
        });

        it('keeps an unmatched giveaway', () => {
            expect(isHiddenByCriteria({ ...row, wantLevel: null }, withdraw({ wantLevel: 2 }), false)).toBe(false);
        });
    });

    describe('region restriction as an account level', () => {
        it('counts the regions as a level, so 中 Lv2 keeps a giveaway open to 90 regions (Lv3) without a level of its own', () => {
            const regional = { ...row, regionRestricted: true, regionCount: 90 };
            expect(isHiddenByCriteria(regional, criteria({ preset: 'middle', accountLevel: 2 }), false)).toBe(false);
            expect(isHiddenByCriteria(regional, criteria({ preset: 'withdraw', accountLevel: 2 }), false)).toBe(true);
        });

        it('takes the higher level instead of adding them', () => {
            // Level 1+ and 240 regions (Lv1) stay Lv1, below 中 Lv2.
            const both = { ...row, accountLevel: 1, regionRestricted: true, regionCount: 240 };
            expect(isHiddenByCriteria(both, criteria({ preset: 'middle', accountLevel: 2 }), false)).toBe(true);
        });

        it('leaves hideLevelRestricted to the required level', () => {
            const regional = { ...row, regionRestricted: true, regionCount: 3 };
            expect(isHiddenByCriteria(regional, criteria({ hideLevelRestricted: true }), false)).toBe(false);
        });
    });

    describe('no preset', () => {
        it('ignores levels left in the criteria', () => {
            expect(isHiddenByCriteria({ ...row, wantLevel: 1, accountLevel: 0 }, criteria({ wantLevel: 5, accountLevel: 5 }), false)).toBe(false);
        });
    });

    describe('hideLevelRestricted', () => {
        it('hides a giveaway that requires an account level, and keeps one that does not', () => {
            const settings = criteria({ hideLevelRestricted: true });
            expect(isHiddenByCriteria({ ...row, accountLevel: 2 }, settings, false)).toBe(true);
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
            const both = { ...row, entered: true, accountLevel: 2 };
            const settings = criteria({ hideEntered: true, hideLevelRestricted: true });
            expect(isHiddenByCriteria(both, settings, false)).toBe(true);
            // Turning off one of the two must not reveal the row while the other still applies.
            expect(isHiddenByCriteria(both, criteria({ hideLevelRestricted: true }), false)).toBe(true);
            expect(isHiddenByCriteria(both, criteria({ hideEntered: true }), false)).toBe(true);
            expect(isHiddenByCriteria(both, defaultFilterCriteria, false)).toBe(false);
        });
    });
});
