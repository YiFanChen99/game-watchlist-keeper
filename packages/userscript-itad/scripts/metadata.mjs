/**
 * Single source of truth for the userscript metadata block.
 *
 * `@updateURL` is intentionally omitted: when absent, Tampermonkey falls back to
 * `@downloadURL` for update checks, so there is no second file to keep in sync.
 *
 * `version`, `description` and `author` are read from package.json so they cannot drift.
 * `name` stays separate: package.json holds the npm slug, this holds the display name.
 */

import pkg from '../package.json' with { type: 'json' };

/**
 * The same files as Pages, on the `dist` branch (see publish.yml). Installing and downloading from here
 * lets Tampermonkey link the script to this repo; from github.io it links a nonexistent repo.
 */
const distBaseUrl = 'https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/itad';

/** Repeated keys (`match`) are expressed as arrays. */
export const metadata = {
    name: 'Ekko ITAD Waitlist Rule Writer',
    namespace: 'https://github.com/YiFanChen99/game-watchlist-keeper',
    version: pkg.version,
    description: pkg.description,
    author: pkg.author,
    // `/steam/app/<AppID>/` redirects here, keeping the `#ekko-rule=…` or `#ekko-remove` hash.
    match: ['https://isthereanydeal.com/game/*'],
    // Only the page's own DOM is touched: no storage, no requests. `window.close` lets the script
    // close the tab after a change (a rule set, a game added or removed), which the browser refuses when the tab's history has more
    // than one entry (e.g. the rule request came by hashchange).
    grant: ['window.close'],
    // ITAD's favicon; the file name carries a content hash, so it changes when ITAD replaces the icon.
    icon: 'https://isthereanydeal.com/public/icons/favicon-96x96-cf2daf2d.png',
    downloadURL: `${distBaseUrl}/Script.user.js`,
};

/**
 * @returns {string} The `// ==UserScript== ... // ==/UserScript==` block.
 */
export function buildBanner() {
    const entries = Object.entries(metadata).flatMap(([key, value]) =>
        (Array.isArray(value) ? value : [value]).map(item => [key, item])
    );
    const keyWidth = Math.max(...entries.map(([key]) => key.length));

    const lines = entries.map(
        ([key, value]) => `// @${key.padEnd(keyWidth)}  ${value}`
    );
    return ['// ==UserScript==', ...lines, '// ==/UserScript==', ''].join('\n');
}
