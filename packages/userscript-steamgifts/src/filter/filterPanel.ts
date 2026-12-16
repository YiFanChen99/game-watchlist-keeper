import { clearPreset, type FilterCriteria, pickPreset } from './criteria';
import { accountLevels, filterPresets, type FilterPresetId, wantLevels } from './presets';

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
 * Creates the panel: a preset select, its want level and account level selects and the button that
 * sets the three back to `—`, then 隱藏已入. A change calls `onChange` with the full criteria, so the
 * caller saves and applies them.
 */
export function createFilterPanel(initial: FilterCriteria, onChange: (criteria: FilterCriteria) => void): FilterPanel {
    let criteria = initial;

    const element = document.createElement('div');
    element.className = 'ekko-filter-panel';
    Object.assign(element.style, panelStyle);

    const presetSelect = selectOf(filterPresets.map(preset => [preset.id, preset.label]));
    presetSelect.title = filterPresets.map(preset => `${preset.label}：${preset.description}`).join('\n');
    const wantSelect = levelSelectOf(wantLevels, 'W');
    wantSelect.title = '期待度';
    const accountSelect = levelSelectOf(accountLevels, 'Lv');
    accountSelect.title = '要求的帳號等級概念';
    const clearButton = document.createElement('button');
    clearButton.type = 'button';
    clearButton.title = '清除篩選';
    clearButton.innerHTML = '<i class="fa fa-times-circle"></i>';
    Object.assign(clearButton.style, controlStyle, { padding: '0 4px', cursor: 'pointer' });
    const presetControls = document.createElement('span');
    Object.assign(presetControls.style, { display: 'flex', alignItems: 'center', gap: '2px' });
    presetControls.append(presetSelect, wantSelect, accountSelect, clearButton);

    const enteredBox = document.createElement('input');
    enteredBox.type = 'checkbox';
    Object.assign(enteredBox.style, { margin: '0 4px 0 0' });
    const enteredLabel = document.createElement('label');
    Object.assign(enteredLabel.style, { display: 'flex', alignItems: 'center', cursor: 'pointer' });
    enteredLabel.append(enteredBox, '隱藏已入');

    const countText = document.createElement('span');

    /** Shows `criteria`; picking a preset changes the other controls too. */
    const render = () => {
        presetSelect.value = criteria.preset;
        wantSelect.value = levelValue(criteria.wantLevel);
        accountSelect.value = levelValue(criteria.accountLevel);
        enteredBox.checked = criteria.hideEntered;
    };
    const update = (next: FilterCriteria) => {
        criteria = next;
        render();
        onChange(criteria);
    };
    presetSelect.addEventListener('change', () => {
        update(pickPreset(criteria, presetSelect.value as FilterPresetId));
    });
    wantSelect.addEventListener('change', () => {
        update({ ...criteria, wantLevel: levelOf(wantSelect.value) });
    });
    accountSelect.addEventListener('change', () => {
        update({ ...criteria, accountLevel: levelOf(accountSelect.value) });
    });
    clearButton.addEventListener('click', () => {
        update(clearPreset(criteria));
    });
    enteredBox.addEventListener('change', () => {
        update({ ...criteria, hideEntered: enteredBox.checked });
    });

    render();
    element.append(presetControls, enteredLabel, countText);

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

/** A select of `levels` as `<prefix><level>`, after the empty option `—` that leaves the level out. */
function levelSelectOf(levels: readonly number[], prefix: string): HTMLSelectElement {
    return selectOf([['', '—'], ...levels.map((level): [string, string] => [String(level), `${prefix}${level}`])]);
}

function selectOf(options: readonly (readonly [value: string, text: string])[]): HTMLSelectElement {
    const select = document.createElement('select');
    Object.assign(select.style, controlStyle);
    for (const [value, text] of options) {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        select.append(option);
    }
    return select;
}

function levelValue(level: number | null): string {
    return level === null ? '' : String(level);
}

function levelOf(value: string): number | null {
    return value === '' ? null : Number(value);
}
