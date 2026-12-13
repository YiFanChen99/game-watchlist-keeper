import type { FilterCriteria, WantLevelBound } from './criteria';

/** The list filter's controls in the list heading, and the count of rows it hides. */
export interface FilterPanel {
    readonly element: HTMLElement;
    showHiddenCount(hidden: number): void;
    /**
     * Inserts the panel right after `title`, the heading's `Giveaways` breadcrumbs, so it sits at the
     * heading's right as one more of its boxes; does nothing without a title.
     */
    mountAfter(title: HTMLElement | null): void;
}

/** The wishlist levels (期待度) offered as the bound. */
const wantLevels = [1, 2, 3, 4, 5];

/**
 * The panel's own layout. SteamGifts' `.page__heading > *` rule gives it the box of the heading's
 * other items (border, padding, 22px line), so the controls must fit in that line to keep the heading's height.
 */
const panelStyle: Partial<CSSStyleDeclaration> = {
    display: 'flex', alignItems: 'center', gap: '8px', whiteSpace: 'nowrap', fontWeight: 'normal',
};
const controlStyle: Partial<CSSStyleDeclaration> = {
    height: '22px', margin: '0', padding: '0 2px', fontSize: '13px', lineHeight: '20px', boxSizing: 'border-box',
};

/**
 * Creates the panel. A change calls `onChange` with the full criteria, so the caller saves and
 * applies them. The conditions the panel does not show are kept as they were.
 */
export function createFilterPanel(initial: FilterCriteria, onChange: (criteria: FilterCriteria) => void): FilterPanel {
    let criteria = initial;

    const element = document.createElement('div');
    element.className = 'ekko-filter-panel';
    Object.assign(element.style, panelStyle);

    const enteredBox = document.createElement('input');
    enteredBox.type = 'checkbox';
    enteredBox.checked = criteria.hideEntered;
    Object.assign(enteredBox.style, { margin: '0 4px 0 0' });
    const enteredLabel = document.createElement('label');
    Object.assign(enteredLabel.style, { display: 'flex', alignItems: 'center', cursor: 'pointer' });
    enteredLabel.append(enteredBox, '隱藏已入');

    const want = wantLevelControl(criteria.wantLevelBound, criteria.wantLevel);

    const countText = document.createElement('span');

    const notify = () => {
        criteria = {
            ...criteria,
            hideEntered: enteredBox.checked,
            wantLevel: want.level.value === '' ? null : Number(want.level.value),
            wantLevelBound: want.bound.value as WantLevelBound,
        };
        onChange(criteria);
    };
    enteredBox.addEventListener('change', notify);
    want.bound.addEventListener('change', notify);
    want.level.addEventListener('change', notify);

    element.append(enteredLabel, want.element, countText);

    return {
        element,
        showHiddenCount(hidden) {
            countText.textContent = `已篩 ${hidden} 筆`;
        },
        mountAfter(title) {
            title?.after(element);
        },
    };
}

/**
 * The want level bound as two selects, e.g. `滿` `W3` (W3 and above) or `頂` `W3` (W3 and below);
 * the level's empty option `—` turns the condition off.
 */
function wantLevelControl(bound: WantLevelBound, level: number | null): {
    element: HTMLElement; bound: HTMLSelectElement; level: HTMLSelectElement;
} {
    const boundSelect = document.createElement('select');
    Object.assign(boundSelect.style, controlStyle);
    boundSelect.title = '滿：只留期待度在這以上的；頂：只留期待度在這以下的';
    boundSelect.append(optionOf('atLeast', '滿'), optionOf('atMost', '頂'));
    boundSelect.value = bound;

    const levelSelect = document.createElement('select');
    Object.assign(levelSelect.style, controlStyle);
    levelSelect.append(optionOf('', '—'));
    for (const wantLevel of wantLevels) {
        levelSelect.append(optionOf(String(wantLevel), `W${wantLevel}`));
    }
    levelSelect.value = level === null ? '' : String(level);

    const element = document.createElement('span');
    Object.assign(element.style, { display: 'flex', alignItems: 'center', gap: '2px' });
    element.append(boundSelect, levelSelect);
    return { element, bound: boundSelect, level: levelSelect };
}

function optionOf(value: string, text: string): HTMLOptionElement {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    return option;
}
