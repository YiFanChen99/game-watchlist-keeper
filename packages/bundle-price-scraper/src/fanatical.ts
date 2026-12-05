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

/** The API the pick-and-mix page reads its bundle from. */
export function fanaticalPickAndMixUrl(slug: string): string {
    return `${fanaticalOrigin}/api/pick-and-mix/${encodeURIComponent(slug)}/en`;
}

/** The API the page reads its USD to `displayCurrency` rate from. */
export const fanaticalConversionRateUrl = `${fanaticalOrigin}/api/payment/get-conversion-rate/${displayCurrency}`;

/** The subset of the pick-and-mix response that is read. */
interface PickAndMixResponse {
    /** `price` is the whole tier's price in cents, per currency; there is none in TWD. */
    tiers?: { quantity: number; price: Record<string, number | undefined> }[];
}

interface ConversionRateResponse {
    from?: string;
    to?: string;
    rate?: number;
}

/**
 * The tiers as the page shows them: each tier's USD price split per item and rounded to cents,
 * then converted and rounded to cents again (2 for USD 14.99 → 7.50 × 33.0548 → NT$247.91).
 *
 * @param bundleJson Body of `fanaticalPickAndMixUrl`.
 * @param rateJson Body of `fanaticalConversionRateUrl`.
 */
export function parsePickAndMixTiers(bundleJson: string, rateJson: string): BundleTiers {
    const { from, to, rate } = JSON.parse(rateJson) as ConversionRateResponse;
    if (from !== 'USD' || to !== displayCurrency || typeof rate !== 'number' || !(rate > 0)) {
        throw new Error(`Fanatical 的匯率看不懂：${rateJson}`);
    }
    const tiers = (JSON.parse(bundleJson) as PickAndMixResponse).tiers ?? [];
    const parsed = tiers.map(({ quantity, price }): BundleTier => {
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

/** Fetch a pick-and-mix bundle and the rate at once, and parse them with `parsePickAndMixTiers`. */
export async function fetchPickAndMixTiers(slug: string, fetchText: FetchText): Promise<BundleTiers> {
    const [bundleJson, rateJson] = await Promise.all([
        fetchText(fanaticalPickAndMixUrl(slug)),
        fetchText(fanaticalConversionRateUrl),
    ]);
    return parsePickAndMixTiers(bundleJson, rateJson);
}
