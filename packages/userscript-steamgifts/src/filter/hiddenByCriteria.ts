import type { GiveawayRow } from '../page/giveawayRows';

import type { FilterCriteria } from './criteria';
import { type LevelBound, presetOf } from './presets';
import { effectiveAccountLevel } from './regionLevels';

/**
 * Whether the criteria hide the row.
 *
 * Each active condition can only hide a row, and the row is hidden if any of them does.
 * So the conditions combine as OR and their order does not matter; for the giveaways kept,
 * the preset's want level and account level combine as AND. The account level compared is the
 * higher of the required one and the one the region restriction counts as (see regionLevels.ts).
 *
 * @param hasSearchQuery The page has a search query, e.g. `?q=`. Entered giveaways then stay
 *   visible, as in SteamGifts Helper. The other conditions still apply.
 */
export function isHiddenByCriteria(row: GiveawayRow, criteria: FilterCriteria, hasSearchQuery: boolean): boolean {
    if (criteria.hideEntered && row.entered && !hasSearchQuery) {
        return true;
    }
    if (criteria.hideLevelRestricted && row.accountLevel > 0) {
        return true;
    }
    if (criteria.hideRegionRestricted && row.regionRestricted) {
        return true;
    }
    const preset = presetOf(criteria.preset);
    if (preset.bound === null) {
        return false;
    }
    if (criteria.wantLevel !== null) {
        if (row.wantLevel === null) {
            if (!preset.keepUnmatched) {
                return true;
            }
        } else if (isOutside(row.wantLevel, criteria.wantLevel, preset.bound)) {
            return true;
        }
    }
    return criteria.accountLevel !== null && isOutside(effectiveAccountLevel(row), criteria.accountLevel, preset.bound);
}

/** `atLeast` puts levels below `bound` outside, `atMost` those above it. */
function isOutside(level: number, bound: number, direction: LevelBound): boolean {
    return direction === 'atLeast' ? level < bound : level > bound;
}
