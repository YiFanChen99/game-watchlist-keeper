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

const pagesBaseUrl = 'https://yifanchen99.github.io/game-watchlist-keeper/steamgifts';

/** Repeated keys (`match`, `connect`) are expressed as arrays. */
export const metadata = {
    name: 'Ekko SteamGifts Annotator',
    namespace: 'https://github.com/YiFanChen99/game-watchlist-keeper',
    version: pkg.version,
    description: pkg.description,
    author: pkg.author,
    match: [
        '*://www.steamgifts.com/giveaways/search*',
        '*://www.steamgifts.com/giveaway/*',
        // The setup page, where the token and API key are entered once for every script.
        'https://yifanchen99.github.io/game-watchlist-keeper/setup.html',
    ],
    grant: ['GM_xmlhttpRequest', 'GM_getValue', 'GM_setValue', 'GM_deleteValue'],
    connect: [
        'script.google.com',
        // Apps Script web apps 302-redirect /exec responses here.
        'script.googleusercontent.com',
        'www.steamgifts.com',
        // ↻ refreshes a row from the store page and its reviews,
        'store.steampowered.com',
        'api.steampowered.com',
        // and 最低off from ITAD's lowest price.
        'api.isthereanydeal.com',
    ],
    icon: `${pagesBaseUrl}/favicon.ico`,
    downloadURL: `${pagesBaseUrl}/Script.user.js`,
};

const devBaseUrl = 'https://yifanchen99.github.io/game-watchlist-keeper/dev/steamgifts';

/**
 * Development build metadata (`build --dev`), published from the `dev` branch.
 * Its own `@name` and `@namespace` keep it installed next to the production script.
 * `@version` is a build timestamp (minutes since epoch) so every dev build is newer than the
 * last one and Tampermonkey picks it up. Only dev builds compare against it, never production.
 * Everything else (match, grant, connect) stays the same as production.
 */
export const devMetadata = {
    ...metadata,
    name: `${metadata.name} (dev)`,
    namespace: `${metadata.namespace}/dev`,
    version: `${pkg.version}.${Math.floor(Date.now() / 60000)}`,
    downloadURL: `${devBaseUrl}/Script.dev.user.js`,
};

/**
 * @param {typeof metadata} [meta] Metadata to render; defaults to the production metadata.
 * @returns {string} The `// ==UserScript== ... // ==/UserScript==` block.
 */
export function buildBanner(meta = metadata) {
    const entries = Object.entries(meta).flatMap(([key, value]) =>
        (Array.isArray(value) ? value : [value]).map(item => [key, item])
    );
    const keyWidth = Math.max(...entries.map(([key]) => key.length));

    const lines = entries.map(
        ([key, value]) => `// @${key.padEnd(keyWidth)}  ${value}`
    );
    return ['// ==UserScript==', ...lines, '// ==/UserScript==', ''].join('\n');
}
