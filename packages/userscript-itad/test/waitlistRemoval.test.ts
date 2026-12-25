import { beforeEach, describe, expect, it } from 'vitest';

import { RulePageError, type Timing } from '../src/rulePage';
import { describeRule, removeFromWaitlist } from '../src/waitlistRemoval';
import { loadRemoveDialog, loadRuleContainer } from './fixtures';

const timing: Timing = { pollMs: 1, pageMs: 50, clickMs: 20, dialogMs: 200, saveMs: 50 };

interface PageOptions {
    inWaitlist?: boolean;
    /** Whether the game has a custom rule beside the Waitlist button (the fixture's `≤$161`, cut at least 35%). */
    customRule?: boolean;
    /** How long after loading the user's Waitlist arrives: the Waitlist button turns `active` and the rule appears. */
    waitlistAfterMs?: number;
    /** Clicks on the Waitlist button before Svelte attaches its handler, which do nothing. */
    clicksBeforeHydration?: number;
    /** Confirm dialogs one click opens. */
    dialogsPerClick?: number;
    /** Whether Confirm removes the game (false: the server refuses and the button stays active). */
    confirmRemoves?: boolean;
}

/**
 * The ITAD game page: the Waitlist button and the rule from the fixture. Clicking the active button
 * opens the fixture's confirm dialog; Cancel removes the dialog, Confirm removes it and, a moment
 * later, the game from the Waitlist with its rule. Clicking the button while it is not active adds
 * the game, which `added` counts.
 */
class FakePage {
    clicks = 0;
    added = 0;
    removed = 0;
    private readonly wait: HTMLButtonElement;
    private readonly container: Element;

    constructor(private readonly options: PageOptions = {}) {
        document.body.innerHTML = `<button class="wait svelte-5mr43k">Wait 3408</button>\n${loadRuleContainer()}`;
        this.wait = document.querySelector<HTMLButtonElement>('button.wait')!;
        this.container = document.querySelector('.container')!;
        this.wait.addEventListener('click', () => {
            this.clicks += 1;
            if (this.clicks <= (options.clicksBeforeHydration ?? 0)) {
                return;
            }
            if (!this.wait.classList.contains('active')) {
                this.added += 1;
                this.wait.classList.add('active');
                return;
            }
            for (let dialog = 0; dialog < (options.dialogsPerClick ?? 1); dialog++) {
                this.openConfirm();
            }
        });
        // Like the server's page, without the user's Waitlist until it loads.
        this.container.remove();
        const loadWaitlist = () => {
            if (options.inWaitlist !== false) {
                this.wait.classList.add('active');
                if (options.customRule !== false) {
                    document.body.append(this.container);
                }
            }
        };
        if (options.waitlistAfterMs === undefined) {
            loadWaitlist();
        } else {
            setTimeout(loadWaitlist, options.waitlistAfterMs);
        }
    }

    openDialogs(): HTMLDialogElement[] {
        return [...document.querySelectorAll('dialog')].filter(dialog => dialog.open);
    }

    private openConfirm(): void {
        document.body.insertAdjacentHTML('beforeend', loadRemoveDialog());
        const dialog = [...document.querySelectorAll('dialog')].at(-1)!;
        dialog.setAttribute('open', '');
        dialog.querySelector('button.cancel')!.addEventListener('click', () => {
            dialog.remove();
        });
        dialog.querySelector('button.primary')!.addEventListener('click', () => {
            dialog.remove();
            if (this.options.confirmRemoves === false) {
                return;
            }
            setTimeout(() => {
                this.removed += 1;
                this.wait.classList.remove('active');
                this.container.remove();
            }, 10);
        });
    }
}

describe('describeRule', () => {
    it('gives the price limit and the cut as ITAD shows them', () => {
        expect(describeRule('specific ≤$57 price less than $57.00 cut at least 75% shop any')).toBe('≤$57、75%');
    });

    it('gives the text of a rule without a price limit', () => {
        expect(describeRule('specific 3 month store low cut at least 5% shop any')).toBe('3 month store low cut at least 5% shop any');
    });
});

describe('removeFromWaitlist', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('confirms the removal and reports the custom rule it had', async () => {
        const page = new FakePage();
        await expect(removeFromWaitlist(document, timing)).resolves.toEqual({ removed: true, rules: ['≤$161、35%'] });
        expect(page.removed).toBe(1);
        expect(page.added).toBe(0);
        expect(document.querySelector('button.wait')!.classList.contains('active')).toBe(false);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('reports no rules for a game without a custom rule', async () => {
        new FakePage({ customRule: false });
        await expect(removeFromWaitlist(document, timing)).resolves.toEqual({ removed: true, rules: [] });
    });

    it('waits for the user\'s Waitlist, which the server\'s page lacks', async () => {
        const page = new FakePage({ waitlistAfterMs: 20 });
        await expect(removeFromWaitlist(document, timing)).resolves.toMatchObject({ removed: true });
        expect(page.added).toBe(0);
    });

    it('clicks again until Svelte has attached its handler', async () => {
        const page = new FakePage({ clicksBeforeHydration: 2 });
        await expect(removeFromWaitlist(document, timing)).resolves.toMatchObject({ removed: true });
        expect(page.clicks).toBe(3);
    });

    it('does nothing to a game not in the Waitlist, never clicking the button that would add it', async () => {
        const page = new FakePage({ inWaitlist: false });
        await expect(removeFromWaitlist(document, timing)).resolves.toEqual({ removed: false, rules: [] });
        expect(page.clicks).toBe(0);
        expect(page.added).toBe(0);
    });

    it('refuses a page without the Waitlist button', async () => {
        document.body.innerHTML = '<main></main>';
        await expect(removeFromWaitlist(document, timing)).rejects.toThrow(/找不到 Wait 按鈕/);
    });

    it('cancels the extra dialogs a slow click opens', async () => {
        const page = new FakePage({ dialogsPerClick: 2 });
        await expect(removeFromWaitlist(document, timing)).resolves.toMatchObject({ removed: true });
        expect(page.removed).toBe(1);
        expect(page.openDialogs()).toHaveLength(0);
    });

    it('reports a game still in the Waitlist after Confirm', async () => {
        new FakePage({ confirmRemoves: false });
        await expect(removeFromWaitlist(document, timing)).rejects.toThrow(new RulePageError('按了 Confirm，但頁面上這款還在 Waitlist，請重新整理確認。'));
    });

    it('cancels a confirm dialog without Confirm', async () => {
        const page = new FakePage();
        const observer = new MutationObserver(() => {
            document.querySelector('dialog button.primary')?.remove();
        });
        observer.observe(document.body, { childList: true, subtree: true });
        await expect(removeFromWaitlist(document, timing)).rejects.toThrow(/找不到 Confirm/);
        observer.disconnect();
        expect(page.removed).toBe(0);
        expect(page.openDialogs()).toHaveLength(0);
    });
});
