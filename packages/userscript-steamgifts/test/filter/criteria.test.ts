import { describe, expect, it } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria, parseFilterCriteria, pickPreset } from '../../src/filter/criteria';

/** Criteria with only the given fields changed from the defaults. */
const criteria = (changes: Partial<FilterCriteria>): FilterCriteria => ({ ...defaultFilterCriteria, ...changes });

describe('parseFilterCriteria', () => {
    it('returns the defaults for a missing or non-object value', () => {
        expect(parseFilterCriteria(undefined)).toEqual(defaultFilterCriteria);
        expect(parseFilterCriteria(null)).toEqual(defaultFilterCriteria);
        expect(parseFilterCriteria('hideEntered')).toEqual(defaultFilterCriteria);
    });

    it('keeps valid fields and replaces each wrong-typed field with its default', () => {
        const parsed = parseFilterCriteria({
            hideEntered: true,
            preset: 'middle',
            wantLevel: Number.NaN,
            accountLevel: 2,
            hideEnteredBefore: true,
            hideLevelRestricted: true,
            hideRegionRestricted: 'no',
        });

        expect(parsed).toEqual({
            hideEntered: true,
            preset: 'middle',
            wantLevel: null,
            accountLevel: 2,
            // Only a preset that shows entered giveaways keeps what to put back.
            hideEnteredBefore: null,
            hideLevelRestricted: true,
            hideRegionRestricted: defaultFilterCriteria.hideRegionRestricted,
        });
    });

    it('keeps what to put back on leaving 退', () => {
        expect(parseFilterCriteria({ preset: 'withdraw', hideEnteredBefore: true })).toMatchObject({ preset: 'withdraw', hideEnteredBefore: true });
    });

    it('reads an unknown preset, or criteria saved before the presets, as no preset without levels', () => {
        expect(parseFilterCriteria({ preset: 'low', wantLevel: 3 })).toMatchObject({ preset: 'none', wantLevel: null });
        expect(parseFilterCriteria({ hideEntered: true, wantLevel: 3, wantLevelBound: 'atMost' })).toEqual(criteria({ hideEntered: true }));
    });
});

describe('pickPreset', () => {
    it('starts the levels at the preset\'s', () => {
        expect(pickPreset(defaultFilterCriteria, 'high')).toMatchObject({ preset: 'high', wantLevel: 4, accountLevel: null });
        expect(pickPreset(defaultFilterCriteria, 'middle')).toMatchObject({ preset: 'middle', wantLevel: 3, accountLevel: 2 });
        expect(pickPreset(defaultFilterCriteria, 'withdraw')).toMatchObject({ preset: 'withdraw', wantLevel: 2, accountLevel: 2 });
        expect(pickPreset(criteria({ preset: 'middle', wantLevel: 5 }), 'none')).toMatchObject({ preset: 'none', wantLevel: null, accountLevel: null });
    });

    it('keeps levels changed by hand when the same preset is picked again', () => {
        const changed = criteria({ preset: 'middle', wantLevel: 5, accountLevel: 1 });
        expect(pickPreset(changed, 'middle')).toBe(changed);
    });

    it('leaves 隱藏已入 alone outside 退', () => {
        expect(pickPreset(criteria({ hideEntered: true }), 'high').hideEntered).toBe(true);
        expect(pickPreset(criteria({ preset: 'high', hideEntered: false }), 'middle').hideEntered).toBe(false);
    });

    it('turns 隱藏已入 off in 退 and back on on leaving it', () => {
        const withdrawing = pickPreset(criteria({ preset: 'middle', hideEntered: true }), 'withdraw');
        expect(withdrawing).toMatchObject({ hideEntered: false, hideEnteredBefore: true });

        expect(pickPreset(withdrawing, 'high')).toMatchObject({ preset: 'high', hideEntered: true, hideEnteredBefore: null });
    });

    it('keeps 隱藏已入 off on leaving 退 when it was off before', () => {
        const withdrawing = pickPreset(defaultFilterCriteria, 'withdraw');
        expect(pickPreset(withdrawing, 'none')).toMatchObject({ hideEntered: false, hideEnteredBefore: null });
    });

    it('keeps 隱藏已入 on when it was turned on in 退', () => {
        const withdrawing = { ...pickPreset(defaultFilterCriteria, 'withdraw'), hideEntered: true };
        expect(pickPreset(withdrawing, 'middle')).toMatchObject({ hideEntered: true, hideEnteredBefore: null });
    });
});
