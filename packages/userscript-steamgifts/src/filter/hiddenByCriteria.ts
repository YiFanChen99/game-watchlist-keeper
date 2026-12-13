import type { FilterCriteria } from './criteria';

/** What the filter needs to know about one giveaway row. */
export interface GiveawayRow {
    entered: boolean;
    /** The giveaway requires a SteamGifts account level. */
    levelRestricted: boolean;
    regionRestricted: boolean;
    /** The lowest wishlist level (期待度) among the matched sheet games; `null` when none matched. */
    wantLevel: number | null;
}

/**
 * Whether the criteria hide the row.
 *
 * Each active condition can only hide a row, and the row is hidden if any of them does.
 * So the conditions combine as OR and their order does not matter.
 *
 * @param hasSearchQuery The page has a search query, e.g. `?q=`. Entered giveaways then stay
 *   visible, as in SteamGifts Helper. The other conditions still apply.
 */
export function isHiddenByCriteria(row: GiveawayRow, criteria: FilterCriteria, hasSearchQuery: boolean): boolean {
    if (criteria.hideEntered && row.entered && !hasSearchQuery) {
        return true;
    }
    if (criteria.hideLevelRestricted && row.levelRestricted) {
        return true;
    }
    if (criteria.hideRegionRestricted && row.regionRestricted) {
        return true;
    }
    if (criteria.wantLevel !== null) {
        if (row.wantLevel === null) {
            return !criteria.keepUnmatched;
        }
        const outside = criteria.wantLevelBound === 'atLeast'
            ? row.wantLevel < criteria.wantLevel
            : row.wantLevel > criteria.wantLevel;
        if (outside) {
            return true;
        }
    }
    return false;
}
