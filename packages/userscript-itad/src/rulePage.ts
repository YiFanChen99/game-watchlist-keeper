import { sameLimits, type RuleLimits } from './ruleRequest';

/**
 * Reading and editing the game's custom Waitlist rule on an ITAD game page.
 *
 * ITAD is a Svelte app whose classes carry a build hash (`svelte-a5co1a`), so elements are found by
 * the plain classes (`rule`, `wait`, `modal-close`), the element types and the English labels.
 */

/** Something on the page stops the rule from being set; the message is shown to the user. */
export class RulePageError extends Error {}

/** How long each wait may take; tests shorten them. */
export interface Timing {
    /** Polling interval of every wait. */
    pollMs: number;
    /** How long the page may take to show the Waitlist button. */
    pageMs: number;
    /** How long one click on the rule may take to open the editor before clicking again. */
    clickMs: number;
    /** How long the editor may take to open, all clicks together. */
    editorMs: number;
    /** How long saving may take: the editor closing and the page showing the new limits. */
    saveMs: number;
}

export const defaultTiming: Timing = { pollMs: 100, pageMs: 15_000, clickMs: 2_000, editorMs: 15_000, saveMs: 10_000 };

/** The game's custom rule, as the rule button beside the Waitlist button shows it. */
export interface GameRule {
    button: HTMLButtonElement;
    limits: RuleLimits;
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * @returns The first truthy value of `read`, polled every `pollMs`, or null after `timeoutMs`.
 */
export async function waitFor<T>(read: () => T | null | undefined, timeoutMs: number, pollMs: number): Promise<T | null> {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
        const value = read();
        if (value) {
            return value;
        }
        if (Date.now() >= deadline) {
            return null;
        }
        await delay(pollMs);
    }
}

function text(element: Element): string {
    return (element.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The Waitlist button: `Wait <count>`, with `active` while the game is in the Waitlist. */
export function findWaitButton(document: Document): HTMLButtonElement | null {
    return document.querySelector<HTMLButtonElement>('button.wait');
}

/**
 * Read a rule button's limits, e.g. `specific ≤$188 price less than $188.00 cut at least 5% shop any`.
 * A rule without a cut shows none, which is a cut of 0.
 */
export function parseRuleText(ruleText: string): RuleLimits {
    const price = /\bprice less than\D*?(\d[\d,]*(?:\.\d+)?)/i.exec(ruleText)?.[1];
    if (price === undefined) {
        throw new RulePageError(`這款的規則不是「Price less than」，沒有改：${ruleText}`);
    }
    const cut = /\bcut at least (\d+)%/i.exec(ruleText)?.[1];
    return { price: Number(price.replace(/,/g, '')), cut: cut === undefined ? 0 : Number(cut) };
}

/**
 * The game's custom rule: the one rule button whose text starts with `specific`. Rules of the
 * default category apply to other games too, so they are never edited.
 */
export function readGameRule(document: Document): GameRule {
    const wait = findWaitButton(document);
    if (!wait) {
        throw new RulePageError('頁面上找不到 Wait 按鈕，ITAD 可能改版了。');
    }
    if (!wait.classList.contains('active')) {
        throw new RulePageError('這款不在 Waitlist，沒有改。');
    }
    const custom = [...document.querySelectorAll<HTMLButtonElement>('button.rule')].filter(button => /^specific\b/i.test(text(button)));
    const [button] = custom;
    if (!button) {
        throw new RulePageError('這款沒有專屬規則（只套用預設規則），沒有改。請先在 ITAD 為它建立規則。');
    }
    if (custom.length > 1) {
        throw new RulePageError(`這款有 ${custom.length} 條專屬規則，不知道要改哪一條，沒有改。`);
    }
    return { button, limits: parseRuleText(text(button)) };
}

function openDialogs(document: Document): HTMLDialogElement[] {
    return [...document.querySelectorAll('dialog')].filter(dialog => dialog.open);
}

/**
 * Open the rule's editor. The page is rendered on the server and Svelte attaches the click handlers
 * later, so a click right after loading does nothing: click again every `clickMs` until the editor
 * opens. Should a slow click open a second editor, the extras are closed unsaved.
 *
 * @returns The open editor, a custom rule's.
 */
export async function openEditor(rule: GameRule, timing: Timing = defaultTiming): Promise<HTMLDialogElement> {
    const document = rule.button.ownerDocument;
    const deadline = Date.now() + timing.editorMs;
    let dialogs: HTMLDialogElement[] = [];
    while (!dialogs.length && Date.now() < deadline) {
        rule.button.click();
        dialogs = await waitFor(() => {
            const open = openDialogs(document);
            return open.length ? open : null;
        }, Math.min(timing.clickMs, Math.max(0, deadline - Date.now())), timing.pollMs) ?? [];
    }
    const [dialog, ...extras] = dialogs;
    if (!dialog) {
        throw new RulePageError('點了規則，但編輯框沒有出現。');
    }
    extras.forEach(closeEditor);
    if (!dialog.querySelector('.box.specific')) {
        closeEditor(dialog);
        throw new RulePageError('開出來的編輯框不是這款的專屬規則，沒有改。');
    }
    return dialog;
}

/** Close the editor without saving. */
export function closeEditor(dialog: HTMLDialogElement): void {
    dialog.querySelector<HTMLButtonElement>('button.modal-close')?.click();
}

/** Svelte reads an input's value on its input event; the change and blur round it off as a user's edit would. */
function enter(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('blur'));
}

/** The editor's fields this script fills. */
interface EditorFields {
    price: HTMLInputElement;
    cut: HTMLInputElement;
    save: HTMLButtonElement;
}

/**
 * Find the fields, refusing a rule whose price limit is not `Price less than` in TWD: the other
 * limits (store lows, historical lows) are not what the sheet's price means.
 */
function findFields(dialog: HTMLDialogElement): EditorFields {
    const priceLabel = [...dialog.querySelectorAll('label')]
        .find(label => label.querySelector('input[type=radio]') && /^Price less than\b/i.test(text(label)));
    const priceRadio = priceLabel?.querySelector<HTMLInputElement>('input[type=radio]');
    const price = priceLabel?.querySelector<HTMLInputElement>('input[type=text]');
    const currency = priceLabel?.querySelector('button');
    const cutHeading = [...dialog.querySelectorAll('h3')].find(heading => text(heading) === 'Price Cut');
    const cut = cutHeading?.nextElementSibling?.querySelector<HTMLInputElement>('input[type=text]');
    const save = [...dialog.querySelectorAll<HTMLButtonElement>('footer button')].find(button => text(button) === 'Save');
    if (!priceRadio || !price || !currency || !cut || !save) {
        throw new RulePageError('編輯框裡找不到價格、折扣或 Save，ITAD 可能改版了，沒有改。');
    }
    if (!priceRadio.checked) {
        throw new RulePageError('這款的規則不是「Price less than」，沒有改。');
    }
    if (text(currency) !== 'TWD') {
        throw new RulePageError(`規則的幣別是 ${text(currency)}，不是 TWD，沒有改。`);
    }
    return { price, cut, save };
}

/**
 * Fill the editor with `limits` and press Save, then wait for the editor to close. The editor stays
 * open unsaved when the rule cannot be filled.
 */
export async function fillAndSave(dialog: HTMLDialogElement, limits: RuleLimits, timing: Timing = defaultTiming): Promise<void> {
    let fields: EditorFields;
    try {
        fields = findFields(dialog);
    } catch (error) {
        closeEditor(dialog);
        throw error;
    }
    enter(fields.price, String(limits.price));
    enter(fields.cut, String(limits.cut));
    fields.save.click();
    if (!await waitFor(() => !dialog.open || !dialog.isConnected, timing.saveMs, timing.pollMs)) {
        throw new RulePageError('按了 Save，但編輯框沒有關閉，請看一下編輯框裡的訊息。');
    }
}

/** What `setRule` did. */
export interface SetRuleResult {
    before: RuleLimits;
    /** False when the rule already had the limits, so nothing was saved. */
    changed: boolean;
}

/**
 * Set the game's custom rule to `limits`: wait for the page, open the editor, fill it, save, and wait
 * until the rule button shows the new limits.
 */
export async function setRule(document: Document, limits: RuleLimits, timing: Timing = defaultTiming): Promise<SetRuleResult> {
    if (!await waitFor(() => findWaitButton(document), timing.pageMs, timing.pollMs)) {
        throw new RulePageError('頁面上找不到 Wait 按鈕：可能還沒登入 ITAD，或 ITAD 改版了。');
    }
    const rule = readGameRule(document);
    const before = rule.limits;
    if (sameLimits(before, limits)) {
        return { before, changed: false };
    }
    const dialog = await openEditor(rule, timing);
    await fillAndSave(dialog, limits, timing);
    const shown = await waitFor(() => {
        const now = readGameRule(document).limits;
        return sameLimits(now, limits) ? now : null;
    }, timing.saveMs, timing.pollMs);
    if (!shown) {
        throw new RulePageError('按了 Save，但頁面上的規則沒有變成新的值，請重新整理確認。');
    }
    return { before, changed: true };
}
