import { beforeEach, describe, expect, it } from 'vitest';

import { parseRuleText, setRule, RulePageError, type Timing } from '../src/rulePage';
import type { RuleLimits } from '../src/ruleRequest';
import { loadCurrencyDialog, loadRuleContainer, loadRuleDialog } from './fixtures';

const timing: Timing = { pollMs: 1, pageMs: 50, clickMs: 20, dialogMs: 200, saveMs: 50 };

interface PageOptions {
    limits?: RuleLimits;
    currency?: string;
    inWaitlist?: boolean;
    /** How long after loading the user's Waitlist arrives: the Waitlist button turns `active` and the rule appears. */
    waitlistAfterMs?: number;
    /** Clicks on the rule before Svelte attaches its handler, which do nothing. */
    clicksBeforeHydration?: number;
    /** Clicks on a currency in the picker before its handler is attached, which do nothing. */
    currencyClicksBeforeHydration?: number;
    /** Editors one click opens. */
    editorsPerClick?: number;
    /** The rule's price limit radio: `1` is `Price less than`, `6` a 3 month store low. */
    priceLimit?: string;
    /** Whether the rule uses `Use default shop selection` rather than its own shops. */
    defaultShops?: boolean;
    saveCloses?: boolean;
}

interface SavedRule extends RuleLimits {
    currency: string;
    defaultShops: boolean;
}

/** The shops section's own shop selection, shown while `Use default shop selection` is unchecked (from ITAD's page). */
const shopSelection = '<div style=""><div class="box selection svelte-16g10po"><i class="svelte-16g10po"><svg></svg></i> <div>All shops selected</div></div> <button type="button" class="select svelte-16g10po"><i class="svelte-16g10po"><svg></svg></i> Select shops</button></div>';

function code(item: Element): string {
    return item.querySelector('.code')!.textContent;
}

/**
 * The ITAD game page: the Waitlist button, then the rule from the fixture. Clicking the rule opens
 * the fixture's editor filled with the rule; its currency button opens the fixture's currency
 * picker, where a click selects a currency and Select applies it. The cut is taken a moment after
 * its input event, as the slider shows, and `Use default shop selection` likewise. Save stores what
 * the editor has taken, shows
 * them on the rule and closes the editor, as ITAD does.
 */
class FakePage {
    readonly saved: SavedRule[] = [];
    clicks = 0;
    pickers = 0;
    private limits: RuleLimits;
    private currency: string;
    private defaultShops: boolean;
    private readonly wait: HTMLButtonElement;
    private readonly container: Element;
    private readonly rule: HTMLButtonElement;
    private currencyClicks = 0;

    constructor(private readonly options: PageOptions = {}) {
        this.limits = options.limits ?? { price: 188, cut: 5 };
        this.currency = options.currency ?? 'TWD';
        this.defaultShops = options.defaultShops ?? true;
        document.body.innerHTML = `<button type="submit" class="wait svelte-5mr43k">Wait 4982</button>\n${loadRuleContainer()}`;
        this.wait = document.querySelector<HTMLButtonElement>('button.wait')!;
        this.container = document.querySelector('.container')!;
        this.rule = this.container.querySelector<HTMLButtonElement>('button.rule')!;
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
        // Like the server's page, without the user's Waitlist until it loads.
        this.container.remove();
        const loadWaitlist = () => {
            if (options.inWaitlist !== false) {
                this.wait.classList.add('active');
                document.body.append(this.container);
            }
        };
        if (options.waitlistAfterMs === undefined) {
            loadWaitlist();
        } else {
            setTimeout(loadWaitlist, options.waitlistAfterMs);
        }
    }

    /** Rewrite the rule's text nodes, e.g. ` specific ≤$161` and ` at least 35%`; every currency shows as `$`. */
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

    private addDialog(html: string): HTMLDialogElement {
        document.body.insertAdjacentHTML('beforeend', html);
        const dialog = [...document.querySelectorAll('dialog')].at(-1)!;
        dialog.setAttribute('open', '');
        dialog.querySelector('button.modal-close')!.addEventListener('click', () => {
            dialog.remove();
        });
        return dialog;
    }

    private openEditor(): void {
        const dialog = this.addDialog(loadRuleDialog());
        dialog.querySelector<HTMLInputElement>(`input[type=radio][value="${this.options.priceLimit ?? '1'}"]`)!.checked = true;
        const priceLabel = dialog.querySelector('input[type=radio][value="1"]')!.closest('label')!;
        const price = priceLabel.querySelector<HTMLInputElement>('input[type=text]')!;
        price.value = String(this.limits.price);
        const currency = priceLabel.querySelector('button')!;
        currency.firstChild!.textContent = `${this.currency} `;
        currency.addEventListener('click', () => {
            this.openPicker(currency);
        });
        const cut = dialog.querySelector<HTMLInputElement>('.bounds input')!;
        cut.value = String(this.limits.cut);
        // The editor takes the cut a moment after its input event, then moves the slider there.
        let takenCut = this.limits.cut;
        const slider = [...dialog.querySelectorAll<HTMLElement>('.slider [style]')];
        const moveSlider = () => {
            slider.forEach(element => {
                element.style.left = `${takenCut}%`;
            });
        };
        moveSlider();
        cut.addEventListener('input', () => {
            setTimeout(() => {
                takenCut = Number(cut.value);
                moveSlider();
            }, 10);
        });

        // `Use default shop selection` is taken a moment after its change: the shop selection goes or comes then.
        const override = dialog.querySelector('.shops .box.override')!;
        const defaultShops = override.querySelector<HTMLInputElement>('input[type=checkbox]')!;
        defaultShops.checked = this.defaultShops;
        let takenDefaultShops = this.defaultShops;
        const showShopSelection = () => {
            override.nextElementSibling?.remove();
            if (!takenDefaultShops) {
                override.insertAdjacentHTML('afterend', shopSelection);
            }
        };
        showShopSelection();
        defaultShops.addEventListener('change', () => {
            setTimeout(() => {
                takenDefaultShops = defaultShops.checked;
                showShopSelection();
            }, 10);
        });

        dialog.querySelector('footer button.primary')!.addEventListener('click', () => {
            const saved = { price: Number(price.value), cut: takenCut, currency: currency.textContent.trim(), defaultShops: takenDefaultShops };
            this.saved.push(saved);
            if (this.options.saveCloses === false) {
                return;
            }
            this.limits = saved;
            this.currency = saved.currency;
            this.defaultShops = saved.defaultShops;
            this.showLimits();
            dialog.removeAttribute('open');
        });
    }

    private openPicker(currency: HTMLButtonElement): void {
        this.pickers += 1;
        const picker = this.addDialog(loadCurrencyDialog());
        const items = [...picker.querySelectorAll('button.item')];
        items.forEach(item => {
            item.classList.toggle('is-selected', code(item) === currency.textContent.trim());
            item.addEventListener('click', () => {
                this.currencyClicks += 1;
                if (this.currencyClicks <= (this.options.currencyClicksBeforeHydration ?? 0)) {
                    return;
                }
                items.forEach(other => other.classList.toggle('is-selected', other === item));
            });
        });
        picker.querySelector('footer button.primary')!.addEventListener('click', () => {
            currency.firstChild!.textContent = `${code(picker.querySelector('button.item.is-selected')!)} `;
            picker.remove();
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

    it('fills the editor with the limits, saves, and reports the old rule', async () => {
        const page = new FakePage();
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).resolves.toEqual({
            before: { limits: { price: 188, cut: 5 }, currency: 'TWD', defaultShops: true },
            changed: true,
        });
        expect(page.saved).toEqual([{ price: 161, cut: 35, currency: 'TWD', defaultShops: true }]);
        expect(page.pickers).toBe(0);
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

    it('waits for the user\'s Waitlist, which the server\'s page lacks', async () => {
        const page = new FakePage({ waitlistAfterMs: 20 });
        await setRule(document, { price: 161, cut: 35 }, timing);
        expect(page.saved).toEqual([{ price: 161, cut: 35, currency: 'TWD', defaultShops: true }]);
    });

    it('closes the editor unsaved when the rule already has the limits in TWD', async () => {
        const page = new FakePage({ limits: { price: 161, cut: 35 } });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).resolves.toEqual({
            before: { limits: { price: 161, cut: 35 }, currency: 'TWD', defaultShops: true },
            changed: false,
        });
        expect(page.saved).toEqual([]);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('switches a rule in another currency to TWD before saving', async () => {
        const page = new FakePage({ limits: { price: 2, cut: 90 }, currency: 'USD' });
        await expect(setRule(document, { price: 2, cut: 85 }, timing)).resolves.toEqual({
            before: { limits: { price: 2, cut: 90 }, currency: 'USD', defaultShops: true },
            changed: true,
        });
        expect(page.saved).toEqual([{ price: 2, cut: 85, currency: 'TWD', defaultShops: true }]);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('saves a rule in another currency even when its numbers already match', async () => {
        const page = new FakePage({ limits: { price: 161, cut: 35 }, currency: 'USD' });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).resolves.toMatchObject({ changed: true });
        expect(page.saved).toEqual([{ price: 161, cut: 35, currency: 'TWD', defaultShops: true }]);
    });

    it('checks Use default shop selection for a rule with shops of its own', async () => {
        const page = new FakePage({ limits: { price: 161, cut: 35 }, defaultShops: false });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).resolves.toEqual({
            before: { limits: { price: 161, cut: 35 }, currency: 'TWD', defaultShops: false },
            changed: true,
        });
        expect(page.saved).toEqual([{ price: 161, cut: 35, currency: 'TWD', defaultShops: true }]);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('clicks TWD again until the picker has attached its handler', async () => {
        const page = new FakePage({ currency: 'USD', currencyClicksBeforeHydration: 2 });
        await setRule(document, { price: 161, cut: 35 }, timing);
        expect(page.saved).toEqual([{ price: 161, cut: 35, currency: 'TWD', defaultShops: true }]);
    });

    it('clicks the rule again until Svelte has attached its handler', async () => {
        const page = new FakePage({ clicksBeforeHydration: 2 });
        await setRule(document, { price: 161, cut: 35 }, timing);
        expect(page.clicks).toBe(3);
        expect(page.saved).toEqual([{ price: 161, cut: 35, currency: 'TWD', defaultShops: true }]);
    });

    it('closes extra editors unsaved and saves one', async () => {
        const page = new FakePage({ editorsPerClick: 3 });
        await setRule(document, { price: 161, cut: 35 }, timing);
        expect(page.saved).toEqual([{ price: 161, cut: 35, currency: 'TWD', defaultShops: true }]);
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

    it('closes the editor unsaved when its price limit is not Price less than', async () => {
        const page = new FakePage({ priceLimit: '6' });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('不是「Price less than」');
        expect(page.saved).toEqual([]);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('closes the picker and the editor unsaved when TWD cannot be picked', async () => {
        const page = new FakePage({ currency: 'USD', currencyClicksBeforeHydration: Infinity });
        await expect(setRule(document, { price: 161, cut: 35 }, timing)).rejects.toThrow('選不到 TWD');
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
        expect(page.saved).toEqual([{ price: 161, cut: 35, currency: 'TWD', defaultShops: true }]);
    });
});
