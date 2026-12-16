import { readRegionCount } from './regionCount';
import { readWantLevel } from './wantLevel';

/** What a feature, e.g. the filter, reads about one giveaway row. */
export interface GiveawayRow {
    /** In the Featured box above the list, also while `Show N More` folds the row. */
    featured: boolean;
    entered: boolean;
    /** The SteamGifts account level the giveaway requires, from `Level 2+`; 0 when it requires none. */
    accountLevel: number;
    /** The minutes from the giveaway's creation to its end, not the time left; `null` when the row does not show both times. */
    durationMinutes: number | null;
    /** The number of copies given away, from the heading's `(3 Copies)`; 1 without it. */
    copies: number;
    /** The number of regions a region-restricted giveaway is open to, once the annotation has read it; `null` before that and without a restriction. */
    regionCount: number | null;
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

/** SteamGifts' Featured box above the list. Its rows are list rows too, in the page even while `Show N More` folds them. */
const featuredBoxSelector = '.pinned-giveaways';

/** The line above the Featured box, with its `Featured` tab and `Show N More`. */
const featuredHeaderSelector = '.pinned-giveaways-header';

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

/** The Featured box and the line above it, which SteamGifts draws even around no visible row; empty without Featured. */
export function featuredBoxParts(root: ParentNode): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>(`${featuredHeaderSelector}, ${featuredBoxSelector}`)];
}

/** Whether the giveaway of a list row is entered: SteamGifts fades its inner wrap with `is-faded`. */
export function isEntered(row: HTMLElement): boolean {
    return row.querySelector('.giveaway__row-inner-wrap.is-faded') !== null;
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
            featured: element.closest(featuredBoxSelector) !== null,
            entered: isEntered(element),
            accountLevel: readAccountLevel(element),
            durationMinutes: readDurationMinutes(element),
            copies: readCopies(element),
            regionCount: readRegionCount(element),
            wantLevel: readWantLevel(element),
        };
        rows.push({ element, row });
    }
    return rows;
}

/**
 * The account level a row requires. SteamGifts shows `Level N+` in this element only when the
 * giveaway needs an account level; a text without a number counts as no level.
 */
function readAccountLevel(row: HTMLElement): number {
    const text = row.querySelector('.giveaway__column--contributor-level')?.textContent ?? '';
    const digits = /\d+/.exec(text);
    return digits ? Number(digits[0]) : 0;
}

/** The copies a row's giveaway has. SteamGifts shows `(3 Copies)` before the points only when there are several. */
function readCopies(row: HTMLElement): number {
    for (const thin of row.querySelectorAll('.giveaway__heading__thin')) {
        const match = /\(([\d,]+) Copies\)/.exec(thin.textContent);
        if (match?.[1]) {
            return Number(match[1].replaceAll(',', ''));
        }
    }
    return 1;
}

/**
 * The minutes a row's giveaway is open in all. Its columns show the end (`5 hours remaining`) and then
 * the creation (`1 day ago by …`), each with its Unix time in seconds. The page does not show when a
 * giveaway scheduled for later starts, so such a one counts from its creation.
 */
function readDurationMinutes(row: HTMLElement): number | null {
    const [end, created] = [...row.querySelectorAll<HTMLElement>('.giveaway__columns [data-timestamp]')]
        .map(element => Number(element.dataset.timestamp));
    if (end === undefined || created === undefined) {
        return null;
    }
    const minutes = (end - created) / 60;
    return minutes > 0 ? minutes : null;
}
