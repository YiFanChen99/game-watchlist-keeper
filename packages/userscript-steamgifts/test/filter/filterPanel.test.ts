import { afterEach, describe, expect, it, vi } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria } from '../../src/filter/criteria';
import { createFilterPanel } from '../../src/filter/filterPanel';
import { listHeadingTitle } from '../../src/page/giveawayRows';
import { listHeading } from '../pages';

afterEach(() => {
    document.body.innerHTML = '';
});

/** Mounts a panel and returns its controls. */
function mount(initial: FilterCriteria, onChange = vi.fn<(criteria: FilterCriteria) => void>()) {
    const panel = createFilterPanel(initial, onChange);
    document.body.append(panel.element);
    const checkbox = panel.element.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const [bound, level] = panel.element.querySelectorAll<HTMLSelectElement>('select');
    if (!checkbox || !bound || !level) {
        throw new Error('the panel has no checkbox or no two selects');
    }
    return { panel, onChange, checkbox, bound, level };
}

/** Picks `value` in `select` as the user would. */
function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
}

describe('createFilterPanel', () => {
    it('labels its controls 隱藏已入, 滿 or 頂, and one W1–W5', () => {
        const { panel, bound, level } = mount(defaultFilterCriteria);
        expect(panel.element.textContent).toMatch(/^隱藏已入/);
        expect([...bound.options].map(option => option.text)).toEqual(['滿', '頂']);
        expect([...level.options].map(option => option.text)).toEqual(['—', 'W1', 'W2', 'W3', 'W4', 'W5']);
    });

    it('shows the saved conditions', () => {
        const { checkbox, bound, level } = mount({
            ...defaultFilterCriteria, hideEntered: true, wantLevel: 2, wantLevelBound: 'atMost',
        });
        expect(checkbox.checked).toBe(true);
        expect(bound.value).toBe('atMost');
        expect(level.value).toBe('2');
    });

    it('reports the hide-entered change with the full criteria', () => {
        const initial = { ...defaultFilterCriteria, keepUnmatched: false };
        const { checkbox, onChange } = mount(initial);

        checkbox.checked = true;
        checkbox.dispatchEvent(new Event('change'));

        expect(onChange).toHaveBeenCalledWith({ ...initial, hideEntered: true });
    });

    it('reports the want level, and none for the empty option', () => {
        const { level, onChange } = mount(defaultFilterCriteria);

        choose(level, '3');
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, wantLevel: 3 });

        choose(level, '');
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, wantLevel: null });
    });

    it('switches the same want level between 滿 and 頂', () => {
        const { bound, level, onChange } = mount(defaultFilterCriteria);

        choose(level, '3');
        choose(bound, 'atMost');
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, wantLevel: 3, wantLevelBound: 'atMost' });

        choose(bound, 'atLeast');
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, wantLevel: 3, wantLevelBound: 'atLeast' });
    });

    it('shows how many rows are hidden', () => {
        const { panel } = mount(defaultFilterCriteria);
        panel.showHiddenCount(47);
        expect(panel.element.textContent).toContain('已篩 47 筆');
    });

    it('mounts right after the list heading title, before the heading\'s other boxes', () => {
        document.body.innerHTML = listHeading();
        const title = listHeadingTitle(document);

        const panel = createFilterPanel(defaultFilterCriteria, vi.fn());
        panel.mountAfter(title);

        const boxes = [...document.querySelector('.page__heading')?.children ?? []];
        expect(boxes.indexOf(panel.element)).toBe(1);
        expect(boxes[0]).toBe(title);
        expect(boxes).toHaveLength(3);
    });

    it('does nothing when there is no title to mount after', () => {
        const panel = createFilterPanel(defaultFilterCriteria, vi.fn());
        expect(() => panel.mountAfter(null)).not.toThrow();
        expect(panel.element.isConnected).toBe(false);
    });
});
