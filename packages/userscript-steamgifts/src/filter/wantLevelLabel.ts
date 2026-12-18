import type { GiveawayRowElement } from '../page/giveawayRows';
import { readWantLabel } from '../page/wantLevel';

const labelClass = 'ekko-want-level';

/** The shape of SteamGifts' `Level N+` in one orange for every level, so it stands apart from the green levels. */
const labelStyle: Partial<CSSStyleDeclaration> = {
    fontWeight: '700', color: '#c0651a', boxShadow: 'none',
    backgroundImage: 'linear-gradient(#fbeadb, #f3d9c2)', border: '1px solid #e0a06a',
};

/**
 * Shows the annotation's want level, e.g. `W4` or `W3/2`, at the end of the columns of each row
 * whose want level is above the picked one, or above 0 without one; with the matched sheet games
 * as the tooltip. It goes after `≈ Level N+`, so it is drawn after the effective levels. The rule
 * is the same for every preset: under one keeping the levels below, the rows above are hidden.
 * Calling it again updates the labels, e.g. once the picked want level changed.
 */
export function showWantLevels(rows: GiveawayRowElement[], pickedWantLevel: number | null): void {
    for (const { element, row } of rows) {
        const existing = element.querySelector<HTMLElement>(`.${labelClass}`);
        const wantLabel = readWantLabel(element);
        const columns = element.querySelector('.giveaway__columns');
        if (row.wantLevel === null || row.wantLevel <= (pickedWantLevel ?? 0) || !wantLabel || !columns) {
            existing?.remove();
            continue;
        }
        const label = existing ?? document.createElement('div');
        label.className = labelClass;
        Object.assign(label.style, labelStyle);
        label.textContent = wantLabel.text;
        label.title = wantLabel.tooltip;
        // Also moves an existing label after an `≈ Level N+` added since.
        columns.append(label);
    }
}
