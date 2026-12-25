/** A Waitlist rule's limits: notify below `price` (TWD) when the cut is at least `cut` percent. */
export interface RuleLimits {
    price: number;
    cut: number;
}

/**
 * What the sheet's link asks of the game page: set the game's custom rule to `limits`, or remove
 * the game from the Waitlist.
 */
export type PageRequest = { kind: 'rule'; limits: RuleLimits } | { kind: 'remove' };

/** The hash of the sheet's rule link, e.g. `#ekko-rule=161,35`. */
export const ruleHashPrefix = '#ekko-rule=';

/** The hash of the sheet's link for a row whose AnyDeal is `!`. */
export const removeHash = '#ekko-remove';

/** A hash that starts with `ruleHashPrefix` but does not carry valid limits. */
export class PageRequestError extends Error {}

/**
 * Read what the sheet's link asks: `#ekko-remove`, or `#ekko-rule=<price>,<cut>` with the price in
 * TWD (decimals allowed) and the cut a whole percent from 0 to 100.
 *
 * @returns null for a hash that is neither.
 * @throws PageRequestError for a rule request whose limits are malformed or out of range.
 */
export function parsePageRequest(hash: string): PageRequest | null {
    if (hash === removeHash) {
        return { kind: 'remove' };
    }
    if (!hash.startsWith(ruleHashPrefix)) {
        return null;
    }
    const text = decodeURIComponent(hash.slice(ruleHashPrefix.length));
    const match = /^(\d+(?:\.\d+)?),(\d+)$/.exec(text);
    const price = Number(match?.[1]);
    const cut = Number(match?.[2]);
    if (!match || price <= 0 || cut > 100) {
        throw new PageRequestError(`網址的「${ruleHashPrefix}${text}」不是「價格,折扣」：價格要大於 0，折扣是 0–100 的整數。`);
    }
    return { kind: 'rule', limits: { price, cut } };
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
