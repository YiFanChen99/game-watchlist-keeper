import type { GiveawayRow } from '../page/giveawayRows';

/**
 * A region restriction cuts the giveaway's entrants as an account level does, so the filter counts
 * it as a level: the narrowest bound the region count is within gives the level. Change the bounds here.
 */
export interface RegionLevel {
    /** Region counts up to this one count as `level`. */
    readonly maxRegions: number;
    readonly level: number;
}

/** From the narrowest region count up; a count above every bound counts as no level. */
export const regionLevels: readonly RegionLevel[] = [
    { maxRegions: 3, level: 6 },
    { maxRegions: 30, level: 4 },
    { maxRegions: 90, level: 3 },
    { maxRegions: 240, level: 1 },
];

/**
 * The account level a region count counts as. No count (not region-restricted, or not read yet) or
 * 0 (a region page without results, which should not happen to a giveaway the user can see) counts as none.
 */
export function regionLevelOf(regionCount: number | null): number {
    if (regionCount === null || regionCount <= 0) {
        return 0;
    }
    return regionLevels.find(bound => regionCount <= bound.maxRegions)?.level ?? 0;
}

/** The account level the filter compares: the higher of the one the giveaway requires and the one its regions count as. */
export function effectiveAccountLevel(row: GiveawayRow): number {
    return Math.max(row.accountLevel, regionLevelOf(row.regionCount));
}
