import { featuredBoxParts, type GiveawayRowElement } from '../page/giveawayRows';

import type { FilterCriteria } from './criteria';
import { isHiddenByCriteria } from './hiddenByCriteria';

/** Set on a row the filter hides, and on the Featured box without a row left. The injected stylesheet turns it into `display: none`. */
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
 * The Featured box goes with its last row, so no empty frame and `Show N More` stay.
 *
 * @returns How many rows are shown and hidden.
 */
export function applyHiddenState(
    rows: GiveawayRowElement[],
    criteria: FilterCriteria,
    hasSearchQuery: boolean,
): { shown: number; hidden: number } {
    let hidden = 0;
    let featuredShown = false;
    for (const { element, row } of rows) {
        const isHidden = isHiddenByCriteria(row, criteria, hasSearchQuery);
        element.toggleAttribute(hiddenAttribute, isHidden);
        if (isHidden) {
            hidden++;
        } else if (row.featured) {
            featuredShown = true;
        }
    }
    for (const part of featuredBoxParts(document)) {
        part.toggleAttribute(hiddenAttribute, !featuredShown);
    }
    return { shown: rows.length - hidden, hidden };
}
