import { afterEach, describe, expect, it, vi } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria } from '../../src/filter/criteria';
import { createFilterPanel } from '../../src/filter/filterPanel';
import { listHeadingTitle } from '../../src/giveawayRows';
import { listHeading } from '../pages';

afterEach(() => {
    document.body.innerHTML = '';
});

/** Mounts a panel and returns its controls. */
function mount(initial: FilterCriteria, onChange = vi.fn<(criteria: FilterCriteria) => void>()) {
    const panel = createFilterPanel(initial, onChange);
    document.body.append(panel.element);
    const checkbox = panel.element.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const [minimum, maximum] = panel.element.querySelectorAll<HTMLSelectElement>('select');
    if (!checkbox || !minimum || !maximum) {
        throw new Error('the panel has no checkbox or no two selects');
    }
    return { panel, onChange, checkbox, minimum, maximum };
}

/** Picks `value` in `select` as the user would. */
function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
}

describe('createFilterPanel', () => {
    it('labels its controls 隱藏已入, 滿 and 頂', () => {
        const { panel, minimum } = mount(defaultFilterCriteria);
        expect(panel.element.textContent).toMatch(/^隱藏已入滿.*頂/);
        expect([...minimum.options].map(option => option.text)).toEqual(['—', 'W1', 'W2', 'W3', 'W4', 'W5']);
    });

    it('shows the saved conditions', () => {
        const { checkbox, minimum, maximum } = mount({
            ...defaultFilterCriteria, hideEntered: true, minimumWantLevel: 2, maximumWantLevel: 4,
        });
        expect(checkbox.checked).toBe(true);
        expect(minimum.value).toBe('2');
        expect(maximum.value).toBe('4');
    });

    it('reports the hide-entered change with the full criteria', () => {
        const initial = { ...defaultFilterCriteria, keepUnmatched: false };
        const { checkbox, onChange } = mount(initial);

        checkbox.checked = true;
        checkbox.dispatchEvent(new Event('change'));

        expect(onChange).toHaveBeenCalledWith({ ...initial, hideEntered: true });
    });

    it('reports the minimum want level, and none for the empty option', () => {
        const { minimum, onChange } = mount(defaultFilterCriteria);

        choose(minimum, '3');
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, minimumWantLevel: 3 });

        choose(minimum, '');
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, minimumWantLevel: null });
    });

    it('reports the maximum want level beside the minimum', () => {
        const { minimum, maximum, onChange } = mount(defaultFilterCriteria);

        choose(minimum, '2');
        choose(maximum, '3');
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, minimumWantLevel: 2, maximumWantLevel: 3 });

        choose(maximum, '');
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, minimumWantLevel: 2, maximumWantLevel: null });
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
