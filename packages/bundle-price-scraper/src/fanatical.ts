import type { FetchText } from '@watchlist/core';

import type { BundleTier, BundleTiers } from './tier';

const fanaticalOrigin = 'https://www.fanatical.com';

/**
 * Prices are given in this currency. A visitor's choice lives in Fanatical's own localStorage
 * (`displayCurrency`), out of reach of a script on another site.
 */
const displayCurrency = 'TWD';

/** `/en/pick-and-mix/<slug>`; the language segment is optional. */
const pickAndMixPath = /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/)?pick-and-mix\/([^/]+)\/?$/i;

/** The slug of a Fanatical pick-and-mix (build your own) bundle page; null for any other URL. */
export function fanaticalPickAndMixSlug(url: string): string | null {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return null;
    }
    if (!/^(?:www\.)?fanatical\.com$/i.test(parsed.hostname)) {
        return null;
    }
    return pickAndMixPath.exec(parsed.pathname)?.[1] ?? null;
}

/**
 * The catalog every page reads, live pick-and-mix bundles and their tiers included. The bundle's
 * own `/api/pick-and-mix/<slug>/en` answers 403 to any request not from Fanatical's pages.
 */
export const fanaticalCatalogUrl = `${fanaticalOrigin}/api/all/en`;

/** The API the page reads its USD to `displayCurrency` rate from. */
export const fanaticalConversionRateUrl = `${fanaticalOrigin}/api/payment/get-conversion-rate/${displayCurrency}`;

/** The subset of the catalog response that is read. */
interface CatalogResponse {
    pickandmix?: {
        slug: string;
        /** `price` is the whole tier's price in cents, per currency; there is none in TWD. */
        tiers?: { quantity: number; price: Record<string, number | undefined> }[];
    }[];
}

interface ConversionRateResponse {
    from?: string;
    to?: string;
    rate?: number;
}

/**
 * The tiers of the pick-and-mix bundle `slug` as its page shows them: each tier's USD price split
 * per item and rounded to cents, then converted and rounded to cents again
 * (2 for USD 14.99 → 7.50 × 33.0548 → NT$247.91).
 *
 * @param catalogJson Body of `fanaticalCatalogUrl`.
 * @param rateJson Body of `fanaticalConversionRateUrl`.
 */
export function parsePickAndMixTiers(catalogJson: string, slug: string, rateJson: string): BundleTiers {
    const { from, to, rate } = JSON.parse(rateJson) as ConversionRateResponse;
    if (from !== 'USD' || to !== displayCurrency || typeof rate !== 'number' || !(rate > 0)) {
        throw new Error(`Fanatical 的匯率看不懂：${rateJson}`);
    }
    const bundle = (JSON.parse(catalogJson) as CatalogResponse).pickandmix?.find(entry => entry.slug === slug);
    if (!bundle) {
        throw new Error(`Fanatical 找不到這個 bundle（可能已結束）：${slug}`);
    }
    const parsed = (bundle.tiers ?? []).map(({ quantity, price }): BundleTier => {
        const totalCents = price.USD;
        if (typeof totalCents !== 'number' || !(quantity > 0)) {
            throw new Error(`Fanatical 的 bundle 分級看不懂：${JSON.stringify({ quantity, price })}`);
        }
        const perItemCents = Math.round(totalCents / quantity);
        return { minimumItems: quantity, pricePerItem: Math.round(perItemCents * rate) / 100 };
    }).sort((a, b) => a.minimumItems - b.minimumItems);
    const [first, ...rest] = parsed;
    if (!first) {
        throw new Error('Fanatical 的 bundle 沒有分級');
    }
    return [first, ...rest];
}

/** Fetch the catalog and the rate at once, and parse them with `parsePickAndMixTiers`. */
export async function fetchPickAndMixTiers(slug: string, fetchText: FetchText): Promise<BundleTiers> {
    const [catalogJson, rateJson] = await Promise.all([
        fetchText(fanaticalCatalogUrl),
        fetchText(fanaticalConversionRateUrl),
    ]);
    return parsePickAndMixTiers(catalogJson, slug, rateJson);
}
