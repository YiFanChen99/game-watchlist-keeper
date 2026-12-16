import { describe, expect, it } from 'vitest';

import { clearPreset, defaultFilterCriteria, type FilterCriteria, pickPreset } from '../../src/filter/criteria';

/** Criteria with only the given fields changed from the defaults. */
const criteria = (changes: Partial<FilterCriteria>): FilterCriteria => ({ ...defaultFilterCriteria, ...changes });

describe('pickPreset', () => {
    it('starts the levels at the preset\'s', () => {
        expect(pickPreset(defaultFilterCriteria, 'high')).toMatchObject({ preset: 'high', wantLevel: 4, accountLevel: null });
        expect(pickPreset(defaultFilterCriteria, 'middle')).toMatchObject({ preset: 'middle', wantLevel: 3, accountLevel: 2 });
        expect(pickPreset(defaultFilterCriteria, 'low')).toMatchObject({ preset: 'low', wantLevel: 2, accountLevel: 1 });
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

describe('clearPreset', () => {
    it('goes back to — without levels', () => {
        expect(clearPreset(criteria({ hideEntered: true, preset: 'middle', wantLevel: 5, accountLevel: 1 }))).toEqual(criteria({ hideEntered: true }));
    });

    it('clears levels picked by hand at —', () => {
        expect(clearPreset(criteria({ wantLevel: 3, accountLevel: 2 }))).toEqual(defaultFilterCriteria);
    });

    it('turns 隱藏已入 back on on leaving 退', () => {
        expect(clearPreset(pickPreset(criteria({ hideEntered: true }), 'withdraw'))).toEqual(criteria({ hideEntered: true }));
    });
});
