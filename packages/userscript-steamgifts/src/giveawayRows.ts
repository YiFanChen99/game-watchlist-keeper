import type { GiveawayRowElement } from './filter/applyHiddenState';
import type { GiveawayRow } from './filter/hiddenByCriteria';
import { readWantLevel } from './filter/wantLevel';

/** The SteamGifts list row. The only place that holds SteamGifts' list-row selectors. */
const rowSelector = '.giveaway__row-outer-wrap';

/** The list row that `element` is in, or null when it is not in one (e.g. on a giveaway page). */
export function listRowOf(element: Element): HTMLElement | null {
    return element.closest<HTMLElement>(rowSelector);
}

/** The first list row under `root`, or null when there is none. */
export function firstListRow(root: ParentNode): HTMLElement | null {
    return root.querySelector<HTMLElement>(rowSelector);
}

/**
 * Reads every list row under `root`. Read again on each filter run, not cached, so a row
 * entered since the last run counts as entered.
 */
export function readGiveawayRows(root: ParentNode): GiveawayRowElement[] {
    const rows: GiveawayRowElement[] = [];
    for (const element of root.querySelectorAll<HTMLElement>(rowSelector)) {
        // A row without a heading is not a giveaway.
        if (element.querySelector('.giveaway__heading__name') === null) {
            continue;
        }
        const row: GiveawayRow = {
            entered: element.querySelector('.giveaway__row-inner-wrap.is-faded') !== null,
            // SteamGifts shows `Level N+` in this element only when the giveaway needs an account level.
            levelRestricted: element.querySelector('.giveaway__column--contributor-level') !== null,
            regionRestricted: element.querySelector('.giveaway__column--region-restricted') !== null,
            wantLevel: readWantLevel(element),
        };
        rows.push({ element, row });
    }
    return rows;
}
