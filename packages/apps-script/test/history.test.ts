import { describe, expect, it } from 'vitest';

import { MoveError, parseExpectation, planHistoryRow, releaseYear } from '../src/history';
import { indexHeader } from '../src/rows';

const formatYear = (date: Date) => String(date.getFullYear());

/** `STEAM` headers as in the sheet, B through U, with ToCopy* in between. */
const steamColumns = indexHeader([
    '', '名稱', '原價', '最低off', '上市', '評價度', '更新日', '更新距離', '', '最低$', '購買/期待度1~5', 'AnyDeal', '',
    'ToCopyTitle', 'ToCopyDesc', 'ToCopyType', '', '模式', '特', '備註', '已有序號',
]);
const nameFormula = '=HYPERLINK("https://store.steampowered.com/app/572430/","Party Hard 2")';

/** STEAM row 8 of the user's example, Party Hard 2. */
function partyHard2(changes: Record<number, string | number | Date> = {}): (string | number | Date)[] {
    const row: (string | number | Date)[] = [
        '', 'Party Hard 2', 328, 80, new Date(2018, 9, 26), 77, new Date(2026, 11, 22), 0, '', 66, 2, '', '',
        'ToCopyTitle', '77，簡，想辦法殺光派對仔，不要被抓。工作坊。中位9H，PR84 37H。2018', '模擬 潛行 多人', '',
        '模擬 潛行 多人', '簡', '想辦法殺光派對仔，不要被抓。工作坊。中位9H，PR84 37H。', '',
    ];
    for (const [index, value] of Object.entries(changes)) {
        row[Number(index)] = value;
    }
    return row;
}

describe('planHistoryRow', () => {
    it('makes the example row: 歷史 row 31 from STEAM row 8', () => {
        expect(planHistoryRow(steamColumns, partyHard2(), nameFormula, 3, formatYear)).toEqual([
            { header: '名稱', formula: nameFormula },
            { header: '類別', value: '模擬 潛行 多人' },
            { header: '期待', value: 3 },
            { header: 'Owned', value: 'O' },
            { header: '註記', value: '77，簡，想辦法殺光派對仔，不要被抓。工作坊。中位9H，PR84 37H。' },
            { header: '年份', value: 2018 },
        ]);
    });

    it('puts the other stores after O, and skips blank parts of 註記', () => {
        const writes = planHistoryRow(steamColumns, partyHard2({ 18: '', 20: 'o07, Ep' }), nameFormula, 3, formatYear);

        expect(writes).toContainEqual({ header: 'Owned', value: 'O, o07, Ep' });
        expect(writes).toContainEqual({ header: '註記', value: '77，想辦法殺光派對仔，不要被抓。工作坊。中位9H，PR84 37H。' });
    });

    it('refuses a STEAM worksheet without a column it reads', () => {
        const columns = indexHeader(['', '名稱', '上市', '評價度', '模式', '特', '備註']);

        expect(() => planHistoryRow(columns, partyHard2(), nameFormula, 3, formatYear))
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
