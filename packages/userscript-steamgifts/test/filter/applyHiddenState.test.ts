import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria } from '../../src/filter/criteria';
import { applyHiddenState, hiddenAttribute, injectFilterStyle } from '../../src/filter/applyHiddenState';
import type { GiveawayRow, GiveawayRowElement } from '../../src/page/giveawayRows';

const baseRow: GiveawayRow = {
    featured: false,
    entered: false,
    accountLevel: 0,
    durationMinutes: null,
    copies: 1,
    regionCount: null,
    wantLevel: 3,
};

/** Three row wrappers in one list, standing in for `.giveaway__row-outer-wrap`. */
function makeRows(): GiveawayRowElement[] {
    const list = document.createElement('div');
    document.body.append(list);
    const rows: GiveawayRow[] = [
        { ...baseRow, entered: true },
        { ...baseRow },
        { ...baseRow, wantLevel: 1 },
    ];
    return rows.map((row) => {
        const element = document.createElement('div');
        list.append(element);
        return { row, element };
    });
}

const isHidden = (element: HTMLElement) => element.hasAttribute(hiddenAttribute);

const criteria = (changes: Partial<FilterCriteria>): FilterCriteria => ({ ...defaultFilterCriteria, ...changes });

beforeEach(() => {
    document.body.innerHTML = '';
});

afterEach(() => {
    document.head.innerHTML = '';
});

describe('applyHiddenState', () => {
    it('marks the rows the criteria hide and reports the counts', () => {
        const rows = makeRows();
        const result = applyHiddenState(rows, criteria({ hideEntered: true, preset: 'middle', wantLevel: 2 }), false);

        expect(rows.map(({ element }) => isHidden(element))).toEqual([true, false, true]);
        expect(result).toEqual({ shown: 1, hidden: 2 });
    });

    it('reverses a change without rebuilding the rows', () => {
        const rows = makeRows();
        const elements = rows.map(({ element }) => element);

        applyHiddenState(rows, criteria({ hideEntered: true }), false);
        expect(rows.map(({ element }) => isHidden(element))).toEqual([true, false, false]);

        applyHiddenState(rows, defaultFilterCriteria, false);
        expect(rows.map(({ element }) => isHidden(element))).toEqual([false, false, false]);
        // The same elements stay in the DOM, so the site's own scripts still find them.
        expect(rows.map(({ element }) => element)).toEqual(elements);
    });

    it('shows every row when nothing is hidden', () => {
        const rows = makeRows();
        expect(applyHiddenState(rows, defaultFilterCriteria, false)).toEqual({ shown: 3, hidden: 0 });
    });
});

describe('injectFilterStyle', () => {
    it('adds one rule that hides marked rows', () => {
        injectFilterStyle();
        expect(document.querySelectorAll('#ekko-filter-style')).toHaveLength(1);
        const css = document.querySelector('#ekko-filter-style')?.textContent ?? '';
        expect(css).toContain(`[${hiddenAttribute}]`);
        expect(css).toContain('display: none !important');
    });

    it('does not add a second rule when called again', () => {
        injectFilterStyle();
        injectFilterStyle();
        expect(document.querySelectorAll('#ekko-filter-style')).toHaveLength(1);
    });
});
