import type { NotifiedDeal } from './notification';

/** The shop whose cut is recorded first, as the notification names it. */
export const steamShopName = 'Steam';

/** Between the records of 特賣, and between the cuts of one record. */
const separator = ', ';

/**
 * What one notification adds to 特賣: Steam's cut, then the cut of the cheapest other shop
 * with a `!` prefix, e.g. `90, !92`. Without a Steam deal only the other one, e.g. `!66`.
 * Among other shops with the same price, the first listed wins; a price that cannot be read
 * counts as the most expensive.
 *
 * @returns `null` when there is no deal.
 */
export function formatSaleCuts(deals: readonly NotifiedDeal[]): string | null {
    const steam = deals.find(deal => deal.shop === steamShopName);
    let cheapestOther: NotifiedDeal | undefined;
    for (const deal of deals) {
        if (deal.shop === steamShopName) {
            continue;
        }
        if (!cheapestOther || (deal.price ?? Infinity) < (cheapestOther.price ?? Infinity)) {
            cheapestOther = deal;
        }
    }
    const parts = [steam && String(steam.cut), cheapestOther && `!${cheapestOther.cut}`].filter(part => part !== undefined);
    return parts.length > 0 ? parts.join(separator) : null;
}

/** `cell`'s value with `addition` appended, e.g. `60` + `90, !92` → `60, 90, !92`. */
export function appendSaleCuts(cell: string | number | undefined, addition: string): string {
    const text = String(cell ?? '').trim();
    return text ? `${text}${separator}${addition}` : addition;
}
