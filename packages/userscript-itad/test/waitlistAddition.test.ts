import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Timing } from '../src/rulePage';
import { addToWaitlist, checkInWaitlist } from '../src/waitlistAddition';
import { loadCategoryDialog, loadRuleContainer, loadRuleDialog, loadRuleSelectionDialog } from './fixtures';

const timing: Timing = { pollMs: 1, pageMs: 50, clickMs: 20, dialogMs: 200, saveMs: 50 };
const limits = { price: 64, cut: 72 };

interface PageOptions {
    inWaitlist?: boolean;
    /** How long after loading the user's data arrives; `null` for never, as when logged out. */
    userDataAfterMs?: number | null;
    /** Clicks on the Waitlist button before Svelte attaches its handler, which do nothing. */
    clicksBeforeHydration?: number;
    /** ITAD's settings: whether adding asks for the category. */
    asksCategory?: boolean;
    /** ITAD's settings: whether adding asks for the rules, or opens the new rule's editor by itself. */
    rules?: 'default' | 'selector' | 'specific';
    /** Editors one click on `Create game rule` opens. */
    editorsPerClick?: number;
    /** Whether the editor takes the cut. */
    takesCut?: boolean;
    saveCloses?: boolean;
}

/**
 * The ITAD game page of a game outside the Waitlist: clicking the Waitlist button asks for the
 * category, then the rules, and shows the game in the Waitlist with its rule after the last dialog.
 * Closing the category or the rules with X takes the game out again, which `rolledBack` counts.
 */
class FakePage {
    clicks = 0;
    rolledBack = 0;
    readonly saved: { priceLimit: string; price: string; cut: string }[] = [];
    readonly wait: HTMLButtonElement;
    private userDataLoaded = false;
    private adding = false;

    constructor(private readonly options: PageOptions = {}) {
        document.body.innerHTML = '<button class="wait svelte-5mr43k">Wait 3477</button>';
        this.wait = document.querySelector<HTMLButtonElement>('button.wait')!;
        vi.spyOn(performance, 'getEntriesByType').mockImplementation(() => (this.userDataLoaded
            ? [{ name: 'https://isthereanydeal.com/user/data/?u=1', responseStatus: 200 } as unknown as PerformanceEntry]
            : []));
        this.wait.addEventListener('click', () => {
            this.clicks += 1;
            if (this.clicks <= (options.clicksBeforeHydration ?? 0) || this.adding) {
                return;
            }
            this.adding = true;
            if (options.asksCategory === false) {
                this.askRules();
            } else {
                this.askCategory();
            }
        });
        if (options.userDataAfterMs !== null) {
            setTimeout(() => {
                this.userDataLoaded = true;
                // The button turns active a moment after the data arrives.
                if (options.inWaitlist) {
                    setTimeout(() => {
                        this.wait.classList.add('active');
                    }, 5);
                }
            }, options.userDataAfterMs ?? 0);
        }
    }

    openDialogs(): HTMLDialogElement[] {
        return [...document.querySelectorAll('dialog')].filter(dialog => dialog.open);
    }

    private addDialog(html: string, onX: () => void): HTMLDialogElement {
        document.body.insertAdjacentHTML('beforeend', html);
        const dialog = [...document.querySelectorAll('dialog')].at(-1)!;
        dialog.setAttribute('open', '');
        dialog.querySelector('button.modal-close')!.addEventListener('click', () => {
            dialog.remove();
            onX();
        });
        return dialog;
    }

    private readonly rollBack = () => {
        this.rolledBack += 1;
        this.adding = false;
    };

    private askCategory(): void {
        const dialog = this.addDialog(loadCategoryDialog(), this.rollBack);
        dialog.querySelector('footer button.primary')!.addEventListener('click', () => {
            dialog.remove();
            setTimeout(() => {
                this.askRules();
            }, 5);
        });
    }

    private askRules(): void {
        if (this.options.rules === 'default') {
            this.wait.classList.add('active');
            return;
        }
        const dialog = this.addDialog(loadRuleSelectionDialog(), this.rollBack);
        const openEditors = () => {
            for (let editor = 0; editor < (this.options.editorsPerClick ?? 1); editor++) {
                this.openEditor(dialog);
            }
        };
        [...dialog.querySelectorAll('button')].find(button => button.textContent.includes('Create game rule'))!
            .addEventListener('click', openEditors);
        if (this.options.rules === 'specific') {
            openEditors();
        }
    }

    /** A new rule: `No price limit`, a cut of 5%, TWD and the default shops. */
    private openEditor(selection: HTMLDialogElement): void {
        const dialog = this.addDialog(loadRuleDialog(), () => undefined);
        dialog.querySelectorAll<HTMLInputElement>('input[type=radio]').forEach(radio => {
            radio.name = `price${document.querySelectorAll('dialog').length}`;
            radio.checked = radio.value === '0';
        });
        dialog.querySelector<HTMLInputElement>('.shops input[type=checkbox]')!.checked = true;
        const cut = dialog.querySelector<HTMLInputElement>('.bounds input')!;
        cut.value = '5';
        const sliders = dialog.querySelectorAll<HTMLElement>('.slider [style]');
        sliders.forEach(slider => {
            slider.style.left = '5%';
        });
        cut.addEventListener('input', () => {
            if (this.options.takesCut !== false) {
                sliders.forEach(slider => {
                    slider.style.left = `${cut.value}%`;
                });
            }
        });
        dialog.querySelector('footer button.primary')!.addEventListener('click', () => {
            if (this.options.saveCloses === false) {
                return;
            }
            const price = dialog.querySelector<HTMLInputElement>('label input[type=text]')!.value;
            this.saved.push({ priceLimit: dialog.querySelector<HTMLInputElement>('input[type=radio]:checked')!.value, price, cut: cut.value });
            dialog.remove();
            selection.remove();
            setTimeout(() => {
                this.wait.classList.add('active');
                this.showRule(price, cut.value);
            }, 5);
        });
    }

    private showRule(price: string, cut: string): void {
        document.body.insertAdjacentHTML('beforeend', loadRuleContainer().replace('$161.00', `$${price}.00`).replace('at least 35%', `at least ${cut}%`));
    }
}

beforeEach(() => {
    document.body.innerHTML = '';
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('checkInWaitlist', () => {
    it('tells a game in the Waitlist, though the button turns active only after the data arrives', async () => {
        new FakePage({ inWaitlist: true, userDataAfterMs: 10 });
        await expect(checkInWaitlist(document, timing)).resolves.toBe(true);
    });

    it('tells a game outside the Waitlist once the user\'s data has arrived', async () => {
        const page = new FakePage({ userDataAfterMs: 10 });
        await expect(checkInWaitlist(document, timing)).resolves.toBe(false);
        expect(page.clicks).toBe(0);
    });

    it('does not take a game as outside the Waitlist when the user\'s data never arrives', async () => {
        new FakePage({ userDataAfterMs: null });
        await expect(checkInWaitlist(document, timing)).rejects.toThrow('沒有載入你的 Waitlist');
    });

    it('refuses a page without the Waitlist button', async () => {
        await expect(checkInWaitlist(document, timing)).rejects.toThrow('找不到 Wait 按鈕');
    });
});

describe('addToWaitlist', () => {
    it.each<[string, PageOptions]>([
        ['asking for the category and the rules', {}],
        ['asking for the rules only', { asksCategory: false }],
        ['opening the new rule by itself', { rules: 'specific' }],
        ['before Svelte has attached its handler', { clicksBeforeHydration: 2 }],
        ['opening extra editors', { editorsPerClick: 2 }],
    ])('adds the game with its rule: %s', async (_name, options) => {
        const page = new FakePage(options);
        await addToWaitlist(document, limits, timing);
        expect(page.saved).toEqual([{ priceLimit: '1', price: '64', cut: '72' }]);
        expect(page.wait.classList.contains('active')).toBe(true);
        expect(page.rolledBack).toBe(0);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it.each<[string, PageOptions, string]>([
        ['the editor does not take the cut', { takesCut: false }, '沒有接受'],
        ['the editor stays open after Save', { saveCloses: false }, '編輯框沒有關閉'],
    ])('closes the dialogs with X, so ITAD takes the game out again, when %s', async (_name, options, message) => {
        const page = new FakePage(options);
        await expect(addToWaitlist(document, limits, timing)).rejects.toThrow(new RegExp(`${message}.*沒有完成加入 Waitlist`));
        expect(page.saved).toEqual([]);
        expect(page.rolledBack).toBe(1);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('reports a game added without a rule when ITAD asks for none', async () => {
        new FakePage({ rules: 'default' });
        await expect(addToWaitlist(document, limits, timing)).rejects.toThrow('這款已加入 Waitlist，但規則沒有設好');
    });

    it('never clicks the button of a game in the Waitlist', async () => {
        const page = new FakePage();
        page.wait.classList.add('active');
        await expect(addToWaitlist(document, limits, timing)).rejects.toThrow('沒有加入');
        expect(page.clicks).toBe(0);
    });
});
