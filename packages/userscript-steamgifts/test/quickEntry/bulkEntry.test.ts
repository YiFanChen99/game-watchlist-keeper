import { afterEach, describe, expect, it, type Mock, vi } from 'vitest';

import { readGiveawayRows } from '../../src/page/giveawayRows';
import {
    type BulkPlan, confirmMessage, createBulkEntryButtons, type EntryRow, maxPoints, maxUnconfirmed, planBulkEntry, readEntryRows,
    readPoints,
} from '../../src/quickEntry/bulkEntry';
import { featuredBox, type Giveaway, listPage, navPoints, shownMessages } from '../pages';

/** Rows standing in for list rows, with only what the plan reads; each named by its cost, e.g. `G30`. */
const rowsOf = (...rows: [entered: boolean, cost: number][]): EntryRow[] =>
    rows.map(([entered, cost]) => {
        const element = document.createElement('div');
        element.innerHTML = `<a class="giveaway__heading__name">G${cost}</a>`;
        return { element, entered, cost };
    });

const costs = (plan: BulkPlan) => plan.picked.map(row => row.cost);

let stopFake: (() => void) | undefined;

afterEach(() => {
    stopFake?.();
    stopFake = undefined;
    document.body.innerHTML = '';
});

/**
 * Stands in for SteamGifts' handler of ⊕ and ⊖ (see bulkEntry.ts): it shows the loading element,
 * then answers on the next tick, keeping the points as the server would.
 */
function fakeSteamGifts(answer?: (action: string) => string | null): void {
    const onClick = (event: MouseEvent) => {
        const button = (event.target as Element).closest('.giveaway__quick-entry-btn--insert, .giveaway__quick-entry-btn--delete');
        const form = button?.closest('form');
        const inner = button?.closest('.giveaway__row-outer-wrap')?.querySelector('.giveaway__row-inner-wrap');
        const points = document.querySelector('.nav__points');
        if (!button || !form || !inner || !points) {
            return;
        }
        const action = button.getAttribute('data-do') ?? '';
        const cost = Number(/\((\d+)P\)/.exec(inner.textContent)?.[1]);
        const loading = document.createElement('div');
        loading.className = 'giveaway__quick-entry-loading';
        form.append(loading);
        setTimeout(() => {
            loading.remove();
            const now = Number(points.textContent);
            const error = answer?.(action) ?? (action === 'entry_insert' && cost > now ? 'Not Enough Points' : null);
            if (error === null) {
                inner.classList.toggle('is-faded', action === 'entry_insert');
                points.textContent = String(action === 'entry_insert' ? now - cost : Math.min(maxPoints, now + cost));
            } else {
                const message = document.createElement('div');
                message.className = 'giveaway__quick-entry-error';
                message.textContent = error;
                inner.querySelector('.giveaway__quick-entry-wrap')?.prepend(message);
            }
        }, 0);
    };
    document.addEventListener('click', onClick);
    stopFake = () => {
        document.removeEventListener('click', onClick);
    };
}

/** Renders a list page with the points, and the buttons over all its rows. */
function mount(points: number, giveaways: Giveaway[], { confirm = vi.fn(() => true), unconfirmed = maxUnconfirmed }: { confirm?: Mock<() => boolean>; unconfirmed?: number } = {}) {
    document.body.innerHTML = navPoints(points) + listPage(giveaways);
    const onDone = vi.fn();
    const element = createBulkEntryButtons({ shownRows: () => readGiveawayRows(document), onDone, confirm, unconfirmed, gapMs: 0, timeoutMs: 1000 });
    document.body.append(element);
    const [enter, leave] = element.querySelectorAll('button');
    if (!enter || !leave) {
        throw new Error('no 全加 and 全退 buttons');
    }
    return { enter, leave, onDone, confirm };
}

/** Clicks `button` and waits until its run is done (the buttons are enabled again). */
async function press(button: HTMLButtonElement): Promise<void> {
    button.click();
    await vi.waitFor(() => {
        expect(button.disabled).toBe(false);
    });
    // The bubble is updated right after the buttons are enabled again.
    await Promise.resolve();
}

const enteredNames = () => [...document.querySelectorAll('.giveaway__row-inner-wrap.is-faded .giveaway__heading__name')]
    .map(name => name.textContent);

describe('planBulkEntry', () => {
    it('enters the not entered giveaways in page order, stopping at the first one the points do not cover', () => {
        const plan = planBulkEntry(rowsOf([false, 30], [true, 5], [false, 50], [false, 20]), 'enter', 60);
        expect(costs(plan)).toEqual([30]);
        expect(plan).toMatchObject({ remaining: 2, pointsBefore: 60, pointsAfter: 30 });
        expect(plan.stoppedAt?.cost).toBe(50);
    });

    it('leaves the entered giveaways, stopping at the first one that would go over the points cap', () => {
        const plan = planBulkEntry(rowsOf([true, 30], [false, 5], [true, 50], [true, 20]), 'leave', 340);
        expect(costs(plan)).toEqual([30]);
        expect(plan).toMatchObject({ remaining: 2, pointsAfter: 370 });
    });

    it('takes them all when they fit, and may reach the cap exactly', () => {
        const plan = planBulkEntry(rowsOf([true, 20], [true, 40]), 'leave', 340);
        expect(plan).toMatchObject({ stoppedAt: null, remaining: 0, pointsAfter: maxPoints });
    });
});

describe('confirmMessage', () => {
    it('shows the count, the change and the points before and after, and what is skipped', () => {
        const plan = planBulkEntry(rowsOf([true, 30], [true, 50]), 'leave', 340);
        expect(confirmMessage(plan, 'leave')).toBe(`全退 1 筆抽獎，共 +30 點：340 → 370 點。\n從 G50 起會超過 ${maxPoints} 點上限，剩下 1 筆不處理。\n確定要退出？`);

        // Where entering stops for want of points is not told.
        const entering = planBulkEntry(rowsOf([false, 5], [false, 10], [false, 90]), 'enter', 100);
        expect(confirmMessage(entering, 'enter')).toBe('全加 2 筆抽獎，共 -15 點：100 → 85 點。\n確定要參加？');
    });
});

describe('reading the page', () => {
    it('reads the header points', () => {
        document.body.innerHTML = navPoints(321);
        expect(readPoints()).toBe(321);
        document.body.innerHTML = '';
        expect(readPoints()).toBeNull();
    });

    it('reads each row\'s cost from its heading, after the annotation is added', () => {
        document.body.innerHTML = listPage([{ name: 'A', cost: 12 }, { name: 'B', entered: true, cost: 3 }]);
        document.querySelector('.giveaway__heading__thin')?.append(' (W4) ⟲');
        expect(readEntryRows(readGiveawayRows(document), 'enter').map(({ entered, cost }) => [entered, cost])).toEqual([[false, 12], [true, 3]]);
    });

    it('leaves out the Featured giveaways, for entering and for leaving', () => {
        document.body.innerHTML = featuredBox([{ name: 'F', cost: 50 }, { name: 'G', entered: true, cost: 40 }])
            + listPage([{ name: 'A', cost: 12 }, { name: 'B', entered: true, cost: 3 }]);
        const rows = readGiveawayRows(document);
        expect(rows).toHaveLength(4);
        expect(readEntryRows(rows, 'enter').map(({ cost }) => cost)).toEqual([12, 3]);
        expect(readEntryRows(rows, 'leave').map(({ cost }) => cost)).toEqual([12, 3]);
    });
});

describe('createBulkEntryButtons', () => {
    it('uses SteamGifts\' own ⊕ and ⊖ icons', () => {
        const { enter, leave } = mount(100, []);
        expect(enter.querySelector('.fa-plus-circle')).not.toBeNull();
        expect(leave.querySelector('.fa-minus-circle')).not.toBeNull();
    });

    it('enters the giveaways after confirming, then reports and filters again', async () => {
        fakeSteamGifts();
        const { enter, onDone, confirm } = mount(100, [{ name: 'A', cost: 30 }, { name: 'B', entered: true }, { name: 'C', cost: 10 }, { name: 'D', cost: 80 }, { name: 'E', cost: 5 }], { unconfirmed: 1 });

        await press(enter);

        expect(confirm).toHaveBeenCalledWith('全加 2 筆抽獎，共 -40 點：100 → 60 點。\n確定要參加？');
        expect(enteredNames()).toEqual(['A', 'B', 'C']);
        expect(readPoints()).toBe(60);
        expect(onDone).toHaveBeenCalledOnce();
        expect(shownMessages()).toEqual(['已全加 2 筆，現在 60 點，從 D 起點數不夠，剩下 2 筆不處理。']);
    });

    it('asks only when it takes more than a few giveaways, not counting those left out', async () => {
        fakeSteamGifts();
        const giveaways = Array.from({ length: maxUnconfirmed + 1 }, (_, index) => ({ name: `G${index}` }));

        // At 5P each, the points cover all but the last one.
        const few = mount(maxUnconfirmed * 5, giveaways);
        await press(few.enter);
        expect(few.confirm).not.toHaveBeenCalled();
        expect(enteredNames()).toHaveLength(maxUnconfirmed);

        const many = mount(100, giveaways);
        await press(many.enter);
        expect(many.confirm).toHaveBeenCalledOnce();
        expect(enteredNames()).toHaveLength(maxUnconfirmed + 1);
    });

    it('does nothing when the confirmation is declined', async () => {
        fakeSteamGifts();
        const { enter, onDone } = mount(100, [{ name: 'A' }], { confirm: vi.fn(() => false), unconfirmed: 0 });

        await press(enter);

        expect(enteredNames()).toEqual([]);
        expect(onDone).not.toHaveBeenCalled();
    });

    it('leaves the giveaways up to the first one that would go over the points cap', async () => {
        fakeSteamGifts();
        const { leave } = mount(370, [{ name: 'A', entered: true, cost: 20 }, { name: 'B', entered: true, cost: 20 }, { name: 'C', entered: true, cost: 5 }]);

        await press(leave);

        expect(enteredNames()).toEqual(['B', 'C']);
        expect(readPoints()).toBe(390);
    });

    it('checks the points again before each giveaway, as they may have grown', async () => {
        fakeSteamGifts();
        const { leave } = mount(360, [{ name: 'A', entered: true, cost: 20 }, { name: 'B', entered: true, cost: 20 }, { name: 'C', entered: true, cost: 0 }]);
        // Points grow while A is being left.
        document.addEventListener('click', () => {
            const points = document.querySelector('.nav__points');
            if (points) {
                points.textContent = String(Number(points.textContent) + 5);
            }
        }, { once: true });

        await press(leave);

        // C would still fit, but the run stops at B.
        expect(enteredNames()).toEqual(['B', 'C']);
        expect(shownMessages()).toEqual([`已全退 1 筆，現在 385 點，從 B 起會超過 ${maxPoints} 點上限，剩下 2 筆不處理。`]);
    });

    it('says so when no shown giveaway can be taken', async () => {
        const { leave, confirm } = mount(100, [{ name: 'A' }]);
        await press(leave);
        expect(confirm).not.toHaveBeenCalled();
        expect(shownMessages()).toEqual(['全退：顯示中沒有可以退出的抽獎。']);
    });

    it('stops at the first giveaway SteamGifts refuses and keeps the message', async () => {
        fakeSteamGifts(action => (action === 'entry_insert' && document.querySelectorAll('.is-faded').length === 1 ? 'Previously Won' : null));
        const { enter, onDone } = mount(100, [{ name: 'A' }, { name: 'B' }, { name: 'C' }]);

        await press(enter);

        expect(enteredNames()).toEqual(['A']);
        expect(onDone).toHaveBeenCalledOnce();
        expect(shownMessages()).toEqual(['已全加 1 筆，現在 95 點。停在 B：Previously Won']);
    });
});
