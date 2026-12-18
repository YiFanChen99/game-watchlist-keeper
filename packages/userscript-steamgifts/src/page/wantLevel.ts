/**
 * The list row attributes that carry the want level and its label from the annotation to the filter:
 * `annotate/` writes them, and `filter/` reads them (the level through `readGiveawayRows`), so neither imports the other.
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

/** What the want label shows on a list row: the annotation's text, e.g. `W3/2`, and one line per matched sheet game. */
export interface WantLabel {
    text: string;
    tooltip: string;
}

const wantTextDataKey = 'ekkoWantText';
const wantTooltipDataKey = 'ekkoWantTooltip';

/** Writes the want label on a list row as `data-ekko-want-text` and `data-ekko-want-tooltip`; removes them for null. */
export function writeWantLabel(row: HTMLElement, label: WantLabel | null): void {
    if (label === null) {
        delete row.dataset[wantTextDataKey];
        delete row.dataset[wantTooltipDataKey];
    } else {
        row.dataset[wantTextDataKey] = label.text;
        row.dataset[wantTooltipDataKey] = label.tooltip;
    }
}

/** The want label written on a list row, or null when there is none. */
export function readWantLabel(row: HTMLElement): WantLabel | null {
    const text = row.dataset[wantTextDataKey];
    return text === undefined ? null : { text, tooltip: row.dataset[wantTooltipDataKey] ?? '' };
}
