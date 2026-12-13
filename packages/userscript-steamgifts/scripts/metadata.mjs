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

/**
 * The same files as Pages, on the `dist` branch (see publish.yml). Downloading from here lets
 * Tampermonkey link the script to this repo; from github.io it links a nonexistent repo.
 */
const distBaseUrl = 'https://raw.githubusercontent.com/YiFanChen99/game-watchlist-keeper/dist';

/** Repeated keys (`match`, `connect`) are expressed as arrays. */
export const metadata = {
    name: 'Ekko SteamGifts Annotator and Filter',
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
    downloadURL: `${distBaseUrl}/steamgifts/Script.user.js`,
};


/**
 * Build time as MMDDTHHmm in Taipei local time, e.g. 1211T1010 for 2026-12-11 10:10.
 * The year is left out on purpose; see devMetadata for what that costs.
 * @param {Date} [date]
 * @returns {string}
 */
export function taipeiStamp(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: 'Asia/Taipei',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23',
    }).formatToParts(date);
    const get = type => parts.find(p => p.type === type).value;
    return `${get('month')}${get('day')}T${get('hour')}${get('minute')}`;
}

/**
 * Development build metadata (`build --dev`), published from the `dev` branch.
 * Its own `@name` and `@namespace` keep it installed next to the production script.
 * That `@namespace` is no real page, so `@homepageURL` points Tampermonkey's 🏠 at this package on `dev`.
 * `@version` is `<package version>.MMDDTHHmm` (Taipei time), so each build is readable and
 * usually newer than the last one, which lets Tampermonkey pick it up. The year is not in the
 * version, so a build made just after New Year can sort below one from December. Only dev
 * builds compare against it, never production.
 * Everything else (match, grant, connect) stays the same as production.
 */
export const devMetadata = {
    ...metadata,
    name: `${metadata.name} (dev)`,
    namespace: `${metadata.namespace}/dev`,
    homepageURL: 'https://github.com/YiFanChen99/game-watchlist-keeper/tree/dev/packages/userscript-steamgifts',
    version: `${pkg.version}.${taipeiStamp()}`,
    downloadURL: `${distBaseUrl}/dev/steamgifts/Script.user.js`,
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
