/**
 * The list row attribute that carries the want level from the annotation to the filter:
 * `annotate/` writes it and `readGiveawayRows` reads it for `filter/`, so neither imports the other.
 */
const wantLevelDataKey = 'ekkoWant';

/** Writes the want level on a list row as `data-ekko-want`; removes it when there is no level. */
export function writeWantLevel(row: HTMLElement, level: number | null): void {
    if (level === null) {
        delete row.dataset[wantLevelDataKey];
    } else {
        row.dataset[wantLevelDataKey] = String(level);
    }
}

/** The want level written on a list row, or null when there is none or it is not an integer. */
export function readWantLevel(row: HTMLElement): number | null {
    const value = row.dataset[wantLevelDataKey];
    if (value === undefined) {
        return null;
    }
    const level = Number(value);
    return Number.isInteger(level) ? level : null;
}
