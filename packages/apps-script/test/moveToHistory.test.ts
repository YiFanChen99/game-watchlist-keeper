import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { copyToHistory, moveToHistory, onOpen } from '../src/main';

/** One cell of a fake worksheet: a formula's text, else a plain value. */
interface FakeCell {
    value: string | number | Date;
    formula?: string;
}

/** The parts of a worksheet `moveToHistory` uses, over rows of cells (1-based in the API, 0-based here). */
class FakeSheet {
    constructor(readonly name: string, public rows: FakeCell[][]) {}

    getName() { return this.name; }
    getLastRow() { return this.rows.length; }
    getLastColumn() { return Math.max(...this.rows.map(row => row.length)); }

    insertRowBefore(row: number) {
        this.rows.splice(row - 1, 0, []);
    }

    deleteRow(row: number) {
        this.rows.splice(row - 1, 1);
    }

    /** The cell, after filling the row up to it with blanks so the row has no holes. */
    private cell(row: number, column: number): FakeCell {
        const cells = this.rows[row - 1] ??= [];
        for (let index = 0; index < column; index++) {
            cells[index] ??= { value: '' };
        }
        return cells[column - 1]!;
    }

    private put(row: number, column: number, cell: FakeCell): void {
        this.cell(row, column);
        this.rows[row - 1]![column - 1] = cell;
    }

    /** By numbers, or by A1 notation only to select it, which also switches to this worksheet. */
    getRange(row: number | string, column = 1, numRows = 1, numColumns = 1) {
        if (typeof row === 'string') {
            return {
                activate: () => {
                    activeRange = `${this.name}!${row}`;
                },
            };
        }
        const block = () => Array.from({ length: numRows }, (_, r) =>
            Array.from({ length: numColumns }, (_, c) => this.cell(row + r, column + c)));
        return {
            getValues: () => block().map(cells => cells.map(cell => cell.value)),
            getDisplayValues: () => block().map(cells => cells.map(cell => String(cell.value))),
            getFormulas: () => block().map(cells => cells.map(cell => cell.formula ?? '')),
            getFormula: () => this.cell(row, column).formula ?? '',
            getDisplayValue: () => String(this.cell(row, column).value),
            setValue: (value: string | number) => this.put(row, column, { value }),
            setFormula: (formula: string) => this.put(row, column, { value: '(computed)', formula }),
        };
    }
}

const plain = (...values: (string | number | Date)[]): FakeCell[] => values.map(value => ({ value }));

function steamGame(appId: number, name: string, wantLevel: number, ownedStores = ''): FakeCell[] {
    return [
        { value: '' },
        { value: name, formula: `=HYPERLINK("https://store.steampowered.com/app/${appId}/","${name}")` },
        ...plain(new Date(2018, 9, 26), 77, wantLevel, '模擬 潛行 多人', '簡', `${name}的備註。`, ownedStores),
    ];
}

const steamHeader = plain('', '名稱', '上市', '評價度', '購買/期待度1~5', '模式', '特', '備註', '已有序號');
const historyHeader = plain('', '日期', '系列', '名稱', '進度', '類別', '劇情性', '評價', '期待', 'Owned', '註記', '年份', '掛卡');

let steam: FakeSheet;
let history: FakeSheet;
let activeSheet: FakeSheet;
/** What `Range.activate` selected last, with its worksheet, e.g. `歷史!31:31`. */
let activeRange: string | null;
/** The selected ranges, as `[row, numRows]`. */
let selection: [number, number][];
let promptAnswer: { button: string; text: string; during?: () => void };
const alert = vi.fn();
const toast = vi.fn();
const prompt = vi.fn();
const removedCacheKeys: string[] = [];

beforeEach(() => {
    steam = new FakeSheet('STEAM', [
        steamHeader,
        ...Array.from({ length: 6 }, () => plain('')),
        steamGame(572430, 'Party Hard 2', 2),
        steamGame(1661630, 'KarmaZoo', 4, 'Ep'),
    ]);
    history = new FakeSheet('歷史', [
        historyHeader,
        ...Array.from({ length: 29 }, (_, index) => plain('', '', '', `舊遊戲 ${index + 2}`)),
        plain('', '', '', '第 31 列原本的遊戲'),
    ]);
    activeSheet = steam;
    activeRange = null;
    selection = [[8, 1]];
    promptAnswer = { button: 'ok', text: '3' };
    alert.mockReset();
    toast.mockReset();
    prompt.mockReset().mockImplementation(() => {
        promptAnswer.during?.();
        return { getSelectedButton: () => promptAnswer.button, getResponseText: () => promptAnswer.text };
    });
    removedCacheKeys.length = 0;

    const ui = { prompt, alert, ButtonSet: { OK_CANCEL: 'ok-cancel' }, Button: { OK: 'ok' } };
    vi.stubGlobal('SpreadsheetApp', {
        getUi: () => ui,
        flush: vi.fn(),
        getActiveSpreadsheet: () => ({
            getActiveSheet: () => activeSheet,
            getActiveRangeList: () => ({
                getRanges: () => selection.map(([row, numRows]) => ({ getRow: () => row, getNumRows: () => numRows })),
            }),
            getSheetByName: (name: string) => [steam, history].find(sheet => sheet.getName() === name) ?? null,
            getSpreadsheetTimeZone: () => 'Asia/Taipei',
            toast,
        }),
    });
    vi.stubGlobal('LockService', { getScriptLock: () => ({ waitLock: vi.fn(), releaseLock: vi.fn() }) });
    vi.stubGlobal('CacheService', { getScriptCache: () => ({ remove: (key: string) => removedCacheKeys.push(key) }) });
    vi.stubGlobal('Utilities', { formatDate: (date: Date) => String(date.getFullYear()) });
});

afterEach(() => {
    vi.unstubAllGlobals();
});

const historyRow = (row: number) => history.rows[row - 1]!.map(cell => cell.formula ?? cell.value);
const steamNames = () => steam.rows.map(row => row[1]?.value ?? '');

describe('onOpen', () => {
    it('adds the Ekko menu with the move and the copy', () => {
        const menu = { addItem: vi.fn(() => menu), addToUi: vi.fn() };
        vi.stubGlobal('SpreadsheetApp', { getUi: () => ({ createMenu: vi.fn(() => menu) }) });

        onOpen();

        expect(menu.addItem).toHaveBeenCalledWith('搬到「歷史」', 'moveToHistory');
        expect(menu.addItem).toHaveBeenCalledWith('複製到「歷史」', 'copyToHistory');
        expect(menu.addToUi).toHaveBeenCalled();
    });
});

describe('moveToHistory', () => {
    it('inserts the game as 歷史 row 31 and deletes its STEAM row', () => {
        moveToHistory();

        expect(prompt.mock.calls[0]?.[1]).toBe('購買/期待度：2');
        expect(historyRow(31)).toEqual([
            '', '', '', '=HYPERLINK("https://store.steampowered.com/app/572430/","Party Hard 2")', '', '模擬 潛行 多人',
            '', '', 3, 'O', '77，簡，Party Hard 2的備註。', 2018,
        ]);
        expect(historyRow(32)[3]).toBe('第 31 列原本的遊戲');
        expect(steamNames()).not.toContain('Party Hard 2');
        expect(steamNames()[7]).toBe('KarmaZoo');
        expect(removedCacheKeys).toEqual(['dump:v2:n', 'appIds:v1:n']);
        expect(toast).toHaveBeenCalledWith('已把「Party Hard 2」搬到「歷史」第 31 列。', 'Ekko', 10);
        expect(activeRange).toBe('歷史!31:31');
        expect(alert).not.toHaveBeenCalled();
    });

    it('leaves 期待度 and the want level when 期待 is left blank, and joins the other stores to O', () => {
        selection = [[9, 1]];
        promptAnswer = { button: 'ok', text: '' };

        moveToHistory();

        expect(historyRow(31).slice(8, 10)).toEqual(['期待度4', 'O, Ep']);
    });

    it('inserts above the topmost earlier record of the game, and says so in the prompt', () => {
        history.rows[11] = [...plain('', '', ''), { value: 'PH2', formula: '=HYPERLINK("https://store.steampowered.com/app/572430/","PH2")' }];
        history.rows[4] = plain('', '', '', 'Party Hard 2 / 派對殺手2');
        history.rows[2] = plain('', '', '', 'Party Hard');

        moveToHistory();

        expect(prompt.mock.calls[0]?.[1]).toBe(
            '購買/期待度：2\n歷史已有：第 12 列「PH2」（同一個 AppID），插在它上面\n另外也有：第 5 列「Party Hard 2 / 派對殺手2」（名稱相同）、第 3 列「Party Hard」（名稱相似）',
        );
        expect(historyRow(12)[3]).toBe('=HYPERLINK("https://store.steampowered.com/app/572430/","Party Hard 2")');
        expect(historyRow(13)[3]).toBe('=HYPERLINK("https://store.steampowered.com/app/572430/","PH2")');
        expect(history.getLastRow()).toBe(32);
        expect(activeRange).toBe('歷史!12:12');
        expect(toast).toHaveBeenCalledWith('已把「Party Hard 2」搬到「歷史」第 12 列。', 'Ekko', 10);
    });

    it('keeps row 31 for a similar name only', () => {
        history.rows[2] = plain('', '', '', 'Party Hard');

        moveToHistory();

        expect(prompt.mock.calls[0]?.[1]).toBe('購買/期待度：2\n插在第 31 列；也有：第 3 列「Party Hard」（名稱相似）');
        expect(historyRow(31)[3]).toBe('=HYPERLINK("https://store.steampowered.com/app/572430/","Party Hard 2")');
    });

    it('refuses when the insert row changed while the prompt was open', () => {
        promptAnswer.during = () => {
            history.rows[9] = plain('', '', '', 'Party Hard 2');
        };

        moveToHistory();

        expect(alert).toHaveBeenCalledWith(expect.stringContaining('「歷史」在填期待時變了'));
        expect(history.getLastRow()).toBe(31);
        expect(steamNames()[7]).toBe('Party Hard 2');
    });

    it('changes nothing when the prompt is cancelled', () => {
        promptAnswer = { button: 'cancel', text: '3' };

        moveToHistory();

        expect(history.getLastRow()).toBe(31);
        expect(steamNames()[7]).toBe('Party Hard 2');
        expect(activeRange).toBeNull();
        expect(toast).not.toHaveBeenCalled();
        expect(alert).not.toHaveBeenCalled();
    });

    it('refuses when the row moved while the prompt was open', () => {
        promptAnswer.during = () => steam.insertRowBefore(8);

        moveToHistory();

        expect(alert).toHaveBeenCalledWith(expect.stringContaining('第 8 列已經不是「Party Hard 2」'));
        expect(history.getLastRow()).toBe(31);
        expect(steamNames()[8]).toBe('Party Hard 2');
    });

    it.each([
        ['another worksheet', () => { activeSheet = history; }, '請在「STEAM」工作表選取要搬的遊戲。'],
        ['several rows', () => { selection = [[8, 2]]; }, '一次只能搬一列，請只選取那款遊戲那一列的格子。'],
        ['several ranges', () => { selection = [[8, 1], [9, 1]]; }, '一次只能搬一列，請只選取那款遊戲那一列的格子。'],
        ['the header', () => { selection = [[1, 1]]; }, '第 1 列不是遊戲。'],
        ['a row without a store link', () => { selection = [[3, 1]]; }, '第 3 列的名稱沒有連到 Steam 商店頁。'],
    ])('refuses %s before asking', (_, select, message) => {
        select();

        moveToHistory();

        expect(alert).toHaveBeenCalledWith(message);
        expect(prompt).not.toHaveBeenCalled();
    });

    it('inserts no row when 歷史 lacks a column it writes', () => {
        history.rows[0] = plain('', '日期', '系列', '名稱', '類別', '期待', 'Owned', '註記');

        moveToHistory();

        expect(alert).toHaveBeenCalledWith('「歷史」工作表沒有「年份」欄。');
        expect(history.getLastRow()).toBe(31);
        expect(steamNames()[7]).toBe('Party Hard 2');
    });
});

describe('copyToHistory', () => {
    it('inserts the game as 歷史 row 31, without O and with - as 註記, and keeps STEAM as it is', () => {
        const steamBefore = structuredClone(steam.rows);
        copyToHistory();

        expect(prompt.mock.calls[0]?.[0]).toBe('把「Party Hard 2」複製到「歷史」');
        expect(historyRow(31)).toEqual([
            '', '', '', '=HYPERLINK("https://store.steampowered.com/app/572430/","Party Hard 2")', '', '模擬 潛行 多人',
            '', '', 3, '', '-', 2018,
        ]);
        expect(history.getLastRow()).toBe(32);
        expect(steam.rows).toEqual(steamBefore);
        expect(removedCacheKeys).toEqual([]);
        expect(toast).toHaveBeenCalledWith('已把「Party Hard 2」複製到「歷史」第 31 列。', 'Ekko', 10);
        expect(activeRange).toBe('歷史!31:31');
        expect(alert).not.toHaveBeenCalled();
    });

    it('says 複製 when it refuses', () => {
        selection = [[8, 2]];

        copyToHistory();

        expect(alert).toHaveBeenCalledWith('一次只能複製一列，請只選取那款遊戲那一列的格子。');
        expect(history.getLastRow()).toBe(31);
    });
});
