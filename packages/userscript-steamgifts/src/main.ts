import { itadApiKeyKey, runSetupPage, tokenKey } from '@watchlist/tampermonkey-requests';

import { HeaderModifier, RegionModifier } from './domModifier';
import { applyHiddenState, injectFilterStyle } from './filter/applyHiddenState';
import { createFilterPanel, type FilterPanel } from './filterPanel';
import { readGiveawayRows } from './giveawayRows';
import { fetchData, getOrFetchData, markUpdated, refetchGame } from './sheetFetcher';
import { loadFilterCriteria, saveFilterCriteria, scriptName } from './tampermonkey';

/**
 * User localstorage keys:
 *  ekkoGames: { games: Array, labelMap, time }
 *  ekkoGamesRegions: Record<string, { value, time }>
 * Tampermonkey storage keys:
 *  sheetApiToken: the token the Apps Script web app checks
 *  itadApiKey: the IsThereAnyDeal API key 最低off is taken with
 */
async function main(): Promise<void> {
    let sheetData = await getOrFetchData();
    console.log('SteamGifts Annotator: updated');

    const pathname = window.location.pathname;
    let isGiveawaysPage: boolean;
    if (pathname.startsWith('/giveaways/search')) {
        isGiveawaysPage = true;
    } else if (pathname.startsWith('/giveaway/')) {
        isGiveawaysPage = false;
    } else {
        console.warn(`SteamGifts Annotator: No modification applied. (Unknown page: ${pathname})`);
        return;
    }

    /** The conditions the filter panel saved; the panel changes them through `applyFilter`. */
    let filterCriteria = loadFilterCriteria();
    let filterPanel: FilterPanel | undefined;

    /** The filter's hide state is set again on each run, so a row entered since then is read as entered. */
    const applyFilter = () => {
        injectFilterStyle();
        const hasSearchQuery = new URLSearchParams(window.location.search).has('q');
        const { shown, hidden } = applyHiddenState(readGiveawayRows(document), filterCriteria, hasSearchQuery);
        filterPanel?.showCounts(shown, hidden);
        console.log(`SteamGifts Annotator: \`giveaways\` ${shown} shown, ${hidden} hidden by the filter`);
    };

    const reannotate = () => {
        if (isGiveawaysPage) {
            headerModifier.modifyGiveaways();
            applyFilter();
        } else {
            headerModifier.modifyGiveaway();
        }
    };
    /** A refresh wrote 更新日: update the cached dump, then the annotations (the year mark may go). */
    const onRefreshed = (name: string, updatedOn: Date) => {
        if (markUpdated(sheetData, name, updatedOn)) {
            reannotate();
        }
    };
    /** Refetch the whole sheet once for all ⟲ refetching it clicked meanwhile. */
    let refetchingAll: Promise<void> | null = null;
    const refetchAll = () => {
        refetchingAll ??= fetchData()
            .then((data) => {
                sheetData = data;
            })
            .finally(() => {
                refetchingAll = null;
            });
        return refetchingAll;
    };
    /** A ⟲ was clicked: refetch its game's row (the whole sheet without an app id), then annotate every header again. */
    const onResync = async (appId: number | null) => {
        try {
            await (appId === null ? refetchAll() : refetchGame(sheetData, appId));
        } finally {
            // Also after `not-found`, which dropped the game from the cache.
            headerModifier.useSheetData(sheetData);
            reannotate();
        }
    };
    const headerModifier = new HeaderModifier(sheetData, onRefreshed, onResync);
    const regionModifier = new RegionModifier();
    if (isGiveawaysPage) {
        // Above the first row, inside the list's container.
        const panel = createFilterPanel(filterCriteria, (criteria) => {
            filterCriteria = criteria;
            saveFilterCriteria(criteria);
            applyFilter();
        });
        filterPanel = panel;
        const firstRow = document.querySelector<HTMLElement>('.giveaway__row-outer-wrap');
        firstRow?.parentElement?.insertBefore(panel.element, firstRow);

        const count = headerModifier.modifyGiveaways();
        console.log(`SteamGifts Annotator: \`giveaways\` ${count} headers modified`);
        applyFilter();
        const regionCount = await regionModifier.modifyGiveaways();
        console.log(`SteamGifts Annotator: \`giveaways\` ${regionCount} region tags modified`);
    } else {
        const done = headerModifier.modifyGiveaway();
        console.log(`SteamGifts Annotator: \`giveaway\` ${done ? 'headers modified' : 'No headers modification applied.'}`);
        const regionDone = await regionModifier.modifyGiveaway();
        console.log(`SteamGifts Annotator: \`giveaway\` ${regionDone ? 'region tags modified' : 'No region tags modification applied.'}`);
    }
}

if (!runSetupPage(scriptName, [tokenKey, itadApiKeyKey])) {
    main().catch((error: unknown) => {
        console.error('SteamGifts Annotator:', error);
    });
}
