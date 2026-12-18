import { itadApiKeyKey, runSetupPage, tokenKey } from '@watchlist/tampermonkey-requests';

import { HeaderModifier, RegionModifier } from './annotate/domModifier';
import { fetchData, getOrFetchData, markUpdated, refetchGame } from './annotate/sheetFetcher';
import { applyHiddenState, hiddenAttribute, injectFilterStyle } from './filter/applyHiddenState';
import { showEffectiveLevels } from './filter/effectiveLevelLabel';
import { createFilterPanel, type FilterPanel } from './filter/filterPanel';
import { loadFilterCriteria, saveFilterCriteria } from './filter/storage';
import { showWantLevels } from './filter/wantLevelLabel';
import { listHeadingTitle, readGiveawayRows } from './page/giveawayRows';
import { hideOtherScriptsButtons } from './page/hideOtherScriptsButtons';
import { createBulkEntryButtons } from './quickEntry/bulkEntry';
import { improveQuickEntry } from './quickEntry/quickEntry';
import { scriptName } from './tampermonkey';

/**
 * User localstorage keys:
 *  ekkoGames: { games: Array, labelMap, time }
 *  ekkoGamesRegions: Record<string, { value, time }>
 * Tampermonkey storage keys:
 *  sheetApiToken: the token the Apps Script web app checks
 *  itadApiKey: the IsThereAnyDeal API key 最低off is taken with
 *  filterCriteria: the list filter's 隱藏已入, preset and levels (see filter/storage.ts)
 */
async function main(): Promise<void> {
    if (window.location.pathname.startsWith('/giveaways/search')) {
        // Before the sheet fetch, so the page does not change while it loads.
        hideOtherScriptsButtons();
        improveQuickEntry();
    }
    let sheetData = await getOrFetchData();
    console.log('Ekko SteamGifts Helper: updated');

    const pathname = window.location.pathname;
    let isGiveawaysPage: boolean;
    if (pathname.startsWith('/giveaways/search')) {
        isGiveawaysPage = true;
    } else if (pathname.startsWith('/giveaway/')) {
        isGiveawaysPage = false;
    } else {
        console.warn(`Ekko SteamGifts Helper: No modification applied. (Unknown page: ${pathname})`);
        return;
    }

    /** Starts with the saved conditions; the filter panel changes it and applies the filter again. */
    let filterCriteria = loadFilterCriteria();
    let filterPanel: FilterPanel | undefined;

    /** The filter's hide state is set again on each run, so a row entered since then is read as entered. */
    const applyFilter = () => {
        injectFilterStyle();
        const hasSearchQuery = new URLSearchParams(window.location.search).has('q');
        const rows = readGiveawayRows(document);
        showEffectiveLevels(rows);
        showWantLevels(rows, filterCriteria.wantLevel);
        const { shown, hidden } = applyHiddenState(rows, filterCriteria, hasSearchQuery);
        filterPanel?.showHiddenCount(hidden);
        console.log(`Ekko SteamGifts Helper: \`giveaways\` ${shown} shown, ${hidden} hidden by the filter`);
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
        const panel = createFilterPanel(filterCriteria, (criteria) => {
            filterCriteria = criteria;
            saveFilterCriteria(criteria);
            applyFilter();
        });
        filterPanel = panel;
        panel.mountAfter(listHeadingTitle(document));
        // 全加 and 全退 take the rows the filter shows, and filter again afterwards (entered rows may hide).
        panel.element.append(createBulkEntryButtons({
            shownRows: () => readGiveawayRows(document).filter(({ element }) => !element.hasAttribute(hiddenAttribute)),
            onDone: applyFilter,
        }));

        const count = headerModifier.modifyGiveaways();
        console.log(`Ekko SteamGifts Helper: \`giveaways\` ${count} headers modified`);
        applyFilter();
        const regionCount = await regionModifier.modifyGiveaways();
        console.log(`Ekko SteamGifts Helper: \`giveaways\` ${regionCount} region tags modified`);
        // The region counts are read only now, and they raise the effective levels.
        applyFilter();
    } else {
        const done = headerModifier.modifyGiveaway();
        console.log(`Ekko SteamGifts Helper: \`giveaway\` ${done ? 'headers modified' : 'No headers modification applied.'}`);
        const regionDone = await regionModifier.modifyGiveaway();
        console.log(`Ekko SteamGifts Helper: \`giveaway\` ${regionDone ? 'region tags modified' : 'No region tags modification applied.'}`);
    }
}

if (!runSetupPage(scriptName, [tokenKey, itadApiKeyKey])) {
    main().catch((error: unknown) => {
        console.error('Ekko SteamGifts Helper:', error);
    });
}
