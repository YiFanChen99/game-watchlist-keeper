import { afterEach, describe, expect, it, vi } from 'vitest';

import { defaultFilterCriteria, type FilterCriteria } from '../../src/filter/criteria';
import { createFilterPanel } from '../../src/filter/filterPanel';

afterEach(() => {
    document.body.innerHTML = '';
});

/** Mounts a panel and returns its controls. */
function mount(initial: FilterCriteria, onChange = vi.fn<(criteria: FilterCriteria) => void>()) {
    const panel = createFilterPanel(initial, onChange);
    document.body.append(panel.element);
    const checkbox = panel.element.querySelector<HTMLInputElement>('input[type="checkbox"]');
    const select = panel.element.querySelector<HTMLSelectElement>('select');
    if (!checkbox || !select) {
        throw new Error('the panel has no checkbox or select');
    }
    return { panel, onChange, checkbox, select };
}

describe('createFilterPanel', () => {
    it('shows the saved conditions', () => {
        const { checkbox, select } = mount({ ...defaultFilterCriteria, hideEntered: true, minimumWantLevel: 4 });
        expect(checkbox.checked).toBe(true);
        expect(select.value).toBe('4');
    });

    it('reports the hide-entered change with the full criteria', () => {
        const initial = { ...defaultFilterCriteria, keepUnmatched: false };
        const { checkbox, onChange } = mount(initial);

        checkbox.checked = true;
        checkbox.dispatchEvent(new Event('change'));

        expect(onChange).toHaveBeenCalledWith({ ...initial, hideEntered: true });
    });

    it('reports the minimum want level, and none for the empty option', () => {
        const { select, onChange } = mount(defaultFilterCriteria);

        select.value = '3';
        select.dispatchEvent(new Event('change'));
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, minimumWantLevel: 3 });

        select.value = '';
        select.dispatchEvent(new Event('change'));
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, minimumWantLevel: null });
    });

    it('shows how many rows are shown and hidden', () => {
        const { panel } = mount(defaultFilterCriteria);
        panel.showCounts(7, 3);
        expect(panel.element.textContent).toContain('顯示 7 筆，隱藏 3 筆');
    });

    it('mounts above the given row, in the row container', () => {
        const container = document.createElement('div');
        const row = document.createElement('div');
        container.append(row);
        document.body.append(container);

        const panel = createFilterPanel(defaultFilterCriteria, vi.fn());
        panel.mountBefore(row);

        expect(container.firstElementChild).toBe(panel.element);
        expect(container.lastElementChild).toBe(row);
    });

    it('does nothing when there is no row to mount above', () => {
        const panel = createFilterPanel(defaultFilterCriteria, vi.fn());
        expect(() => panel.mountBefore(null)).not.toThrow();
        expect(panel.element.isConnected).toBe(false);
    });
});
