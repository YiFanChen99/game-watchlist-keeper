import { MessageBox } from './messageBox';
import { RulePageError, setRule, type EditorRule } from './rulePage';
import { formatLimits, parseRuleRequest, RuleRequestError } from './ruleRequest';

/** How long the tab stays open after a rule is changed, so its message can be read. */
const closeDelayMs = 3_000;

/** e.g. `≤188、5%`, `≤2 USD、90%`, or `≤188、5%、指定商店` for a rule with its own shop selection. */
function formatRule({ limits, currency, defaultShops }: EditorRule): string {
    return `${formatLimits(limits, currency)}${defaultShops ? '' : '、指定商店'}`;
}

/**
 * Apply the rule request in the page's hash (`#ekko-rule=161,35`, from the sheet's link): set the
 * game's custom Waitlist rule to that price limit and cut, and report the result.
 *
 * The hash is dropped first, so reloading the page, or a failure halfway, never applies it again.
 */
async function applyRuleRequest(messageBox: () => MessageBox): Promise<void> {
    let limits;
    try {
        limits = parseRuleRequest(location.hash);
    } catch (error) {
        if (!(error instanceof RuleRequestError)) {
            throw error;
        }
        messageBox().show(error.message, true);
        return;
    }
    if (!limits) {
        return;
    }
    history.replaceState(history.state, '', location.pathname + location.search);

    messageBox().show(`正在把規則改成 ${formatLimits(limits)}…`, true);
    try {
        const { before, changed } = await setRule(document, limits);
        if (!changed) {
            messageBox().show(`規則已經是 ${formatLimits(limits)}，沒有變更。`, false);
            return;
        }
        messageBox().show(`已把規則改成 ${formatLimits(limits)}（原本 ${formatRule(before)}），${closeDelayMs / 1000} 秒後關閉分頁。`, true);
        // `@grant window.close` lets this close the tab even when its history has more than one entry.
        setTimeout(() => {
            window.close();
        }, closeDelayMs);
    } catch (error) {
        if (!(error instanceof RulePageError)) {
            console.error(error);
        }
        messageBox().show(error instanceof Error ? error.message : String(error), true);
    }
}

function main(): void {
    // Made only once there is something to say, so pages without a rule request get no element.
    let box: MessageBox | undefined;
    const messageBox = () => box ??= new MessageBox(document);
    void applyRuleRequest(messageBox);
    window.addEventListener('hashchange', () => {
        void applyRuleRequest(messageBox);
    });
}

main();
