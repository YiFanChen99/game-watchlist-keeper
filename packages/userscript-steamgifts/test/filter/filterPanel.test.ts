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
    const [preset, want, account] = panel.element.querySelectorAll<HTMLSelectElement>('select');
    const clear = panel.element.querySelector('button');
    if (!checkbox || !preset || !want || !account || !clear) {
        throw new Error('the panel has no checkbox, no three selects or no clear button');
    }
    return { panel, onChange, checkbox, preset, want, account, clear };
}

/** Picks `value` in `select` as the user would. */
function choose(select: HTMLSelectElement, value: string): void {
    select.value = value;
    select.dispatchEvent(new Event('change'));
}

const texts = (select: HTMLSelectElement) => [...select.options].map(option => option.text);

describe('createFilterPanel', () => {
    it('shows the preset, W1–W5 and Lv1–Lv5 selects before 隱藏已入', () => {
        const { panel, preset, want, account } = mount(defaultFilterCriteria);
        expect(texts(preset)).toEqual(['—', '高', '中', '低', '退']);
        expect(texts(want)).toEqual(['—', 'W1', 'W2', 'W3', 'W4', 'W5']);
        expect(texts(account)).toEqual(['—', 'Lv1', 'Lv2', 'Lv3', 'Lv4', 'Lv5']);
        expect(panel.element.textContent).toMatch(/隱藏已入$/);
    });

    it('lets a level be picked at —', () => {
        const { preset, want, account, onChange } = mount(defaultFilterCriteria);
        expect([want.disabled, account.disabled]).toEqual([false, false]);

        choose(want, '3');
        expect([preset.value, want.value, account.value]).toEqual(['none', '3', '']);
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, wantLevel: 3 });
    });

    it('sets the three selects back to — with the button after them, so the same preset can be picked again', () => {
        const { preset, want, account, clear, onChange } = mount({ ...defaultFilterCriteria, hideEntered: true });
        expect(clear.previousElementSibling).toBe(account);

        choose(preset, 'middle');
        clear.click();
        expect([preset.value, want.value, account.value]).toEqual(['none', '', '']);
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, hideEntered: true });

        choose(preset, 'middle');
        expect([want.value, account.value]).toEqual(['3', '2']);
    });

    it('shows the given conditions', () => {
        const { checkbox, preset, want, account } = mount({
            ...defaultFilterCriteria, hideEntered: true, preset: 'middle', wantLevel: 5, accountLevel: 1,
        });
        expect(checkbox.checked).toBe(true);
        expect([preset.value, want.value, account.value]).toEqual(['middle', '5', '1']);
    });

    it('starts the level selects at the picked preset\'s levels', () => {
        const { preset, want, account, onChange } = mount(defaultFilterCriteria);

        choose(preset, 'high');
        expect([want.value, account.value]).toEqual(['4', '']);
        expect(onChange).toHaveBeenLastCalledWith({ ...defaultFilterCriteria, preset: 'high', wantLevel: 4 });

        choose(preset, 'none');
        expect([want.value, account.value]).toEqual(['', '']);
    });

    it('reports a level change with the full criteria', () => {
        const initial = { ...defaultFilterCriteria, preset: 'middle', wantLevel: 3, accountLevel: 2 } as const;
        const { want, account, onChange } = mount(initial);

        choose(want, '5');
        expect(onChange).toHaveBeenLastCalledWith({ ...initial, wantLevel: 5 });

        choose(account, '');
        expect(onChange).toHaveBeenLastCalledWith({ ...initial, wantLevel: 5, accountLevel: null });
    });

    it('unticks 隱藏已入 in 退 and ticks it again on leaving', () => {
        const { checkbox, preset } = mount({ ...defaultFilterCriteria, hideEntered: true });

        choose(preset, 'withdraw');
        expect(checkbox.checked).toBe(false);

        choose(preset, 'middle');
        expect(checkbox.checked).toBe(true);
    });

    it('reports the hide-entered change with the full criteria', () => {
        const initial = { ...defaultFilterCriteria, preset: 'middle', wantLevel: 3 } as const;
        const { checkbox, onChange } = mount(initial);

        checkbox.checked = true;
        checkbox.dispatchEvent(new Event('change'));

        expect(onChange).toHaveBeenCalledWith({ ...initial, hideEntered: true });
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
