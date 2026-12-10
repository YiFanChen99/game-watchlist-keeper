import type { GiveawayRowElement } from './filter/applyHiddenState';
import type { GiveawayRow } from './filter/hiddenByCriteria';

/** The SteamGifts list row. The only place that reads SteamGifts' list-row selectors for the filter. */
const rowSelector = '.giveaway__row-outer-wrap';

/** The want level HeaderModifier put on the row; null when no sheet game matched it. */
function wantLevelOf(element: HTMLElement): number | null {
    const want = element.dataset.ekkoWant;
    return want === undefined ? null : Number(want);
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
            wantLevel: wantLevelOf(element),
        };
        rows.push({ element, row });
    }
    return rows;
}
