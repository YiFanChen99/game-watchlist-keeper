import type { FilterCriteria } from './criteria';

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

/** The wishlist levels (期待度) offered as the lower and upper bounds. */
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

    const minimum = wantLevelControl('滿', '只留期待度在這以上的', criteria.minimumWantLevel);
    const maximum = wantLevelControl('頂', '只留期待度在這以下的', criteria.maximumWantLevel);

    const countText = document.createElement('span');

    const notify = () => {
        criteria = {
            ...criteria,
            hideEntered: enteredBox.checked,
            minimumWantLevel: levelOf(minimum.select),
            maximumWantLevel: levelOf(maximum.select),
        };
        onChange(criteria);
    };
    enteredBox.addEventListener('change', notify);
    minimum.select.addEventListener('change', notify);
    maximum.select.addEventListener('change', notify);

    element.append(enteredLabel, minimum.label, maximum.label, countText);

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

/** A `<word> W<n>` pair, e.g. `滿 W3`; its empty option `—` turns the bound off. */
function wantLevelControl(word: string, title: string, level: number | null): { label: HTMLLabelElement; select: HTMLSelectElement } {
    const select = document.createElement('select');
    Object.assign(select.style, controlStyle);
    select.append(optionOf('', '—'));
    for (const wantLevel of wantLevels) {
        select.append(optionOf(String(wantLevel), `W${wantLevel}`));
    }
    select.value = level === null ? '' : String(level);

    const label = document.createElement('label');
    label.title = title;
    Object.assign(label.style, { display: 'flex', alignItems: 'center', gap: '2px' });
    label.append(word, select);
    return { label, select };
}

function levelOf(select: HTMLSelectElement): number | null {
    return select.value === '' ? null : Number(select.value);
}

function optionOf(value: string, text: string): HTMLOptionElement {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = text;
    return option;
}
