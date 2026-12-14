import { readWantLevel } from './wantLevel';

/** What a feature, e.g. the filter, reads about one giveaway row. */
export interface GiveawayRow {
    entered: boolean;
    /** The giveaway requires a SteamGifts account level. */
    levelRestricted: boolean;
    regionRestricted: boolean;
    /** The lowest wishlist level (期待度) among the matched sheet games; `null` when none matched. */
    wantLevel: number | null;
}

/** A giveaway row on the page, with its element, e.g. the one the filter hides. */
export interface GiveawayRowElement {
    element: HTMLElement;
    row: GiveawayRow;
}

/**
 * The SteamGifts list row. The list page selectors that features share live only in this file;
 * one that a single feature uses stays in it, e.g. the quick-entry buttons in quickEntry/.
 */
const rowSelector = '.giveaway__row-outer-wrap';

/** The list heading's title box, `Giveaways`; the heading's other boxes (e.g. the settings cog) follow it. */
const headingTitleSelector = '.page__heading > .page__heading__breadcrumbs';

/** The list row that `element` is in, or null when it is not in one (e.g. on a giveaway page). */
export function listRowOf(element: Element): HTMLElement | null {
    return element.closest<HTMLElement>(rowSelector);
}

/** The first list heading's title box under `root`, or null when there is none. */
export function listHeadingTitle(root: ParentNode): HTMLElement | null {
    return root.querySelector<HTMLElement>(headingTitleSelector);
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
