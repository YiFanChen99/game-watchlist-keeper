import { type GiveawayRowElement, isEntered } from '../page/giveawayRows';
import { StatusBubble } from '../widgets';

/**
 * Enter or leave every shown giveaway below Featured at once, by clicking SteamGifts' own ⊕ or ⊖ of each row in
 * turn (see quickEntry.ts). When it takes more than a few, it first confirms how many and how the points change.
 *
 * Read from SteamGifts' bundle-v18.js: a click on ⊕ or ⊖ appends `.giveaway__quick-entry-loading`
 * to the row's form and posts it to ajax.php. The response removes the loading element; on success
 * it adds or removes the row's `is-faded`, on error it shows `.giveaway__quick-entry-error` for 2
 * seconds, and in both cases it writes the points the server returned to `.nav__points`.
 */

/** SteamGifts' points cap: points above it are lost, so leaving stops short of it. */
export const maxPoints = 400;

/** The most giveaways 全加 and 全退 take without asking first. */
export const maxUnconfirmed = 5;

export type BulkAction = 'enter' | 'leave';

/** A shown giveaway the action can take, with what it costs. */
export interface EntryRow {
    /** The list row, `.giveaway__row-outer-wrap`. */
    element: HTMLElement;
    entered: boolean;
    /** The points the giveaway costs, from its heading's `(5P)`. */
    cost: number;
}

/** What the action will do, worked out before it runs. */
export interface BulkPlan {
    /** The giveaways to enter or leave, in page order. */
    picked: EntryRow[];
    /** The first giveaway of the action whose points do not fit, where the plan stops; null when all fit. */
    stoppedAt: EntryRow | null;
    /** The giveaways of the action from `stoppedAt` on, left out. */
    remaining: number;
    pointsBefore: number;
    pointsAfter: number;
}

export interface BulkEntryOptions {
    /** The list rows the filter shows, in page order. */
    shownRows: () => GiveawayRowElement[];
    /** Called after a run that entered or left any giveaway, e.g. to filter again. */
    onDone: () => void;
    /** Asks the user, when the action takes more than `unconfirmed` giveaways; `window.confirm` by default. */
    confirm?: (message: string) => boolean;
    /** The most giveaways to take without asking; `maxUnconfirmed` by default. */
    unconfirmed?: number;
    /** The pause between two giveaways, so SteamGifts gets one request at a time. */
    gapMs?: number;
    /** How long to wait for SteamGifts' answer to one giveaway. */
    timeoutMs?: number;
}

const actionText: Record<BulkAction, { name: string; verb: string; stopReason: string; title: string }> = {
    enter: { name: '全加', verb: '參加', stopReason: '點數不夠', title: '依序全部參加' },
    leave: { name: '全退', verb: '退出', stopReason: `會超過 ${maxPoints} 點上限`, title: `依序全部退出` },
};

const buttonSelector: Record<BulkAction, string> = {
    enter: '.giveaway__quick-entry-btn--insert',
    leave: '.giveaway__quick-entry-btn--delete',
};

const buttonStyle: Partial<CSSStyleDeclaration> = {
    height: '22px', margin: '0', padding: '0 4px', fontSize: '13px', lineHeight: '20px', boxSizing: 'border-box',
    cursor: 'pointer',
};

/** The points after the action takes a giveaway of `cost`, or null when they would leave 0 to `maxPoints`. */
function pointsAfter(points: number, cost: number, action: BulkAction): number | null {
    const after = action === 'enter' ? points - cost : points + cost;
    return after < 0 || after > maxPoints ? null : after;
}

/**
 * Picks the giveaways the action takes, in page order: the not entered ones to enter, or the entered
 * ones to leave. It stops at the first one whose points do not fit (entering below 0, leaving above
 * `maxPoints`), even if a later, cheaper one would.
 */
export function planBulkEntry(rows: readonly EntryRow[], action: BulkAction, points: number): BulkPlan {
    const candidates = rows.filter(row => row.entered === (action === 'leave'));
    let after = points;
    for (const [index, row] of candidates.entries()) {
        const next = pointsAfter(after, row.cost, action);
        if (next === null) {
            return { picked: candidates.slice(0, index), stoppedAt: row, remaining: candidates.length - index, pointsBefore: points, pointsAfter: after };
        }
        after = next;
    }
    return { picked: candidates, stoppedAt: null, remaining: 0, pointsBefore: points, pointsAfter: after };
}

/** Why the action stops at `row`, e.g. `從 Tacoma 起點數不夠，剩下 3 筆不處理`. */
function stopText(row: EntryRow, remaining: number, action: BulkAction): string {
    return `從 ${giveawayName(row.element)} 起${actionText[action].stopReason}，剩下 ${remaining} 筆不處理`;
}

/**
 * The confirmation of a plan with giveaways in it. Where leaving stops for the points cap is told;
 * where entering stops for want of points is not.
 */
export function confirmMessage(plan: BulkPlan, action: BulkAction): string {
    const text = actionText[action];
    const change = plan.pointsAfter - plan.pointsBefore;
    const lines = [
        `${text.name} ${plan.picked.length} 筆抽獎，共 ${change > 0 ? '+' : ''}${change} 點：${plan.pointsBefore} → ${plan.pointsAfter} 點。`,
    ];
    if (plan.stoppedAt && action === 'leave') {
        lines.push(`${stopText(plan.stoppedAt, plan.remaining, action)}。`);
    }
    lines.push(`確定要${text.verb}？`);
    return lines.join('\n');
}

/** The points shown in SteamGifts' header, or null without them. */
export function readPoints(root: ParentNode = document): number | null {
    const text = root.querySelector('.nav__points')?.textContent ?? '';
    const digits = text.replace(/\D/g, '');
    return digits === '' ? null : Number(digits);
}

/** The points a list row's giveaway costs, from its heading's `(5P)`; null without them. */
function readCost(row: HTMLElement): number | null {
    for (const thin of row.querySelectorAll('.giveaway__heading__thin')) {
        const match = /\((\d+)P\)/.exec(thin.textContent);
        if (match) {
            return Number(match[1]);
        }
    }
    return null;
}

/** The shown rows the action can take: not Featured, with a cost and the action's ⊕ or ⊖. */
export function readEntryRows(rows: readonly GiveawayRowElement[], action: BulkAction): EntryRow[] {
    const entryRows: EntryRow[] = [];
    for (const { element, row } of rows) {
        if (row.featured) {
            continue;
        }
        const cost = readCost(element);
        if (cost !== null && element.querySelector(buttonSelector[action])) {
            entryRows.push({ element, entered: row.entered, cost });
        }
    }
    return entryRows;
}

/**
 * Creates the 全加 and 全退 buttons, with SteamGifts' own ⊕ and ⊖ icons, and the bubble that shows
 * their progress and result; the caller places `element`.
 */
export function createBulkEntryButtons(options: BulkEntryOptions): HTMLElement {
    const {
        shownRows, onDone, confirm = (message: string) => window.confirm(message), unconfirmed = maxUnconfirmed,
        gapMs = 300, timeoutMs = 15_000,
    } = options;

    const element = document.createElement('span');
    element.className = 'ekko-bulk-entry';
    Object.assign(element.style, { display: 'flex', alignItems: 'center', gap: '2px' });
    const bubble = new StatusBubble();
    Object.assign(bubble.element.style, { marginLeft: '4px' });

    const buttons = (['enter', 'leave'] as const).map((action) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.title = actionText[action].title;
        button.innerHTML = `<i class="fa ${action === 'enter' ? 'fa-plus-circle' : 'fa-minus-circle'}"></i>`;
        Object.assign(button.style, buttonStyle);
        button.addEventListener('click', () => {
            void run(action);
        });
        return button;
    });

    const setRunning = (running: boolean) => {
        for (const button of buttons) {
            button.disabled = running;
        }
    };

    const run = async (action: BulkAction) => {
        const text = actionText[action];
        const points = readPoints();
        if (points === null) {
            bubble.show(`${text.name}：讀不到目前點數。`, true);
            return;
        }
        const plan = planBulkEntry(readEntryRows(shownRows(), action), action, points);
        if (plan.picked.length === 0) {
            const reason = plan.stoppedAt ? stopText(plan.stoppedAt, plan.remaining, action) : `顯示中沒有可以${text.verb}的抽獎`;
            bubble.show(`${text.name}：${reason}。`, false);
            return;
        }
        if (plan.picked.length > unconfirmed && !confirm(confirmMessage(plan, action))) {
            return;
        }

        setRunning(true);
        let done = 0;
        let stop = plan.stoppedAt ? stopText(plan.stoppedAt, plan.remaining, action) : '';
        let failure = '';
        for (const [index, row] of plan.picked.entries()) {
            bubble.show(`${text.name}中 ${index + 1}/${plan.picked.length}…`, true);
            // The points may have changed since the plan, e.g. grown with time, so check them again.
            const livePoints = readPoints();
            if (livePoints === null || pointsAfter(livePoints, row.cost, action) === null) {
                stop = stopText(row, plan.picked.length - index + plan.remaining, action);
                break;
            }
            if (done > 0 && gapMs > 0) {
                await delay(gapMs);
            }
            const error = await takeGiveaway(row.element, action, timeoutMs);
            if (error !== null) {
                failure = `${giveawayName(row.element)}：${error}`;
                break;
            }
            done++;
        }
        setRunning(false);
        if (done > 0) {
            onDone();
        }

        const summary = `已${text.name} ${done} 筆，現在 ${readPoints() ?? '?'} 點${stop ? `，${stop}` : ''}。`;
        // One line, so the heading keeps its height.
        bubble.show(failure ? `${summary}停在 ${failure}` : summary, failure !== '');
    };

    element.append(...buttons, bubble.element);
    return element;
}

/**
 * Clicks the row's ⊕ or ⊖ and waits for SteamGifts' answer.
 * @returns null when the row is entered or left as asked, otherwise why not.
 */
async function takeGiveaway(row: HTMLElement, action: BulkAction, timeoutMs: number): Promise<string | null> {
    const button = row.querySelector<HTMLElement>(buttonSelector[action]);
    if (!button) {
        return '找不到按鈕';
    }
    button.click();
    const answered = await waitUntil(row, () => row.querySelector('.giveaway__quick-entry-loading') === null, timeoutMs);
    if (!answered) {
        return 'SteamGifts 沒有回應';
    }
    if (isEntered(row) === (action === 'enter')) {
        return null;
    }
    const error = row.querySelector('.giveaway__quick-entry-error')?.textContent.trim() ?? '';
    return error === '' ? 'SteamGifts 沒有接受' : error;
}

/** Resolves true once `condition` holds after a change under `root`, or false after `timeoutMs`. */
function waitUntil(root: HTMLElement, condition: () => boolean, timeoutMs: number): Promise<boolean> {
    if (condition()) {
        return Promise.resolve(true);
    }
    return new Promise((resolve) => {
        const finish = (result: boolean) => {
            observer.disconnect();
            clearTimeout(timer);
            resolve(result);
        };
        const observer = new MutationObserver(() => {
            if (condition()) {
                finish(true);
            }
        });
        observer.observe(root, { childList: true, subtree: true });
        const timer = setTimeout(() => {
            finish(false);
        }, timeoutMs);
    });
}

function giveawayName(row: HTMLElement): string {
    return row.querySelector('.giveaway__heading__name')?.textContent.trim() ?? '?';
}

function delay(ms: number): Promise<void> {
    return new Promise((resolve) => {
        setTimeout(resolve, ms);
    });
}
