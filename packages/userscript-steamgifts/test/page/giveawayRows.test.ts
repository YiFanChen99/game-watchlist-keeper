import { afterEach, describe, expect, it, vi } from 'vitest';

import { HeaderModifier, type OnResync } from '../../src/annotate/domModifier';
import { applyHiddenState, hiddenAttribute } from '../../src/filter/applyHiddenState';
import { defaultFilterCriteria, type FilterCriteria } from '../../src/filter/criteria';
import { readGiveawayRows } from '../../src/page/giveawayRows';
import type { OnRefreshed } from '../../src/annotate/refreshButton';
import type { SheetData, SheetGame } from '../../src/annotate/types';
import { giveawayPage, listPage } from '../pages';

vi.mock('../../src/tampermonkey', () => ({
    withSheetApi: vi.fn(),
    fetchText: vi.fn(),
}));

vi.mock('../../src/annotate/refresh', () => ({ refreshRow: vi.fn() }));

const tacomaUrl = 'https://store.steampowered.com/app/343860/Tacoma/';
const today = new Date().toDateString();

const sheetData = (games: SheetGame[]): SheetData => ({ games, labelMap: {}, time: Date.now() });

/** Renders `html` and annotates its headers from `games`, as the page does before the filter runs. */
function annotate(html: string, games: SheetGame[]): void {
    document.body.innerHTML = html;
    new HeaderModifier(sheetData(games), vi.fn<OnRefreshed>(), vi.fn<OnResync>()).modifyGiveaways();
}

const criteria = (changes: Partial<FilterCriteria>): FilterCriteria => ({ ...defaultFilterCriteria, ...changes });

/** The rows' names, in page order, that the criteria hide. */
function hiddenNames(settings: FilterCriteria, hasSearchQuery = false): string[] {
    const rows = readGiveawayRows(document);
    applyHiddenState(rows, settings, hasSearchQuery);
    return rows
        .filter(({ element }) => element.hasAttribute(hiddenAttribute))
        .map(({ element }) => element.querySelector('.giveaway__heading__name')?.textContent ?? '');
}

afterEach(() => {
    document.body.innerHTML = '';
});

describe('readGiveawayRows', () => {
    it('reads the entered, level restriction, region restriction and want level of each row', () => {
        annotate(
            listPage([
                { name: 'Tacoma', steamUrl: tacomaUrl },
                { name: 'Gone Home', entered: true, level: 'Level 2+' },
                { name: 'Bundle', regionUrl: '/giveaway/aBcDe/slug/region-restrictions' },
            ]),
            [{ B: 'Tacoma', K: 3, G: today }, { B: 'Gone Home', K: '2-已有', G: today }],
        );

        expect(readGiveawayRows(document).map(({ row }) => row)).toEqual([
            { entered: false, accountLevel: 0, regionRestricted: false, regionCount: null, wantLevel: 3 },
            { entered: true, accountLevel: 2, regionRestricted: false, regionCount: null, wantLevel: 2 },
            { entered: false, accountLevel: 0, regionRestricted: true, regionCount: null, wantLevel: null },
        ]);
    });

    it('drops a want level that a later annotation no longer has', () => {
        const html = listPage([{ name: 'Tacoma', steamUrl: tacomaUrl }]);
        annotate(html, [{ B: 'Tacoma', K: 3, G: today, appId: 343860 }]);
        expect(readGiveawayRows(document)[0]?.row.wantLevel).toBe(3);

        new HeaderModifier(sheetData([]), vi.fn<OnRefreshed>(), vi.fn<OnResync>()).modifyGiveaways();
        expect(readGiveawayRows(document)[0]?.row.wantLevel).toBeNull();
    });

    it('finds no list rows on a giveaway page', () => {
        annotate(giveawayPage({ name: 'Tacoma', steamUrl: tacomaUrl }), []);
        expect(readGiveawayRows(document)).toEqual([]);
    });
});

describe('the filter on the list page', () => {
    it('hides the entered rows', () => {
        annotate(listPage([{ name: 'Tacoma' }, { name: 'Gone Home', entered: true }]), []);
        expect(hiddenNames(criteria({ hideEntered: true }))).toEqual(['Gone Home']);
    });

    it('reads entered state again on each run, so a row entered since the last run is hidden', () => {
        annotate(listPage([{ name: 'Tacoma' }, { name: 'Gone Home' }]), []);
        expect(hiddenNames(criteria({ hideEntered: true }))).toEqual([]);

        // SteamGifts fades the row once the user enters it, without a reload.
        document.querySelector('.giveaway__row-inner-wrap')?.classList.add('is-faded');
        expect(hiddenNames(criteria({ hideEntered: true }))).toEqual(['Tacoma']);
    });

    it('keeps entered rows on a search page', () => {
        annotate(listPage([{ name: 'Tacoma', entered: true }]), []);
        expect(hiddenNames(criteria({ hideEntered: true }), true)).toEqual([]);
    });

    it('hides the giveaways that require an account level', () => {
        annotate(listPage([{ name: 'Open' }, { name: 'Leveled', level: 'Level 1+' }]), []);
        expect(hiddenNames(criteria({ hideLevelRestricted: true }))).toEqual(['Leveled']);
    });

    it('hides the region-restricted giveaways', () => {
        annotate(listPage([{ name: 'Open' }, { name: 'Region', regionUrl: '/giveaway/aBcDe/slug/region-restrictions' }]), []);
        expect(hiddenNames(criteria({ hideRegionRestricted: true }))).toEqual(['Region']);
    });

    it('filters by the want level the annotation put on the row', () => {
        annotate(
            listPage([{ name: 'Tacoma', steamUrl: tacomaUrl }, { name: 'Gone Home' }]),
            [{ B: 'Tacoma', K: 3, G: today }],
        );
        // Gone Home is not matched to the sheet: 中 keeps it, 高 hides it.
        expect(hiddenNames(criteria({ preset: 'middle', wantLevel: 4 }))).toEqual(['Tacoma']);
        expect(hiddenNames(criteria({ preset: 'high', wantLevel: 4 }))).toEqual(['Tacoma', 'Gone Home']);
    });

    it('filters by the account level the row requires', () => {
        annotate(listPage([{ name: 'Open' }, { name: 'Level 1', level: 'Level 1+' }, { name: 'Level 3', level: 'Level 3+' }]), []);
        expect(hiddenNames(criteria({ preset: 'middle', accountLevel: 2 }))).toEqual(['Open', 'Level 1']);
        expect(hiddenNames(criteria({ preset: 'withdraw', accountLevel: 2 }))).toEqual(['Level 3']);
    });
});
