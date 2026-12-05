import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
    fanaticalCatalogUrl,
    fanaticalConversionRateUrl,
    fanaticalPickAndMixSlug,
    fetchBundleTiers,
    formatBundleTier,
    isBundleUrl,
    parsePickAndMixTiers,
} from '../src/index';

const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
/** Read 2026-12-05: 29 live pick-and-mix bundles; Prestige Collection XL has 2 / 3 / 5 games at USD 14.99 / 21.75 / 34.99. */
const catalogJson = fixture('fanatical-catalog.json');
/** USD → TWD at 33.0548. */
const rateJson = fixture('fanatical-conversion-rate-twd.json');

const slug = 'prestige-collection-build-your-own-bundle';
const pageUrl = `https://www.fanatical.com/en/pick-and-mix/${slug}`;

describe('fanaticalPickAndMixSlug', () => {
    it('reads the slug of a pick-and-mix page, with or without a language, a query or a trailing slash', () => {
        expect(fanaticalPickAndMixSlug(pageUrl)).toBe(slug);
        expect(fanaticalPickAndMixSlug(`https://www.fanatical.com/pick-and-mix/${slug}/`)).toBe(slug);
        expect(fanaticalPickAndMixSlug(`https://fanatical.com/en/pick-and-mix/${slug}?sv1=affiliate`)).toBe(slug);
    });

    it('refuses other pages and sites', () => {
        expect(fanaticalPickAndMixSlug('https://www.fanatical.com/en/bundle/some-bundle')).toBeNull();
        expect(fanaticalPickAndMixSlug('https://www.fanatical.com/en/pick-and-mix')).toBeNull();
        expect(fanaticalPickAndMixSlug(`https://example.com/en/pick-and-mix/${slug}`)).toBeNull();
        expect(fanaticalPickAndMixSlug('not a url')).toBeNull();
    });
});

/** A catalog with the one pick-and-mix bundle `x`. */
const catalogOf = (tiers: unknown[]) => JSON.stringify({ pickandmix: [{ slug: 'x', tiers }] });

describe('parsePickAndMixTiers', () => {
    it('gives each tier as the page shows it, fewest items first', () => {
        // The page shows NT$247.91 / 239.65 / 231.38: 14.99 / 2 is rounded to 7.50 before converting.
        expect(parsePickAndMixTiers(catalogJson, slug, rateJson)).toEqual([
            { minimumItems: 2, pricePerItem: 247.91 },
            { minimumItems: 3, pricePerItem: 239.65 },
            { minimumItems: 5, pricePerItem: 231.38 },
        ]);
    });

    it('sorts tiers by their item count', () => {
        const json = catalogOf([{ quantity: 3, price: { USD: 300 } }, { quantity: 1, price: { USD: 200 } }]);
        expect(parsePickAndMixTiers(json, 'x', rateJson).map(tier => tier.minimumItems)).toEqual([1, 3]);
    });

    it('throws on a bundle the catalog lacks, e.g. one that has ended', () => {
        expect(() => parsePickAndMixTiers(catalogJson, 'ended-bundle', rateJson)).toThrow('找不到這個 bundle（可能已結束）：ended-bundle');
    });

    it('throws on a bundle without tiers or USD prices, or an unexpected rate', () => {
        expect(() => parsePickAndMixTiers(catalogOf([]), 'x', rateJson)).toThrow('沒有分級');
        expect(() => parsePickAndMixTiers(catalogOf([{ quantity: 2, price: { EUR: 1499 } }]), 'x', rateJson)).toThrow('分級看不懂');
        expect(() => parsePickAndMixTiers(catalogJson, slug, '{"from":"USD","to":"EUR","rate":0.9}')).toThrow('匯率看不懂');
    });
});

describe('fetchBundleTiers', () => {
    it('fetches the catalog and the rate for a supported page', async () => {
        const fetchText = vi.fn((url: string) => Promise.resolve(url === fanaticalConversionRateUrl ? rateJson : catalogJson));
        const tiers = await fetchBundleTiers(pageUrl, fetchText);
        expect(tiers[0]).toEqual({ minimumItems: 2, pricePerItem: 247.91 });
        expect(fetchText.mock.calls.map(([url]) => url).sort()).toEqual([
            'https://www.fanatical.com/api/all/en',
            'https://www.fanatical.com/api/payment/get-conversion-rate/TWD',
        ]);
        expect(fanaticalCatalogUrl).toBe('https://www.fanatical.com/api/all/en');
    });

    it('rejects an unsupported page without fetching', async () => {
        const fetchText = vi.fn();
        await expect(fetchBundleTiers('https://www.fanatical.com/en/bundle/x', fetchText)).rejects.toThrow('不支援');
        expect(fetchText).not.toHaveBeenCalled();
        expect(isBundleUrl('https://www.fanatical.com/en/bundle/x')).toBe(false);
        expect(isBundleUrl(pageUrl)).toBe(true);
    });
});

describe('formatBundleTier', () => {
    it('shows the item count and the price per item with cents', () => {
        expect(formatBundleTier({ minimumItems: 2, pricePerItem: 247.91 })).toBe('2+ 款，每款 NT$247.91');
        expect(formatBundleTier({ minimumItems: 5, pricePerItem: 1231.4 })).toBe('5+ 款，每款 NT$1,231.40');
    });
});
