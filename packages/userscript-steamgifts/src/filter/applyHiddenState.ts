import { type GiveawayRow, isHiddenByCriteria } from './hiddenByCriteria';
import type { FilterCriteria } from './criteria';

/** A giveaway row on the page, with the element that the filter hides. */
export interface GiveawayRowElement {
    element: HTMLElement;
    row: GiveawayRow;
}

/** Set on a row the filter hides. The injected stylesheet turns it into `display: none`. */
export const hiddenAttribute = 'data-ekko-hidden';

const styleId = 'ekko-filter-style';

/**
 * Injects the one rule that hides marked rows. Calling it again does nothing.
 * A hidden row takes no space, so the page gets shorter instead of keeping blank gaps.
 */
export function injectFilterStyle(doc: Document = document): void {
    if (doc.getElementById(styleId)) {
        return;
    }
    const style = doc.createElement('style');
    style.id = styleId;
    style.textContent = `[${hiddenAttribute}] { display: none !important; }`;
    doc.head.append(style);
}

/**
 * Sets or removes the hidden attribute on every row, according to the criteria.
 * It rewrites all rows on each call, so changing the criteria needs no reload and no other bookkeeping.
 *
 * @returns How many rows are shown and hidden.
 */
export function applyHiddenState(
    rows: GiveawayRowElement[],
    criteria: FilterCriteria,
    hasSearchQuery: boolean,
): { shown: number; hidden: number } {
    let hidden = 0;
    for (const { element, row } of rows) {
        const isHidden = isHiddenByCriteria(row, criteria, hasSearchQuery);
        element.toggleAttribute(hiddenAttribute, isHidden);
        if (isHidden) {
            hidden++;
        }
    }
    return { shown: rows.length - hidden, hidden };
}
