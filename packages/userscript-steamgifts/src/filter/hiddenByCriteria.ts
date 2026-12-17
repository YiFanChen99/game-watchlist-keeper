import type { GiveawayRow } from '../page/giveawayRows';

import type { FilterCriteria } from './criteria';
import { effectiveLevelOf } from './effectiveLevel';
import { accountLevelsPerWantLevel, type LevelBound, presetOf } from './presets';

/**
 * Whether the criteria hide the row.
 *
 * Each active condition can only hide a row, and the row is hidden if any of them does.
 * So the conditions combine as OR and their order does not matter; for the giveaways kept,
 * the preset's want level and account level combine as AND. The account level compared is the
 * effective one, which a short time to enter, a region restriction and several copies raise (see
 * effectiveLevel.ts). With both levels set, a preset that keeps the levels above also adds to it for
 * each want level above the picked one (`accountLevelsPerWantLevel`).
 * With either level set, the Featured giveaways are hidden whatever their own levels.
 *
 * @param hasSearchQuery The page has a search query, e.g. `?q=`. Entered giveaways then stay
 *   visible, as in SteamGifts Helper. The other conditions still apply.
 */
export function isHiddenByCriteria(row: GiveawayRow, criteria: FilterCriteria, hasSearchQuery: boolean): boolean {
    if (criteria.hideEntered && row.entered && !hasSearchQuery) {
        return true;
    }
    if (row.featured && (criteria.wantLevel !== null || criteria.accountLevel !== null)) {
        return true;
    }
    const preset = presetOf(criteria.preset);
    if (criteria.wantLevel !== null) {
        if (row.wantLevel === null) {
            if (!preset.keepUnmatched) {
                return true;
            }
        } else if (isOutside(row.wantLevel, criteria.wantLevel, preset.bound)) {
            return true;
        }
    }
    if (criteria.accountLevel === null) {
        return false;
    }
    const raise = preset.bound === 'atLeast' ? raiseByWantLevel(row.wantLevel, criteria.wantLevel) : 0;
    return isOutside(effectiveLevelOf(row).level + raise, criteria.accountLevel, preset.bound);
}

/** What the want level adds to the account level; nothing for an unmatched giveaway or without a picked want level. */
function raiseByWantLevel(wantLevel: number | null, picked: number | null): number {
    return wantLevel === null || picked === null ? 0 : (wantLevel - picked) * accountLevelsPerWantLevel;
}

/** `atLeast` puts levels below `bound` outside, `atMost` those above it. */
function isOutside(level: number, bound: number, direction: LevelBound): boolean {
    return direction === 'atLeast' ? level < bound : level > bound;
}
