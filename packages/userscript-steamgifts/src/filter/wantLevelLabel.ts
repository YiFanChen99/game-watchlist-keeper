import type { GiveawayRowElement } from '../page/giveawayRows';
import { readWantLabel, type WantLabel } from '../page/wantLevel';

const labelClass = 'ekko-want-level';

/** The shape of SteamGifts' `Level N+` in one orange for every level, so it stands apart from the green levels. */
const aboveStyle: Partial<CSSStyleDeclaration> = {
    fontWeight: '700', color: '#c0651a', boxShadow: 'none',
    backgroundImage: 'linear-gradient(#fbeadb, #f3d9c2)', border: '1px solid #e0a06a',
};

/** The same shape in grey, for a want level the filter cannot compare: it is neither above nor at the picked one. */
const unknownStyle: Partial<CSSStyleDeclaration> = {
    fontWeight: '700', color: '#6b6d70', boxShadow: 'none',
    backgroundImage: 'linear-gradient(#f2f2f2, #e2e2e2)', border: '1px solid #a8aaad',
};

/** The label of a row matching no sheet game. */
const unmatchedLabel: WantLabel = { text: 'W?', tooltip: '對不到 Sheet' };

/**
 * Shows the annotation's want level, e.g. `W4` or `W3/2`, at the end of the columns of each row
 * whose want level is above the picked one, or above 0 without one; with the matched sheet games
 * as the tooltip. A row without a want level the filter can compare gets a grey label, so it is not
 * taken for one at the picked level: its own text for a sheet game without a number, e.g. `W-No`,
 * and `W?` for a row matching no sheet game. It goes after `≈ Level N+`, so it is drawn after the
 * effective levels. The rule is the same for every preset: under one keeping the levels below, the
 * rows above are hidden. Calling it again updates the labels, e.g. once the picked want level changed.
 */
export function showWantLevels(rows: GiveawayRowElement[], pickedWantLevel: number | null): void {
    for (const { element, row } of rows) {
        const existing = element.querySelector<HTMLElement>(`.${labelClass}`);
        const columns = element.querySelector('.giveaway__columns');
        const shown = labelOf(row.wantLevel, readWantLabel(element), pickedWantLevel);
        if (!shown || !columns) {
            existing?.remove();
            continue;
        }
        const label = existing ?? document.createElement('div');
        label.className = labelClass;
        Object.assign(label.style, shown.style);
        label.textContent = shown.label.text;
        label.title = shown.label.tooltip;
        // Also moves an existing label after an `≈ Level N+` added since.
        columns.append(label);
    }
}

/** What a row shows: its label and style, or null for no label. */
function labelOf(
    wantLevel: number | null,
    wantLabel: WantLabel | null,
    pickedWantLevel: number | null,
): { label: WantLabel; style: Partial<CSSStyleDeclaration> } | null {
    if (wantLevel === null) {
        return { label: wantLabel ?? unmatchedLabel, style: unknownStyle };
    }
    if (wantLevel <= (pickedWantLevel ?? 0) || !wantLabel) {
        return null;
    }
    return { label: wantLabel, style: aboveStyle };
}
