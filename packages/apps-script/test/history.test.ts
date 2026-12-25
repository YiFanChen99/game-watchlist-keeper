import { describe, expect, it } from 'vitest';

import { copyAction, describeMove, findInHistory, moveAction, MoveError, parseExpectation, planHistoryRow, releaseYear } from '../src/history';
import { indexHeader } from '../src/rows';

const formatYear = (date: Date) => String(date.getFullYear());

/** `STEAM` headers as in the sheet, A through R. */
const steamColumns = indexHeader([
    '', '名稱', '原價', '最低off', '上市', '評價度', '更新日', '更新距離', '', '最低$', '購買/期待度1~5', 'AnyDeal', 'ADLink', '',
    '模式', '特', '備註', '已有序號',
]);
const nameFormula = '=HYPERLINK("https://store.steampowered.com/app/572430/","Party Hard 2")';

/** STEAM row 8 of the user's example, Party Hard 2. */
function partyHard2(changes: Record<number, string | number | Date> = {}): (string | number | Date)[] {
    const row: (string | number | Date)[] = [
        '', 'Party Hard 2', 328, 80, new Date(2018, 9, 26), 77, new Date(2026, 11, 22), 0, '', 66, 2, '', 'page', '',
        '模擬 潛行 多人', '簡', '想辦法殺光派對仔，不要被抓。工作坊。中位9H，PR84 37H。', '',
    ];
    for (const [index, value] of Object.entries(changes)) {
        row[Number(index)] = value;
    }
    return row;
}

describe('planHistoryRow', () => {
    it('makes the example row: 歷史 row 31 from STEAM row 8', () => {
        expect(planHistoryRow(moveAction, steamColumns, partyHard2(), nameFormula, 3, formatYear)).toEqual([
            { header: '名稱', formula: nameFormula },
            { header: '類別', value: '模擬 潛行 多人' },
            { header: '期待', value: 3 },
            { header: 'Owned', value: 'O' },
            { header: '註記', value: '77，簡，想辦法殺光派對仔，不要被抓。工作坊。中位9H，PR84 37H。' },
            { header: '年份', value: 2018 },
        ]);
    });

    it('puts the other stores after O, and skips blank parts of 註記', () => {
        const writes = planHistoryRow(moveAction, steamColumns, partyHard2({ 15: '', 17: 'o07, Ep' }), nameFormula, 3, formatYear);

        expect(writes).toContainEqual({ header: 'Owned', value: 'O, o07, Ep' });
        expect(writes).toContainEqual({ header: '註記', value: '77，想辦法殺光派對仔，不要被抓。工作坊。中位9H，PR84 37H。' });
    });

    it.each([['', ''], ['o07, Ep', 'o07, Ep']])('copies without O (other stores: "%s") and with - as 註記, the rest as the move', (stores, owned) => {
        const cells = partyHard2({ 17: stores });
        const expected = planHistoryRow(moveAction, steamColumns, cells, nameFormula, 3, formatYear).map(write => (
            write.header === 'Owned' ? { header: 'Owned', value: owned }
                : write.header === '註記' ? { header: '註記', value: '-' } : write));

        expect(planHistoryRow(copyAction, steamColumns, cells, nameFormula, 3, formatYear)).toEqual(expected);
    });

    it('refuses a STEAM worksheet without a column it reads', () => {
        const columns = indexHeader(['', '名稱', '上市', '評價度', '模式', '特', '備註']);

        expect(() => planHistoryRow(moveAction, columns, partyHard2(), nameFormula, 3, formatYear))
            .toThrow(new MoveError('「STEAM」工作表沒有「已有序號」欄。'));
    });
});

describe('releaseYear', () => {
    it('reads a date cell, else a 4-digit year in the text', () => {
        expect(releaseYear(new Date(2025, 5, 1), formatYear)).toBe(2025);
        expect(releaseYear('2025/06', formatYear)).toBe(2025);
        expect(releaseYear(2018, formatYear)).toBe(2018);
    });

    it('is blank without a year', () => {
        expect(releaseYear('Coming soon', formatYear)).toBe('');
        expect(releaseYear('', formatYear)).toBe('');
        expect(releaseYear(undefined, formatYear)).toBe('');
    });
});

describe('parseExpectation', () => {
    it('keeps a number a number and other text as typed', () => {
        expect(parseExpectation(' 3.5 ', 2)).toBe(3.5);
        expect(parseExpectation('4-退', 2)).toBe('4-退');
    });

    it('leaves 期待度 and the want level to fill in later when blank', () => {
        expect(parseExpectation('  ', 2)).toBe('期待度2');
        expect(parseExpectation('', '')).toBe('期待度');
    });
});

describe('findInHistory', () => {
    const entries = [
        { row: 20, name: '浮島防線 / Islets Defense', appId: 1 },
        { row: 59, name: 'Monster Train 2 / 怪物火車2', appId: 2 },
        { row: 64, name: 'Monster Train / 怪物火車', appId: null },
        { row: 346, name: 'Lost', appId: 4 },
        { row: 700, name: 'monster  train 2', appId: null },
        { row: 710, name: 'Horizon Chase Turbo', appId: 5 },
    ];

    it('targets the row linking the same app id before same names', () => {
        const { target, others } = findInHistory('Monster Train 2 / 怪物火車2', 3, [...entries, { row: 800, name: 'MT2', appId: 3 }]);

        expect(target).toMatchObject({ row: 800, kind: 'appId' });
        expect(others.map(match => [match.row, match.kind])).toEqual([[59, 'name'], [700, 'name'], [64, 'similar']]);
    });

    it('targets the topmost row with a same name part, ignoring case, full-width letters and spaces', () => {
        expect(findInHistory('ＭＯＮＳＴＥＲ Train 2', 9, entries).target).toMatchObject({ row: 59, kind: 'name' });
    });

    it('only lists names holding the other as whole words, and never targets them', () => {
        const { target, others } = findInHistory('Prince of Persia The Lost Crown / 波斯王子', 9, entries);

        expect(target).toBeNull();
        expect(others).toEqual([{ row: 346, name: 'Lost', appId: 4, kind: 'similar' }]);
    });

    it('does not match inside a longer word', () => {
        expect(findInHistory('浮城 / URBO', 9, entries).others).toEqual([]);
    });

    it('finds nothing in an empty 歷史', () => {
        expect(findInHistory('Lost', 4, [])).toEqual({ target: null, others: [] });
    });
});

describe('describeMove', () => {
    const match = (row: number, name: string, kind: 'appId' | 'name' | 'similar') => ({ row, name, appId: null, kind });

    it('shows only the want level without matches', () => {
        expect(describeMove('2', { target: null, others: [] })).toBe('購買/期待度：2');
    });

    it('says which row the move goes above, and the other matches', () => {
        expect(describeMove('2', { target: match(59, 'Monster Train 2', 'appId'), others: [match(64, 'Monster Train', 'similar')] }))
            .toBe('購買/期待度：2\n歷史已有：第 59 列「Monster Train 2」（同一個 AppID），插在它上面\n另外也有：第 64 列「Monster Train」（名稱相似）');
    });

    it('keeps row 31 for similar names, listing three and counting the rest', () => {
        const others = [1, 2, 3, 4].map(row => match(row, `Valley ${row}`, 'similar'));

        expect(describeMove('?', { target: null, others })).toBe(
            '購買/期待度：?\n插在第 31 列；也有：第 1 列「Valley 1」（名稱相似）、第 2 列「Valley 2」（名稱相似）、第 3 列「Valley 3」（名稱相似）等 4 筆',
        );
    });
});
