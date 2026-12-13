import { describe, expect, it } from 'vitest';

import { defaultFilterCriteria, parseFilterCriteria } from '../../src/filter/criteria';

describe('parseFilterCriteria', () => {
    it('returns the defaults for a missing or non-object value', () => {
        expect(parseFilterCriteria(undefined)).toEqual(defaultFilterCriteria);
        expect(parseFilterCriteria(null)).toEqual(defaultFilterCriteria);
        expect(parseFilterCriteria('hideEntered')).toEqual(defaultFilterCriteria);
    });

    it('keeps valid fields and replaces each wrong-typed field with its default', () => {
        const parsed = parseFilterCriteria({
            hideEntered: true,
            wantLevel: Number.NaN,
            wantLevelBound: 'below',
            keepUnmatched: 'yes',
            hideLevelRestricted: true,
            hideRegionRestricted: 'no',
        });

        expect(parsed).toEqual({
            hideEntered: true,
            wantLevel: null,
            wantLevelBound: defaultFilterCriteria.wantLevelBound,
            keepUnmatched: defaultFilterCriteria.keepUnmatched,
            hideLevelRestricted: true,
            hideRegionRestricted: defaultFilterCriteria.hideRegionRestricted,
        });
    });

    it('keeps the atMost bound', () => {
        expect(parseFilterCriteria({ wantLevel: 3, wantLevelBound: 'atMost' })).toMatchObject({ wantLevel: 3, wantLevelBound: 'atMost' });
    });
});
