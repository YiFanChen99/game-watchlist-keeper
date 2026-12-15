/**
 * The list row attribute that carries a region-restricted giveaway's region count from the
 * annotation to the filter: `annotate/` writes it once it has read the giveaway's region page, and
 * `readGiveawayRows` reads it for `filter/`, so neither imports the other.
 */
const regionCountDataKey = 'ekkoRegions';

/** Writes the number of regions the giveaway is open to on a list row as `data-ekko-regions`. */
export function writeRegionCount(row: HTMLElement, count: number): void {
    row.dataset[regionCountDataKey] = String(count);
}

/** The region count written on a list row, or null when there is none (yet) or it is not an integer. */
export function readRegionCount(row: HTMLElement): number | null {
    const value = row.dataset[regionCountDataKey];
    if (value === undefined) {
        return null;
    }
    const count = Number(value);
    return Number.isInteger(count) ? count : null;
}
