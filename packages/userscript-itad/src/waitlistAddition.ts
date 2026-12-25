import type { RuleLimits } from './pageRequest';
import {
    clickUntil, closeDialog, closeOpenDialogs, defaultTiming, editRule, findCustomRules, findWaitButton, isClosed,
    isInWaitlist, openDialogs, RulePageError, showsLimits, text, waitFor, type Timing,
} from './rulePage';

/**
 * Adding the game to the Waitlist with a custom rule on an ITAD game page. Clicking the inactive
 * Waitlist button adds the game on the server, then asks, by the user's ITAD settings, for its
 * category (`Select category`) and its rules (`Rule Selection`, whose `Create game rule` opens the
 * same editor as an existing rule's). The button turns active only after the last dialog; closing
 * either one with its X makes ITAD take the game out again.
 */

/** Whether ITAD's page has fetched the user's Waitlist, which it does once per page load. */
function hasLoadedUserData(): boolean {
    return (performance.getEntriesByType('resource') as PerformanceResourceTiming[])
        .some(entry => new URL(entry.name).pathname === '/user/data/' && entry.responseStatus === 200);
}

/**
 * Wait until the page tells whether the game is in the Waitlist. The server's page shows every game
 * as not in it, so an inactive button counts only once the user's data has been fetched: clicking it
 * before that would add a game that is already there, and reset its category.
 *
 * @throws RulePageError when the button is missing or the user's data never arrives.
 */
export async function checkInWaitlist(document: Document, timing: Timing = defaultTiming): Promise<boolean> {
    await waitFor(() => isInWaitlist(document) || (findWaitButton(document) && hasLoadedUserData()), timing.pageMs, timing.pollMs);
    if (!findWaitButton(document)) {
        throw new RulePageError('頁面上找不到 Wait 按鈕：可能還沒登入 ITAD，或 ITAD 改版了。');
    }
    if (!isInWaitlist(document) && !hasLoadedUserData()) {
        throw new RulePageError('ITAD 沒有載入你的 Waitlist：可能還沒登入，或載入失敗，沒有改。');
    }
    // The button turns active a moment after the data arrives.
    return await waitFor(() => isInWaitlist(document), timing.clickMs, timing.pollMs) ?? false;
}

function findButton(dialog: HTMLDialogElement, label: string): HTMLButtonElement | undefined {
    return [...dialog.querySelectorAll('button')].find(button => text(button) === label);
}

function findCategoryDialog(document: Document): HTMLDialogElement | undefined {
    return openDialogs(document).find(dialog => text(dialog.querySelector('h2')) === 'Select category');
}

/** `Create game rule`, which `Rule Selection` shows once it has loaded. */
function findCreateButton(document: Document): HTMLButtonElement | undefined {
    return openDialogs(document)
        .filter(dialog => text(dialog.querySelector('header .subtitle')) === 'Rule Selection')
        .map(dialog => findButton(dialog, 'Create game rule'))
        .find(button => button !== undefined);
}

function findEditors(document: Document): HTMLDialogElement[] {
    return openDialogs(document).filter(dialog => dialog.querySelector('.box.specific'));
}

/** Confirm the category ITAD has selected, its default one. */
async function confirmCategory(dialog: HTMLDialogElement, timing: Timing): Promise<void> {
    const confirm = findButton(dialog, 'Confirm');
    if (!confirm || !dialog.querySelector('button.item.is-selected')) {
        throw new RulePageError('「Select category」裡找不到選好的分類或 Confirm，ITAD 可能改版了。');
    }
    if (!await clickUntil(confirm, () => isClosed(dialog), timing.dialogMs, timing)) {
        throw new RulePageError('按了 Confirm，但「Select category」沒有關閉。');
    }
}

/** Open the editor of a new custom rule, unless ITAD's settings make it open by itself. */
async function openNewRule(document: Document, timing: Timing): Promise<HTMLDialogElement> {
    const hasEditor = () => findEditors(document).length > 0;
    await waitFor(() => hasEditor() || findCreateButton(document) !== undefined || isInWaitlist(document), timing.dialogMs, timing.pollMs);
    const create = findCreateButton(document);
    if (create) {
        await clickUntil(create, hasEditor, timing.dialogMs, timing);
    }
    const [editor, ...extras] = findEditors(document);
    if (!editor) {
        throw new RulePageError(create ? '點了 Create game rule，但編輯框沒有出現。' : '「Rule Selection」或裡面的 Create game rule 沒有出現。');
    }
    extras.forEach(closeDialog);
    return editor;
}

/**
 * Add the game, which `checkInWaitlist` told is not in the Waitlist, in the default category with a
 * custom rule of `limits` in TWD with the default shops, and wait until the page shows both. Saving
 * a new rule also assigns it and closes `Rule Selection`.
 *
 * Whatever stops it closes the dialogs with their X, so ITAD takes the game out again.
 */
export async function addToWaitlist(document: Document, limits: RuleLimits, timing: Timing = defaultTiming): Promise<void> {
    const wait = findWaitButton(document);
    if (!wait || isInWaitlist(document)) {
        throw new RulePageError('找不到還沒加入的 Wait 按鈕，沒有加入。');
    }
    try {
        // While ITAD is adding the game, more clicks on the button do nothing.
        const responds = () => openDialogs(document).length > 0 || isInWaitlist(document);
        if (!await clickUntil(wait, responds, timing.dialogMs, timing)) {
            throw new RulePageError('點了 Wait，但 ITAD 沒有反應。');
        }
        const category = findCategoryDialog(document);
        if (category) {
            await confirmCategory(category, timing);
        }
        await editRule(await openNewRule(document, timing), limits, timing, true);
        if (!await waitFor(() => isInWaitlist(document) && findCustomRules(document).length > 0, timing.saveMs, timing.pollMs)) {
            throw new RulePageError('存了規則，但頁面上沒有出現 Waitlist 和專屬規則。');
        }
    } catch (error) {
        closeOpenDialogs(document);
        if (!(error instanceof RulePageError)) {
            throw error;
        }
        throw new RulePageError(isInWaitlist(document)
            ? `${error.message}這款已加入 Waitlist，但規則沒有設好，請在 ITAD 確認。`
            : `${error.message}沒有完成加入 Waitlist，請重新整理確認。`);
    }
    if (!await waitFor(() => showsLimits(document, limits), timing.saveMs, timing.pollMs)) {
        throw new RulePageError('已加入 Waitlist，但頁面上的規則不是要設的值，請重新整理確認。');
    }
}
