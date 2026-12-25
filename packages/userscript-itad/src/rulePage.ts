import { sameLimits, type RuleLimits } from './pageRequest';

/**
 * Reading and editing the game's custom Waitlist rule on an ITAD game page.
 *
 * ITAD is a Svelte app whose classes carry a build hash (`svelte-a5co1a`), so elements are found by
 * the plain classes (`rule`, `wait`, `item`, `modal-close`), the element types and the English labels.
 */

/** Something on the page stops the request (setting the rule, removing the game); the message is shown to the user. */
export class RulePageError extends Error {}

/** How long each wait may take; tests shorten them. */
export interface Timing {
    /** Polling interval of every wait. */
    pollMs: number;
    /** How long the page may take to show the game in the Waitlist with its custom rule. */
    pageMs: number;
    /** How long one click may take to take effect before clicking again. */
    clickMs: number;
    /** How long a dialog (the editor, the currency picker) may take to open or close, all clicks together. */
    dialogMs: number;
    /** How long saving may take: the editor closing and the page showing the new limits. */
    saveMs: number;
}

export const defaultTiming: Timing = { pollMs: 100, pageMs: 15_000, clickMs: 2_000, dialogMs: 15_000, saveMs: 10_000 };

/** The sheet's prices are in TWD. */
export const ruleCurrency = 'TWD';

/** A rule as its editor shows it. */
export interface EditorRule {
    limits: RuleLimits;
    currency: string;
    /** Whether `Use default shop selection` is checked, rather than a shop selection of its own. */
    defaultShops: boolean;
}

/** What `setRule` did. */
export interface SetRuleResult {
    before: EditorRule;
    /** False when the rule already had the limits in TWD with the default shops, so nothing was saved. */
    changed: boolean;
}

const delay = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

/**
 * @returns The first truthy value of `read`, polled every `pollMs`, or null after `timeoutMs`.
 */
export async function waitFor<T>(read: () => T | null | undefined | false, timeoutMs: number, pollMs: number): Promise<T | null> {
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

/**
 * Click `target` every `clickMs` until `done` holds, for at most `timeoutMs`. Svelte attaches its
 * handlers after the page or a dialog is rendered, so an early click may do nothing.
 *
 * @returns Whether `done` held.
 */
export async function clickUntil(target: HTMLElement, done: () => boolean, timeoutMs: number, timing: Timing): Promise<boolean> {
    const deadline = Date.now() + timeoutMs;
    while (!done() && Date.now() < deadline) {
        target.click();
        await waitFor(done, Math.min(timing.clickMs, Math.max(0, deadline - Date.now())), timing.pollMs);
    }
    return done();
}

/** The element's text with its whitespace collapsed. */
export function text(element: Element | null | undefined): string {
    return (element?.textContent ?? '').replace(/\s+/g, ' ').trim();
}

/** The Waitlist button: `Wait <count>`, with `active` while the game is in the Waitlist. */
export function findWaitButton(document: Document): HTMLButtonElement | null {
    return document.querySelector<HTMLButtonElement>('button.wait');
}

export function isInWaitlist(document: Document): boolean {
    return findWaitButton(document)?.classList.contains('active') ?? false;
}

/**
 * Read a rule button's limits, e.g. `specific ≤$188 price less than $188.00 cut at least 5% shop any`.
 * A rule without a cut shows none, which is a cut of 0. The `$` is whatever currency the rule is in.
 */
export function parseRuleText(ruleText: string): RuleLimits {
    const price = /\bprice less than\D*?(\d[\d,]*(?:\.\d+)?)/i.exec(ruleText)?.[1];
    if (price === undefined) {
        throw new RulePageError(`這款的規則不是「Price less than」，沒有改：${ruleText}`);
    }
    const cut = /\bcut at least (\d+)%/i.exec(ruleText)?.[1];
    return { price: Number(price.replace(/,/g, '')), cut: cut === undefined ? 0 : Number(cut) };
}

/** Rule buttons whose text starts with `specific`: the game's own rules, not its category's. */
export function findCustomRules(document: Document): HTMLButtonElement[] {
    return [...document.querySelectorAll<HTMLButtonElement>('button.rule')].filter(button => /^specific\b/i.test(text(button)));
}

/** Whether the page shows `limits` on the game's custom rule. */
export function showsLimits(document: Document, limits: RuleLimits): boolean {
    const rule = findCustomRules(document)[0];
    return !!rule && sameLimits(parseRuleText(text(rule)), limits);
}

/**
 * The game's custom rule button, refusing anything else: rules of the default category apply to
 * other games too, so they are never edited.
 */
export function findGameRule(document: Document): HTMLButtonElement {
    const wait = findWaitButton(document);
    if (!wait) {
        throw new RulePageError('頁面上找不到 Wait 按鈕：可能還沒登入 ITAD，或 ITAD 改版了。');
    }
    if (!wait.classList.contains('active')) {
        throw new RulePageError('這款不在 Waitlist，沒有改。');
    }
    const custom = findCustomRules(document);
    const [button] = custom;
    if (!button) {
        throw new RulePageError('這款沒有專屬規則（只套用預設規則），沒有改。請先在 ITAD 為它建立規則。');
    }
    if (custom.length > 1) {
        throw new RulePageError(`這款有 ${custom.length} 條專屬規則，不知道要改哪一條，沒有改。`);
    }
    parseRuleText(text(button));
    return button;
}

export function openDialogs(document: Document): HTMLDialogElement[] {
    return [...document.querySelectorAll('dialog')].filter(dialog => dialog.open);
}

export function isClosed(dialog: HTMLDialogElement): boolean {
    return !dialog.open || !dialog.isConnected;
}

/** Close a dialog without saving. */
export function closeDialog(dialog: HTMLDialogElement): void {
    dialog.querySelector<HTMLButtonElement>('button.modal-close')?.click();
}

/** Close every open dialog unsaved, the last opened (the currency picker over the editor) first. */
export function closeOpenDialogs(document: Document): void {
    openDialogs(document).reverse().forEach(closeDialog);
}

/**
 * Open the rule's editor. Should a slow click open a second editor, the extras are closed unsaved.
 *
 * @returns The open editor, a custom rule's.
 */
export async function openEditor(rule: HTMLButtonElement, timing: Timing = defaultTiming): Promise<HTMLDialogElement> {
    const document = rule.ownerDocument;
    await clickUntil(rule, () => openDialogs(document).length > 0, timing.dialogMs, timing);
    const [dialog, ...extras] = openDialogs(document);
    if (!dialog) {
        throw new RulePageError('點了規則，但編輯框沒有出現。');
    }
    extras.forEach(closeDialog);
    if (!dialog.querySelector('.box.specific')) {
        closeDialog(dialog);
        throw new RulePageError('開出來的編輯框不是這款的專屬規則，沒有改。');
    }
    return dialog;
}

/** The editor's fields this script reads and fills. */
interface EditorFields {
    priceRadio: HTMLInputElement;
    price: HTMLInputElement;
    /** Shows the price's currency code; clicking it opens the currency picker. */
    currency: HTMLButtonElement;
    cut: HTMLInputElement;
    /** The cut's slider: its `left: 35%` follows the cut once the editor has taken it. */
    cutSlider: HTMLElement;
    /** `Use default shop selection`. */
    defaultShops: HTMLInputElement;
    /** The shops section, which shows `Select shops` while the rule has a shop selection of its own. */
    shops: Element;
    save: HTMLButtonElement;
}

function findFields(dialog: HTMLDialogElement): EditorFields {
    const priceLabel = [...dialog.querySelectorAll('label')]
        .find(label => label.querySelector('input[type=radio]') && /^Price less than\b/i.test(text(label)));
    const priceRadio = priceLabel?.querySelector<HTMLInputElement>('input[type=radio]');
    const price = priceLabel?.querySelector<HTMLInputElement>('input[type=text]');
    const currency = priceLabel?.querySelector<HTMLButtonElement>('button');
    const cutHeading = [...dialog.querySelectorAll('h3')].find(heading => text(heading) === 'Price Cut');
    const cutBox = cutHeading?.nextElementSibling;
    const cut = cutBox?.querySelector<HTMLInputElement>('input[type=text]');
    const cutSlider = cutBox?.querySelector<HTMLElement>('[style*="left"]');
    const shops = dialog.querySelector('.shops');
    const defaultShops = [...shops?.querySelectorAll('label') ?? []]
        .find(label => text(label) === 'Use default shop selection')?.querySelector<HTMLInputElement>('input[type=checkbox]');
    const save = [...dialog.querySelectorAll<HTMLButtonElement>('footer button')].find(button => text(button) === 'Save');
    if (!priceRadio || !price || !currency || !cut || !cutSlider || !shops || !defaultShops || !save) {
        throw new RulePageError('編輯框裡找不到價格、折扣、折扣的滑桿、Use default shop selection 或 Save，ITAD 可能改版了，沒有改。');
    }
    return { priceRadio, price, currency, cut, cutSlider, defaultShops, shops, save };
}

/** Empty fields are 0: an unset cut shows only its placeholder. */
function readEditor(fields: EditorFields): EditorRule {
    return {
        limits: { price: Number(fields.price.value || 0), cut: Number(fields.cut.value || 0) },
        currency: text(fields.currency),
        defaultShops: fields.defaultShops.checked,
    };
}

/** Whether the editor has taken `Use default shop selection`: checked, and its own shop selection gone. */
function takesDefaultShops(fields: EditorFields): boolean {
    return fields.defaultShops.checked
        && ![...fields.shops.querySelectorAll('button')].some(button => text(button) === 'Select shops');
}

/**
 * Switch the price's currency to TWD: open the currency picker, pick TWD, and press Select.
 */
async function chooseRuleCurrency(currency: HTMLButtonElement, timing: Timing): Promise<void> {
    const document = currency.ownerDocument;
    const findPicker = () => openDialogs(document).find(dialog => text(dialog.querySelector('h2')) === 'Currency');
    await clickUntil(currency, () => !!findPicker(), timing.dialogMs, timing);
    const picker = findPicker();
    if (!picker) {
        throw new RulePageError(`規則的幣別是 ${text(currency)}，點了幣別，但幣別選單沒有出現，沒有改。`);
    }
    const item = [...picker.querySelectorAll<HTMLButtonElement>('button.item')].find(button => text(button.querySelector('.code')) === ruleCurrency);
    if (!item || !await clickUntil(item, () => item.classList.contains('is-selected'), timing.dialogMs, timing)) {
        throw new RulePageError(`幣別選單裡選不到 ${ruleCurrency}，沒有改。`);
    }
    const select = [...picker.querySelectorAll<HTMLButtonElement>('footer button')].find(button => text(button) === 'Select');
    if (!select) {
        throw new RulePageError('幣別選單裡找不到 Select，ITAD 可能改版了，沒有改。');
    }
    select.click();
    if (!await waitFor(() => isClosed(picker) && text(currency) === ruleCurrency, timing.dialogMs, timing.pollMs)) {
        throw new RulePageError(`按了 Select，但幣別沒有變成 ${ruleCurrency}，沒有改。`);
    }
}

/** The cut the slider shows, e.g. 35 for `left: 35%; right: 0%;`. */
function sliderCut(slider: HTMLElement): number | null {
    const left = /\bleft:\s*(\d+(?:\.\d+)?)%/.exec(slider.getAttribute('style') ?? '')?.[1];
    return left === undefined ? null : Number(left);
}

/** Svelte reads an input's value on its input event; the change and blur round it off as a user's edit would. */
function enter(input: HTMLInputElement, value: string): void {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
    input.dispatchEvent(new Event('blur'));
}

/**
 * Edit the open editor: refuse a price limit other than `Price less than` (store lows and
 * historical lows are not what the sheet's price means), close it unsaved when it already has the
 * limits in TWD with the default shops, else switch the currency to TWD if needed, fill the limits,
 * check `Use default shop selection` if needed, and save. A new rule (`isNew`) starts as `No price
 * limit`, so `Price less than` is picked first.
 */
export async function editRule(dialog: HTMLDialogElement, limits: RuleLimits, timing: Timing, isNew = false): Promise<SetRuleResult> {
    const fields = findFields(dialog);
    if (isNew) {
        await clickUntil(fields.priceRadio, () => fields.priceRadio.checked, timing.dialogMs, timing);
    }
    if (!fields.priceRadio.checked) {
        throw new RulePageError('這款的規則不是「Price less than」，沒有改。');
    }
    const before = readEditor(fields);
    if (sameLimits(before.limits, limits) && before.currency === ruleCurrency && before.defaultShops) {
        closeDialog(dialog);
        if (!await waitFor(() => isClosed(dialog), timing.dialogMs, timing.pollMs)) {
            throw new RulePageError('規則已經是這個值，但編輯框關不掉，請手動關閉（沒有存）。');
        }
        return { before, changed: false };
    }
    if (before.currency !== ruleCurrency) {
        await chooseRuleCurrency(fields.currency, timing);
    }
    enter(fields.price, String(limits.price));
    enter(fields.cut, String(limits.cut));
    if (!fields.defaultShops.checked) {
        fields.defaultShops.click();
    }
    // Like the cut below, the checkbox is taken a moment later: its shop selection goes then.
    if (!await waitFor(() => takesDefaultShops(fields), timing.dialogMs, timing.pollMs)) {
        throw new RulePageError('勾了 Use default shop selection，但編輯框沒有接受，沒有存。');
    }
    // The editor takes the cut a moment after its input event (the price at once): saving before
    // that would keep the old cut, so wait for the slider to move there.
    if (!await waitFor(() => sliderCut(fields.cutSlider) === limits.cut, timing.dialogMs, timing.pollMs)) {
        throw new RulePageError(`填了折扣 ${limits.cut}%，但編輯框沒有接受，沒有存。`);
    }
    fields.save.click();
    if (!await waitFor(() => isClosed(dialog), timing.saveMs, timing.pollMs)) {
        throw new RulePageError('按了 Save，但編輯框沒有關閉，請看一下編輯框裡的訊息。');
    }
    return { before, changed: true };
}

/**
 * Set the game's custom rule to `limits` in TWD with the default shops: wait for the page, open the editor, and edit it;
 * after a save, wait until the rule button shows the new limits.
 *
 * The page is rendered on the server without the user's Waitlist: the Waitlist button turns
 * `active` and the rule appears only once that has loaded, so wait for both before reading. The
 * editor is always opened, since the rule button shows every currency as `$`. Whatever stops the
 * edit leaves the dialogs closed unsaved.
 */
export async function setRule(document: Document, limits: RuleLimits, timing: Timing = defaultTiming): Promise<SetRuleResult> {
    await waitFor(() => isInWaitlist(document) && findCustomRules(document).length > 0, timing.pageMs, timing.pollMs);
    const dialog = await openEditor(findGameRule(document), timing);
    let result: SetRuleResult;
    try {
        result = await editRule(dialog, limits, timing);
    } catch (error) {
        closeOpenDialogs(document);
        throw error;
    }
    if (result.changed && !await waitFor(() => showsLimits(document, limits), timing.saveMs, timing.pollMs)) {
        throw new RulePageError('按了 Save，但頁面上的規則沒有變成新的值，請重新整理確認。');
    }
    return result;
}
