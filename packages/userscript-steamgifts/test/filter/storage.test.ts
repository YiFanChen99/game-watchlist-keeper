import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria, pickPreset } from '../../src/filter/criteria';
import { loadFilterCriteria, saveFilterCriteria } from '../../src/filter/storage';

const criteria = (changes: Partial<FilterCriteria>): FilterCriteria => ({ ...defaultFilterCriteria, ...changes });

let stored: Map<string, unknown>;

beforeEach(() => {
    stored = new Map();
    vi.stubGlobal('GM_getValue', (key: string, fallback: unknown) => stored.get(key) ?? fallback);
    vi.stubGlobal('GM_setValue', (key: string, value: unknown) => stored.set(key, value));
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('the saved filter', () => {
    it('remembers 隱藏已入 but not the preset and levels', () => {
        saveFilterCriteria(criteria({ hideEntered: true, preset: 'middle', wantLevel: 3, accountLevel: 2 }));
        expect(stored.get('filterCriteria')).toEqual({ hideEntered: true });
        expect(loadFilterCriteria()).toEqual(criteria({ hideEntered: true }));
    });

    it('remembers 隱藏已入 as it was before 退 turned it off', () => {
        saveFilterCriteria(pickPreset(criteria({ hideEntered: true }), 'withdraw'));
        expect(loadFilterCriteria()).toEqual(criteria({ hideEntered: true }));

        saveFilterCriteria(pickPreset(defaultFilterCriteria, 'withdraw'));
        expect(loadFilterCriteria()).toEqual(defaultFilterCriteria);
    });

    it('takes only 隱藏已入 from what an earlier version saved', () => {
        stored.set('filterCriteria', { ...criteria({ hideEntered: true, preset: 'high', wantLevel: 4 }), hideRegionRestricted: true });
        expect(loadFilterCriteria()).toEqual(criteria({ hideEntered: true }));
    });

    it.each([undefined, null, 'hideEntered', { hideEntered: 'yes' }])('starts with the defaults for %j', (value) => {
        stored.set('filterCriteria', value);
        expect(loadFilterCriteria()).toEqual(defaultFilterCriteria);
    });
});
