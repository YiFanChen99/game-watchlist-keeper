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
            minimumWantLevel: Number.NaN,
            maximumWantLevel: 4,
            keepUnmatched: 'yes',
            hideLevelRestricted: true,
            hideRegionRestricted: 'no',
        });

        expect(parsed).toEqual({
            hideEntered: true,
            minimumWantLevel: null,
            maximumWantLevel: 4,
            keepUnmatched: defaultFilterCriteria.keepUnmatched,
            hideLevelRestricted: true,
            hideRegionRestricted: defaultFilterCriteria.hideRegionRestricted,
        });
    });
});
