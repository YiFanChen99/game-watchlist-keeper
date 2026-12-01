import {
    Column,
    formatChange,
    formatLowestOffNotes,
    refreshGame,
    refreshReadColumns,
    type SheetRowStore,
} from '@watchlist/game-record-writer';
import { SheetApiError, type NumberedRowResponse, type SheetApi } from '@watchlist/sheet-api';
import { itadApiKeyKey, runSetupPage, tokenKey } from '@watchlist/tampermonkey-requests';

import { Panel } from './panel';
import { parseSelectedRow, parseSheetLocation, showsRefreshButton, type SheetLocation } from './selection';
import { fetchText, itadApiKey, scriptName, withSheetApi } from './tampermonkey';
import { parseHtml } from './trustedHtml';

/**
 * Tampermonkey storage keys:
 *  sheetApiToken: the token the Apps Script web app checks
 *  itadApiKey: the IsThereAnyDeal API key 最低off is taken with
 *  watchlistSpreadsheetId: the spreadsheet the web app writes, learnt on the first refresh;
 *    from then on the button shows only there
 */
const spreadsheetIdKey = 'watchlistSpreadsheetId';

/**
 * How often to look for a switch of worksheet: Sheets switches without reloading the page or
 * firing `hashchange` (checked 2026-10-18), so only polling the URL notices.
 */
const locationCheckIntervalMs = 1000;

/** A refusal worded for the user; nothing was written. */
class RefusalError extends Error {}

/** @returns The row the name box at the sheet's top left points at. */
function readSelectedRow(): number {
    const nameBox = document.querySelector<HTMLInputElement>('#t-name-box');
    if (!nameBox) {
        throw new Error('找不到左上角的名稱方塊，Sheet 的版面可能改了。');
    }
    const row = parseSelectedRow(nameBox.value);
    if (row === null) {
        throw new RefusalError(`請只選取一列（左上角的名稱方塊是「${nameBox.value}」）。`);
    }
    return row;
}

/**
 * The selected row as `refreshGame` reads and writes it, without the web app looking the app id up:
 * the read is the one `target` already made, and the write goes to the row by number.
 */
function selectedRowStore(api: SheetApi, target: NumberedRowResponse): SheetRowStore {
    return {
        read: async (_appId, columns) => columns.every(column => column in target.values)
            ? target.values
            : (await api.readRowByNumber(target.row, columns)).values,
        write: async (appId, values) => {
            await api.updateRowByNumber(target.row, appId, values);
        },
        append: () => Promise.reject(new Error('Sheet 上只刷新已有的列')),
        readTagRules: () => api.readTagRules(),
    };
}

/** Refresh the selected row from Steam, with 最低off from ITAD (Sheets has no SteamDB block). */
async function refreshSelectedRow(page: SheetLocation): Promise<string> {
    const row = readSelectedRow();
    const key = itadApiKey.get();
    return withSheetApi(async (api) => {
        let target;
        try {
            // The columns the refresh reads come along, so it need not read the row again.
            target = await api.readRowByNumber(row, [Column.name, ...refreshReadColumns]);
        } catch (error) {
            throw describeReadError(error, row);
        }
        // The web app always reads its own worksheet: make sure that is the one on screen.
        const written = parseSheetLocation(target.url);
        if (written?.spreadsheetId !== page.spreadsheetId || written.gid !== parseSheetLocation(location.href)?.gid) {
            throw new RefusalError('這裡不是遊戲清單的工作表，沒有更新。');
        }
        GM_setValue(spreadsheetIdKey, page.spreadsheetId);
        let result;
        try {
            result = await refreshGame(target.appId, { fetchText, store: selectedRowStore(api, target), parseHtml, itadApiKey: key });
        } catch (error) {
            if (error instanceof SheetApiError && error.code === 'not-found') {
                throw new RefusalError(`第 ${row} 列已經不是這款遊戲（可能插入或刪除了列），沒有更新。`);
            }
            throw error;
        }
        const name = String(target.values[Column.name] ?? '');
        const notes = formatLowestOffNotes(result, {
            action: 'refresh',
            hasItadApiKey: key !== undefined,
            isItadApiKeyRefused: itadApiKey.forgetIfRefused(result.itadError),
            hasSteamDb: false,
        });
        return [`已更新第 ${row} 列 ${name}。`, ...result.changes.map(formatChange), ...result.tagRuleProblems, ...notes].join('\n');
    });
}

function describeReadError(error: unknown, row: number): unknown {
    if (!(error instanceof SheetApiError)) {
        return error;
    }
    switch (error.code) {
        case 'not-found':
            return new RefusalError(`第 ${row} 列的名稱沒有連到 Steam 商店頁，找不到 AppID。`);
        case 'invalid':
            // Web app versions before the row-number lookup refuse it as a bad app id: keep their message.
            return error.message.includes('bad row') ? new RefusalError(`第 ${row} 列不是遊戲。`) : error;
        default:
            return error;
    }
}

async function refresh(panel: Panel, page: SheetLocation): Promise<void> {
    panel.setBusy(true);
    panel.showMessage('', false);
    try {
        panel.showMessage(await refreshSelectedRow(page), false);
    } catch (error) {
        if (!(error instanceof RefusalError)) {
            console.error('Sheet Row Updater:', error);
        }
        panel.showMessage(error instanceof Error ? error.message : String(error), true);
    } finally {
        panel.setBusy(false);
    }
}

function main(): void {
    const page = parseSheetLocation(location.href);
    const known = GM_getValue<string>(spreadsheetIdKey, '');
    if (!page || (known && known !== page.spreadsheetId)) {
        return;
    }
    const panel: Panel = new Panel(() => {
        void refresh(panel, page);
    });
    let checkedUrl = '';
    const showOnWatchlistSheet = () => {
        if (location.href === checkedUrl) {
            return;
        }
        checkedUrl = location.href;
        panel.setVisible(showsRefreshButton(parseSheetLocation(checkedUrl), GM_getValue<string>(spreadsheetIdKey, '')));
    };
    showOnWatchlistSheet();
    setInterval(showOnWatchlistSheet, locationCheckIntervalMs);
}

if (!runSetupPage(scriptName, [tokenKey, itadApiKeyKey])) {
    main();
}
