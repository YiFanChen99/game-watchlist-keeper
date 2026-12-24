/** A Waitlist rule's limits: notify below `price` (TWD) when the cut is at least `cut` percent. */
export interface RuleLimits {
    price: number;
    cut: number;
}

/** The hash the sheet's link ends with, e.g. `#ekko-rule=161,35`. */
export const ruleHashPrefix = '#ekko-rule=';

/** A hash that starts with `ruleHashPrefix` but does not carry valid limits. */
export class RuleRequestError extends Error {}

/**
 * Read the limits the sheet's link carries: `#ekko-rule=<price>,<cut>`, the price in TWD (decimals
 * allowed) and the cut a whole percent from 0 to 100.
 *
 * @returns null for a hash that is not a rule request.
 * @throws RuleRequestError for a rule request whose limits are malformed or out of range.
 */
export function parseRuleRequest(hash: string): RuleLimits | null {
    if (!hash.startsWith(ruleHashPrefix)) {
        return null;
    }
    const text = decodeURIComponent(hash.slice(ruleHashPrefix.length));
    const match = /^(\d+(?:\.\d+)?),(\d+)$/.exec(text);
    const price = Number(match?.[1]);
    const cut = Number(match?.[2]);
    if (!match || price <= 0 || cut > 100) {
        throw new RuleRequestError(`網址的「${ruleHashPrefix}${text}」不是「價格,折扣」：價格要大於 0，折扣是 0–100 的整數。`);
    }
    return { price, cut };
}

/** The page shows prices to the cent, so limits closer than half a cent are the same. */
export function sameLimits(a: RuleLimits, b: RuleLimits): boolean {
    return Math.abs(a.price - b.price) < 0.005 && a.cut === b.cut;
}

/**
 * e.g. `≤161、35%`, or `≤2 USD、90%` for a currency other than TWD; the price without decimals when
 * it is whole.
 */
export function formatLimits({ price, cut }: RuleLimits, currency = 'TWD'): string {
    const priceText = Number.isInteger(price) ? String(price) : price.toFixed(2);
    return `≤${priceText}${currency === 'TWD' ? '' : ` ${currency}`}、${cut}%`;
}
