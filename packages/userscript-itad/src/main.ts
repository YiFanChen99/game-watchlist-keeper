import { MessageBox } from './messageBox';
import { formatLimits, PageRequestError, parsePageRequest, type PageRequest, type RuleLimits } from './pageRequest';
import { RulePageError, setRule, type EditorRule } from './rulePage';
import { addToWaitlist, checkInWaitlist } from './waitlistAddition';
import { removeFromWaitlist } from './waitlistRemoval';

/** How long the tab stays open after a change (a rule set, a game added or removed), so its message can be read. */
const closeDelayMs = 3_000;

/** e.g. `≤188、5%`, `≤2 USD、90%`, or `≤188、5%、指定商店` for a rule with its own shop selection. */
function formatRule({ limits, currency, defaultShops }: EditorRule): string {
    return `${formatLimits(limits, currency)}${defaultShops ? '' : '、指定商店'}`;
}

/** What a request did, for the message box. */
interface Outcome {
    message: string;
    /** False when the page already was as requested: the tab stays open with the message for a minute. */
    changed: boolean;
}

async function applyRule(limits: RuleLimits): Promise<Outcome> {
    if (!await checkInWaitlist(document)) {
        await addToWaitlist(document, limits);
        return { message: `已加入 Waitlist，規則是 ${formatLimits(limits)}。`, changed: true };
    }
    const { before, changed } = await setRule(document, limits);
    return changed
        ? { message: `已把規則改成 ${formatLimits(limits)}（原本 ${formatRule(before)}）。`, changed }
        : { message: `規則已經是 ${formatLimits(limits)}，沒有變更。`, changed };
}

async function applyRemoval(): Promise<Outcome> {
    const { removed, rules } = await removeFromWaitlist(document);
    if (!removed) {
        return { message: '這款不在 Waitlist，沒有移除。', changed: false };
    }
    const before = rules.length > 0 ? `原本規則 ${rules.join('；')}` : '原本沒有專屬規則';
    return { message: `已從 Waitlist 移除（${before}）。`, changed: true };
}

/**
 * Apply the request in the page's hash (from the sheet's link): `#ekko-rule=161,35` sets the game's
 * custom Waitlist rule to that price limit and cut, adding the game first when it is not in the
 * Waitlist, `#ekko-remove` removes the game from the Waitlist. Report the result, and close the tab after a change.
 *
 * The hash is dropped first, so reloading the page, or a failure halfway, never applies it again.
 */
async function applyPageRequest(messageBox: () => MessageBox): Promise<void> {
    let request: PageRequest | null;
    try {
        request = parsePageRequest(location.hash);
    } catch (error) {
        if (!(error instanceof PageRequestError)) {
            throw error;
        }
        messageBox().show(error.message, true);
        return;
    }
    if (!request) {
        return;
    }
    history.replaceState(history.state, '', location.pathname + location.search);

    messageBox().show(request.kind === 'rule' ? `正在把規則改成 ${formatLimits(request.limits)}…` : '正在從 Waitlist 移除…', true);
    try {
        const { message, changed } = request.kind === 'rule' ? await applyRule(request.limits) : await applyRemoval();
        messageBox().show(message, false);
        if (changed) {
            // `@grant window.close` lets this close the tab even when its history has more than one entry.
            setTimeout(() => {
                window.close();
            }, closeDelayMs);
        }
    } catch (error) {
        if (!(error instanceof RulePageError)) {
            console.error(error);
        }
        messageBox().show(error instanceof Error ? error.message : String(error), true);
    }
}

function main(): void {
    // Made only once there is something to say, so pages without a request get no element.
    let box: MessageBox | undefined;
    const messageBox = () => box ??= new MessageBox(document);
    void applyPageRequest(messageBox);
    window.addEventListener('hashchange', () => {
        void applyPageRequest(messageBox);
    });
}

main();
