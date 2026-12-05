/** One tier of a bundle: buy at least `minimumItems` items, each at `pricePerItem`. */
export interface BundleTier {
    minimumItems: number;
    /** In TWD, rounded to cents as the store's page shows it. */
    pricePerItem: number;
}

/** A bundle's tiers, fewest items (the cheapest tier to buy) first; never empty. */
export type BundleTiers = [BundleTier, ...BundleTier[]];

/** e.g. `2+ 款，每款 NT$247.91`, as the store's page shows the tier. */
export function formatBundleTier({ minimumItems, pricePerItem }: BundleTier): string {
    const price = pricePerItem.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    return `${minimumItems}+ 款，每款 NT$${price}`;
}
