import { beforeEach, describe, expect, it } from 'vitest';

import { parseRuleText, RulePageError, setRule, type Timing } from '../src/rulePage';
import type { RuleLimits } from '../src/ruleRequest';
import { loadRuleContainer, loadRuleDialog } from './fixtures';

const timing: Timing = { pollMs: 1, pageMs: 50, clickMs: 20, editorMs: 200, saveMs: 50 };

interface PageOptions {
    limits?: RuleLimits;
    inWaitlist?: boolean;
    /** Clicks on the rule before Svelte attaches its handler, which do nothing. */
    clicksBeforeHydration?: number;
    /** Editors one click opens. */
    editorsPerClick?: number;
    currency?: string;
    /** The rule's price limit radio: `1` is `Price less than`, `6` a 3 month store low. */
    priceLimit?: string;
    saveCloses?: boolean;
}

/**
 * The ITAD game page: the Waitlist button, then the rule from the fixture. Clicking the rule opens
 * the fixture's editor filled with the rule's limits; Save stores the fields' values, shows them on
 * the rule and closes the editor, as ITAD does.
 */
class FakePage {
    readonly saved: RuleLimits[] = [];
    clicks = 0;
    private limits: RuleLimits;
    private readonly rule: HTMLButtonElement;

    constructor(private readonly options: PageOptions = {}) {
        this.limits = options.limits ?? { price: 188, cut: 5 };
        document.body.innerHTML = `<button type="submit" class="wait${options.inWaitlist === false ? '' : ' active'} svelte-5mr43k">Wait 4982</button>\n${loadRuleContainer()}`;
        this.rule = document.querySelector<HTMLButtonElement>('button.rule')!;
        this.showLimits();
        this.rule.addEventListener('click', () => {
            this.clicks += 1;
            if (this.clicks <= (options.clicksBeforeHydration ?? 0)) {
                return;
            }
            for (let editor = 0; editor < (options.editorsPerClick ?? 1); editor++) {
                this.openEditor();
            }
        });
    }

    /** Rewrite the rule's text nodes, e.g. ` specific ≤$161` and ` at least 35%`. */
    private showLimits(): void {
        const [title, detail] = this.rule.querySelectorAll(':scope > span');
        title!.lastChild!.textContent = ` specific ≤$${this.limits.price}`;
        detail!.querySelector('span')!.lastChild!.textContent = `  less than $${this.limits.price.toFixed(2)}  `;
        detail!.querySelector('li')!.lastChild!.textContent = ` at least ${this.limits.cut}%`;
    }

    setRuleTitle(title: string): void {
        this.rule.querySelector('span')!.lastChild!.textContent = title;
    }

    openDialogs(): HTMLDialogElement[] {
        return [...document.querySelectorAll('dialog')].filter(dialog => dialog.open);
    }

    private openEditor(): void {
        document.body.insertAdjacentHTML('beforeend', loadRuleDialog());
        const dialog = [...document.querySelectorAll('dialog')].at(-1)!;
        dialog.setAttribute('open', '');
        const radio = dialog.querySelector<HTMLInputElement>(`input[type=radio][value="${this.options.priceLimit ?? '1'}"]`)!;
        radio.checked = true;
        const priceLabel = dialog.querySelector('input[type=radio][value="1"]')!.closest('label')!;
        const price = priceLabel.querySelector<HTMLInputElement>('input[type=text]')!;
        price.value = String(this.limits.price);
        priceLabel.querySelector('button')!.firstChild!.textContent = `${this.options.currency ?? 'TWD'} `;
        const cut = dialog.querySelector<HTMLInputElement>('.bounds input')!;
        cut.value = String(this.limits.cut);

        dialog.querySelector('button.modal-close')!.addEventListener('click', () => {
            dialog.remove();
        });
        dialog.querySelector('footer button.primary')!.addEventListener('click', () => {
            const saved = { price: Number(price.value), cut: Number(cut.value) };
            this.saved.push(saved);
            if (this.options.saveCloses === false) {
                return;
            }
            this.limits = saved;
            this.showLimits();
            dialog.removeAttribute('open');
        });
    }
}

describe('parseRuleText', () => {
    it('reads the price limit and the cut of the rule button', () => {
        new FakePage({ limits: { price: 161, cut: 35 } });
        const text = document.querySelector('button.rule')!.textContent.replace(/\s+/g, ' ');
        expect(parseRuleText(text)).toEqual({ price: 161, cut: 35 });
    });

    it('reads prices with thousands separators and decimals', () => {
        expect(parseRuleText('specific ≤$1,234 price less than $1,234.50 cut at least 60% shop any')).toEqual({ price: 1234.5, cut: 60 });
    });

    it('takes a rule without a cut as a cut of 0', () => {
        expect(parseRuleText('specific ≤$188 price less than $188.00 shop any')).toEqual({ price: 188, cut: 0 });
    });

    it('refuses a rule without a price limit', () => {
        expect(() => parseRuleText('specific 3 month store low cut at least 5% shop any')).toThrow(RulePageError);
    });
});

describe('setRule', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('fills the editor with the limits, saves, and reports the old limits', async () => {
        const page = new FakePage();
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).resolves.toEqual({ before: { price: 188, cut: 5 }, changed: true });
        expect(page.saved).toEqual([{ price: 161, cut: 35 }]);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('fires the input event Svelte reads the fields on', async () => {
        new FakePage();
        const seen: string[] = [];
        document.addEventListener('input', event => {
            seen.push((event.target as HTMLInputElement).value);
        });
        await setRule(document, { price: 161, cut: 35 }, timing);
        expect(seen).toEqual(['161', '35']);
    });

    it('opens nothing when the rule already has the limits', async () => {
        const page = new FakePage({ limits: { price: 161, cut: 35 } });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).resolves.toEqual({ before: { price: 161, cut: 35 }, changed: false });
        expect(page.clicks).toBe(0);
    });

    it('clicks the rule again until Svelte has attached its handler', async () => {
        const page = new FakePage({ clicksBeforeHydration: 2 });
        await setRule(document, { price: 161, cut: 35 }, timing);
        expect(page.clicks).toBe(3);
        expect(page.saved).toEqual([{ price: 161, cut: 35 }]);
    });

    it('closes extra editors unsaved and saves one', async () => {
        const page = new FakePage({ editorsPerClick: 3 });
        await setRule(document, { price: 161, cut: 35 }, timing);
        expect(page.saved).toEqual([{ price: 161, cut: 35 }]);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('refuses a game outside the Waitlist without clicking', async () => {
        const page = new FakePage({ inWaitlist: false });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('不在 Waitlist');
        expect(page.clicks).toBe(0);
    });

    it('refuses a rule that is not the game\'s custom rule', async () => {
        const page = new FakePage();
        page.setRuleTitle(' ≤$188');
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('沒有專屬規則');
        expect(page.clicks).toBe(0);
    });

    it('refuses a page without the Waitlist button', async () => {
        document.body.innerHTML = '<main></main>';
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('找不到 Wait 按鈕');
    });

    it('closes the editor unsaved when its price is not in TWD', async () => {
        const page = new FakePage({ currency: 'USD' });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('不是 TWD');
        expect(page.saved).toEqual([]);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('closes the editor unsaved when its price limit is not Price less than', async () => {
        const page = new FakePage({ priceLimit: '6' });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('不是「Price less than」');
        expect(page.saved).toEqual([]);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('gives up when the editor never opens', async () => {
        new FakePage({ clicksBeforeHydration: Infinity });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('編輯框沒有出現');
    });

    it('reports an editor that stays open after Save', async () => {
        const page = new FakePage({ saveCloses: false });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('編輯框沒有關閉');
        expect(page.saved).toEqual([{ price: 161, cut: 35 }]);
    });
});
