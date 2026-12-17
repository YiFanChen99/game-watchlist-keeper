import { describe, expect, it } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria } from '../../src/filter/criteria';
import { isHiddenByCriteria } from '../../src/filter/hiddenByCriteria';
import type { GiveawayRow } from '../../src/page/giveawayRows';

const row: GiveawayRow = {
    featured: false,
    entered: false,
    accountLevel: 0,
    durationMinutes: null,
    copies: 1,
    regionCount: null,
    wantLevel: 3,
};

/** Criteria with only the given fields changed from the defaults. */
const criteria = (changes: Partial<FilterCriteria>): FilterCriteria => ({ ...defaultFilterCriteria, ...changes });

describe('isHiddenByCriteria', () => {
    it('hides nothing with the default criteria', () => {
        expect(isHiddenByCriteria({ ...row, entered: true, accountLevel: 2, wantLevel: 1 }, defaultFilterCriteria, false)).toBe(false);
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
            const settings = criteria({ hideEntered: true, preset: 'middle', accountLevel: 2 });
            expect(isHiddenByCriteria({ ...row, entered: true, accountLevel: 1 }, settings, true)).toBe(true);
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

    describe('a want level above the picked one', () => {
        /** The lowest account level kept for W1–W5 each; null when none up to Lv5 is. */
        const lowestKept = (settings: FilterCriteria) => [1, 2, 3, 4, 5].map(wantLevel =>
            [0, 1, 2, 3, 4, 5].find(accountLevel => !isHiddenByCriteria({ ...row, wantLevel, accountLevel }, settings, false)) ?? null);

        it('lowers the account level needed by 2 each', () => {
            expect(lowestKept(criteria({ preset: 'low', wantLevel: 2, accountLevel: 1 }))).toEqual([null, 1, 0, 0, 0]);
            expect(lowestKept(criteria({ preset: 'middle', wantLevel: 3, accountLevel: 2 }))).toEqual([null, null, 2, 0, 0]);
            expect(lowestKept(criteria({ preset: 'middle', wantLevel: 3, accountLevel: 3 }))).toEqual([null, null, 3, 1, 0]);
            expect(lowestKept(criteria({ preset: 'low', wantLevel: 2, accountLevel: 5 }))).toEqual([null, 5, 3, 1, 0]);
        });

        it('also does so for levels picked by hand without a preset', () => {
            expect(lowestKept(criteria({ wantLevel: 3, accountLevel: 3 }))).toEqual([null, null, 3, 1, 0]);
        });

        it('changes nothing without a picked want level', () => {
            expect(lowestKept(criteria({ preset: 'middle', wantLevel: null, accountLevel: 2 }))).toEqual([2, 2, 2, 2, 2]);
        });

        it('changes nothing for 退, so W1 and W2 both stay up to its account level', () => {
            const withdraw = criteria({ preset: 'withdraw', wantLevel: 2, accountLevel: 2 });
            const keptLevels = (wantLevel: number) => [0, 1, 2, 3, 4, 5].filter(accountLevel =>
                !isHiddenByCriteria({ ...row, wantLevel, accountLevel }, withdraw, false));
            expect([1, 2, 3].map(keptLevels)).toEqual([[0, 1, 2], [0, 1, 2], []]);
        });
    });

    describe('the 低 preset (at least, keeping unmatched giveaways)', () => {
        it('keeps W2 Lv1 and above, and unmatched giveaways', () => {
            const low = criteria({ preset: 'low', wantLevel: 2, accountLevel: 1 });
            expect(isHiddenByCriteria({ ...row, wantLevel: 2, accountLevel: 1 }, low, false)).toBe(false);
            expect(isHiddenByCriteria({ ...row, wantLevel: 1, accountLevel: 1 }, low, false)).toBe(true);
            expect(isHiddenByCriteria({ ...row, wantLevel: 2, accountLevel: 0 }, low, false)).toBe(true);
            expect(isHiddenByCriteria({ ...row, wantLevel: null, accountLevel: 1 }, low, false)).toBe(false);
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

    describe('the effective account level', () => {
        it('is compared instead of the required one, so 中 Lv2 keeps a giveaway open to 90 regions (Lv3) without a level of its own', () => {
            const regional = { ...row, regionCount: 90 };
            expect(isHiddenByCriteria(regional, criteria({ preset: 'middle', accountLevel: 2 }), false)).toBe(false);
            expect(isHiddenByCriteria(regional, criteria({ preset: 'withdraw', accountLevel: 2 }), false)).toBe(true);
        });

        it('is raised by a short time to enter, in both directions of the filter', () => {
            // Level 1+ open for 12 hours (as Lv1) counts as Lv2, and Level 2+ as Lv4.
            const short = { ...row, accountLevel: 1, durationMinutes: 720 };
            expect(isHiddenByCriteria(short, criteria({ preset: 'middle', accountLevel: 2 }), false)).toBe(false);
            expect(isHiddenByCriteria({ ...short, accountLevel: 2 }, criteria({ preset: 'withdraw', accountLevel: 2 }), false)).toBe(true);
        });
    });

    describe('several copies', () => {
        it('raise the effective level, so 中 Lv2 keeps 2 copies without a level and 退 Lv2 hides 3', () => {
            expect(isHiddenByCriteria({ ...row, copies: 2 }, criteria({ preset: 'middle', accountLevel: 2 }), false)).toBe(false);
            expect(isHiddenByCriteria({ ...row, copies: 2 }, criteria({ preset: 'withdraw', accountLevel: 2 }), false)).toBe(false);
            expect(isHiddenByCriteria({ ...row, copies: 3 }, criteria({ preset: 'withdraw', accountLevel: 2 }), false)).toBe(true);
        });
    });

    describe('a Featured giveaway', () => {
        const featured = { ...row, featured: true, accountLevel: 3, wantLevel: 5 };

        it('is hidden while a want level or an account level is set, even when it passes them', () => {
            expect(isHiddenByCriteria(featured, criteria({ wantLevel: 1 }), false)).toBe(true);
            expect(isHiddenByCriteria(featured, criteria({ accountLevel: 1 }), false)).toBe(true);
            expect(isHiddenByCriteria(featured, criteria({ preset: 'middle', wantLevel: 3, accountLevel: 2 }), true)).toBe(true);
        });

        it('is kept without a level, and hidden by 隱藏已入 only when entered', () => {
            expect(isHiddenByCriteria(featured, criteria({ preset: 'high' }), false)).toBe(false);
            expect(isHiddenByCriteria(featured, criteria({ hideEntered: true }), false)).toBe(false);
            expect(isHiddenByCriteria({ ...featured, entered: true }, criteria({ hideEntered: true }), false)).toBe(true);
        });
    });

    describe('no preset', () => {
        it('keeps the picked levels and above, and unmatched giveaways', () => {
            const settings = criteria({ wantLevel: 3 });
            expect(isHiddenByCriteria({ ...row, wantLevel: 2 }, settings, false)).toBe(true);
            expect(isHiddenByCriteria({ ...row, wantLevel: 3 }, settings, false)).toBe(false);
            expect(isHiddenByCriteria({ ...row, wantLevel: null }, settings, false)).toBe(false);
        });
    });

    describe('overlapping conditions', () => {
        it('stays hidden while any condition still hides it', () => {
            const both = { ...row, entered: true, wantLevel: 1 };
            const settings = criteria({ hideEntered: true, preset: 'middle', wantLevel: 3 });
            expect(isHiddenByCriteria(both, settings, false)).toBe(true);
            // Turning off one of the two must not reveal the row while the other still applies.
            expect(isHiddenByCriteria(both, criteria({ preset: 'middle', wantLevel: 3 }), false)).toBe(true);
            expect(isHiddenByCriteria(both, criteria({ hideEntered: true }), false)).toBe(true);
            expect(isHiddenByCriteria(both, defaultFilterCriteria, false)).toBe(false);
        });
    });
});
