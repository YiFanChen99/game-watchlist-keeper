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
    it('remembers 隱藏已入, the preset and the levels changed by hand, also to —', () => {
        const changed = criteria({ hideEntered: true, preset: 'middle', wantLevel: 5, accountLevel: null });
        saveFilterCriteria(changed);
        expect(stored.get('filterCriteria')).toEqual({ hideEntered: true, preset: 'middle', wantLevel: 5, accountLevel: null });
        expect(loadFilterCriteria()).toEqual(changed);
    });

    it('remembers levels picked at —', () => {
        saveFilterCriteria(criteria({ wantLevel: 3, accountLevel: 2 }));
        expect(loadFilterCriteria()).toEqual(criteria({ wantLevel: 3, accountLevel: 2 }));
    });

    it('starts a missing level, or one its select does not offer, at the preset\'s', () => {
        stored.set('filterCriteria', { preset: 'middle' });
        expect(loadFilterCriteria()).toEqual(criteria({ preset: 'middle', wantLevel: 3, accountLevel: 2 }));
        stored.set('filterCriteria', { preset: 'middle', wantLevel: 9, accountLevel: '1' });
        expect(loadFilterCriteria()).toEqual(criteria({ preset: 'middle', wantLevel: 3, accountLevel: 2 }));
    });

    it('starts in 退 with 隱藏已入 off, and puts it back on leaving 退', () => {
        saveFilterCriteria({ ...pickPreset(criteria({ hideEntered: true }), 'withdraw'), wantLevel: 1 });
        const loaded = loadFilterCriteria();
        expect(loaded).toMatchObject({ preset: 'withdraw', wantLevel: 1, accountLevel: 2, hideEntered: false });
        expect(pickPreset(loaded, 'middle').hideEntered).toBe(true);

        saveFilterCriteria(pickPreset(defaultFilterCriteria, 'withdraw'));
        expect(pickPreset(loadFilterCriteria(), 'middle').hideEntered).toBe(false);
    });

    it('starts at — with what a version that saved only 隱藏已入 left, or with an unknown preset', () => {
        stored.set('filterCriteria', { hideEntered: true });
        expect(loadFilterCriteria()).toEqual(criteria({ hideEntered: true }));
        stored.set('filterCriteria', { hideEntered: true, preset: 'gone' });
        expect(loadFilterCriteria()).toEqual(criteria({ hideEntered: true }));
    });

    it.each([undefined, null, 'hideEntered', { hideEntered: 'yes', preset: 3 }])('starts with the defaults for %j', (value) => {
        stored.set('filterCriteria', value);
        expect(loadFilterCriteria()).toEqual(defaultFilterCriteria);
    });
});
