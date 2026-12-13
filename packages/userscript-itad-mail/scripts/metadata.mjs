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
const distBaseUrl = 'https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist/itad-mail';

/** Repeated keys (`match`, `connect`) are expressed as arrays. */
export const metadata = {
    name: 'Ekko ITAD Mail Annotator',
    namespace: 'https://github.com/YiFanChen99/game-watchlist-keeper',
    version: pkg.version,
    description: pkg.description,
    author: pkg.author,
    match: [
        'https://mail.google.com/*',
        // The setup page, where the token and API key are entered once for every script.
        'https://yifanchen99.github.io/game-watchlist-keeper/setup.html',
    ],
    grant: ['GM_xmlhttpRequest', 'GM_getValue', 'GM_setValue', 'GM_deleteValue', 'GM_openInTab'],
    connect: [
        'script.google.com',
        // Apps Script web apps 302-redirect /exec responses here.
        'script.googleusercontent.com',
        // The bundle pages' APIs (@watchlist/bundle-price-scraper).
        'www.fanatical.com',
    ],
    // Gmail's own favicon, where the script runs; this URL redirects to the current one.
    icon: 'https://mail.google.com/favicon.ico',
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
