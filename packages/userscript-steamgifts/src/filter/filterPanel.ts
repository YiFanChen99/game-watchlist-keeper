import type { FilterCriteria } from './criteria';

/** The list filter's controls above the list, and the count of rows it shows and hides. */
export interface FilterPanel {
    readonly element: HTMLElement;
    showCounts(shown: number, hidden: number): void;
    /** Inserts the panel right before `row`, in the row's container; does nothing without a row. */
    mountBefore(row: HTMLElement | null): void;
}

/** The wishlist levels (期待度) offered as the minimum. */
const wantLevels = [1, 2, 3, 4, 5];

/**
 * Creates the panel. A change calls `onChange` with the full criteria, so the caller saves and
 * applies them. The conditions the panel does not show are kept as they were.
 */
export function createFilterPanel(initial: FilterCriteria, onChange: (criteria: FilterCriteria) => void): FilterPanel {
    let criteria = initial;

    const element = document.createElement('div');
    element.className = 'ekko-filter-panel';
    Object.assign(element.style, {
        display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px', margin: '8px 0', fontSize: '14px',
    });

    const enteredBox = document.createElement('input');
    enteredBox.type = 'checkbox';
    enteredBox.checked = criteria.hideEntered;
    const enteredLabel = document.createElement('label');
    enteredLabel.append(enteredBox, ' 隱藏已 entered');

    const wantSelect = document.createElement('select');
    wantSelect.append(optionOf('', '期待度下限：無'));
    for (const level of wantLevels) {
        wantSelect.append(optionOf(String(level), `期待度下限：W${level} 以上`));
    }
    wantSelect.value = criteria.minimumWantLevel === null ? '' : String(criteria.minimumWantLevel);

    const countText = document.createElement('span');

    const notify = () => {
        criteria = {
            ...criteria,
            hideEntered: enteredBox.checked,
            minimumWantLevel: wantSelect.value === '' ? null : Number(wantSelect.value),
        };
        onChange(criteria);
    };
    enteredBox.addEventListener('change', notify);
    wantSelect.addEventListener('change', notify);

    element.append(enteredLabel, wantSelect, countText);

    return {
        element,
        showCounts(shown, hidden) {
            countText.textContent = `顯示 ${shown} 筆，隱藏 ${hidden} 筆`;
        },
        mountBefore(row) {
            row?.parentElement?.insertBefore(element, row);
        },
    };
}

function optionOf(value: string, text: string): HTMLOptionElement {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    return option;
}
