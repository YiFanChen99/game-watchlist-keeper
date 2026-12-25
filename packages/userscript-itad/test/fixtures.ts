import { readFileSync } from 'node:fs';
import { join } from 'node:path';

function load(name: string): string {
    return readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
}

/**
 * The rule beside the Waitlist button on Whisper of the House's ITAD page, a custom rule of
 * `≤$161`, cut at least 35%.
 */
export function loadRuleContainer(): string {
    return load('rule-container.html');
}

/**
 * The editor that clicking that rule opens, without `open`. Field values are properties, not
 * attributes, so the page's 161 and 35 are not in it: tests fill them in.
 */
export function loadRuleDialog(): string {
    return load('rule-dialog.html');
}

/**
 * The currency picker that the editor's currency button opens, from Dragon Age: Origins' rule in
 * USD, without `open`. Its second group, every other currency, is cut down to AED alone of its 143.
 */
export function loadCurrencyDialog(): string {
    return load('currency-dialog.html');
}

/**
 * The `Select category` dialog that adding a game opens, its default category selected, without
 * `open`. Put together from the templates in ITAD's scripts, not captured from the page.
 */
export function loadCategoryDialog(): string {
    return load('category-dialog.html');
}

/**
 * The `Rule Selection` dialog that follows, for a game without a custom rule, without `open`. Put
 * together like the category dialog.
 */
export function loadRuleSelectionDialog(): string {
    return load('rule-selection-dialog.html');
}

/**
 * The `Remove from Waitlist?` dialog that clicking the active Waitlist button opens, from Lost in
 * Play's page, without `open`.
 */
export function loadRemoveDialog(): string {
    return load('remove-dialog.html');
}
