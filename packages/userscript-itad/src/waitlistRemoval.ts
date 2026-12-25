import {
    clickUntil, defaultTiming, findCustomRules, findWaitButton, isClosed, openDialogs, parseRuleText, RulePageError, text,
    waitFor, type Timing,
} from './rulePage';

/**
 * Removing the game from the Waitlist on an ITAD game page: clicking the active Waitlist button
 * asks `Remove from Waitlist?` in a dialog of the page's own (not `window.confirm`), and Confirm
 * removes the game together with its custom rule.
 */

/** What `removeFromWaitlist` did. */
export interface RemoveResult {
    /** False when the game was not in the Waitlist, so nothing was removed. */
    removed: boolean;
    /** The game's custom rules as they were before the removal, e.g. `≤$57、75%`; ITAD shows every currency as `$`. */
    rules: string[];
}

const confirmTitle = 'Remove from Waitlist?';

function isInWaitlist(document: Document): boolean {
    return findWaitButton(document)?.classList.contains('active') ?? false;
}

function findConfirmDialogs(document: Document): HTMLDialogElement[] {
    return openDialogs(document).filter(dialog => text(dialog.querySelector('h2')) === confirmTitle);
}

function findDialogButton(dialog: HTMLDialogElement, className: string, label: string): HTMLButtonElement | undefined {
    return [...dialog.querySelectorAll<HTMLButtonElement>(`button.${className}`)].find(button => text(button) === label);
}

/** Close a confirm dialog without removing. */
function cancel(dialog: HTMLDialogElement): void {
    findDialogButton(dialog, 'cancel', 'Cancel')?.click();
}

/**
 * e.g. `≤$57、75%` for `specific ≤$57 price less than $57.00 cut at least 75% shop any`; the rule's
 * text without `specific` for a price limit other than `Price less than`.
 */
export function describeRule(ruleText: string): string {
    try {
        const { price, cut } = parseRuleText(ruleText);
        return `≤$${price}、${cut}%`;
    } catch (error) {
        if (!(error instanceof RulePageError)) {
            throw error;
        }
        return ruleText.replace(/^specific\s*/i, '');
    }
}

/**
 * Remove the game from the Waitlist: wait for the page to show it in the Waitlist, click the
 * Waitlist button until its confirm dialog opens, note the custom rules, press Confirm, and wait
 * until the button is no longer active.
 *
 * The page is rendered on the server without the user's Waitlist, so a game that the button never
 * shows in the Waitlist within `pageMs` counts as not in it. The button is only clicked while it is
 * active: clicking it otherwise would add the game. Whatever stops the removal leaves the confirm
 * dialogs cancelled.
 */
export async function removeFromWaitlist(document: Document, timing: Timing = defaultTiming): Promise<RemoveResult> {
    const wait = await waitFor(() => isInWaitlist(document) && findWaitButton(document), timing.pageMs, timing.pollMs);
    if (!wait) {
        if (!findWaitButton(document)) {
            throw new RulePageError('頁面上找不到 Wait 按鈕：可能還沒登入 ITAD，或 ITAD 改版了。');
        }
        return { removed: false, rules: [] };
    }
    await clickUntil(wait, () => findConfirmDialogs(document).length > 0 || !isInWaitlist(document), timing.dialogMs, timing);
    const [dialog, ...extras] = findConfirmDialogs(document);
    extras.forEach(cancel);
    if (!dialog) {
        throw new RulePageError(isInWaitlist(document)
            ? `點了 Wait，但「${confirmTitle}」沒有出現，沒有移除。`
            : `點了 Wait，沒有出現「${confirmTitle}」就不在 Waitlist 了，請重新整理確認。`);
    }
    const confirm = findDialogButton(dialog, 'primary', 'Confirm');
    if (!confirm) {
        cancel(dialog);
        throw new RulePageError(`「${confirmTitle}」裡找不到 Confirm，ITAD 可能改版了，沒有移除。`);
    }
    const rules = findCustomRules(document).map(rule => describeRule(text(rule)));
    confirm.click();
    if (!await waitFor(() => isClosed(dialog) && !isInWaitlist(document), timing.saveMs, timing.pollMs)) {
        throw new RulePageError('按了 Confirm，但頁面上這款還在 Waitlist，請重新整理確認。');
    }
    return { removed: true, rules };
}
