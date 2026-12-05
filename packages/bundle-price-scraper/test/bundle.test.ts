import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { describe, expect, it, vi } from 'vitest';

import {
    fanaticalConversionRateUrl,
    fanaticalPickAndMixSlug,
    fanaticalPickAndMixUrl,
    fetchBundleTiers,
    formatBundleTier,
    isBundleUrl,
    parsePickAndMixTiers,
} from '../src/index';

/** Read 2026-12-05 in the browser: Prestige Collection XL, 2 / 3 / 5 games at USD 14.99 / 21.75 / 34.99. */
const fixture = (name: string) => readFileSync(join(import.meta.dirname, 'fixtures', name), 'utf8');
const bundleJson = fixture('fanatical-pick-and-mix.json');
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

describe('parsePickAndMixTiers', () => {
    it('gives each tier as the page shows it, fewest items first', () => {
        // The page shows NT$247.91 / 239.65 / 231.38: 14.99 / 2 is rounded to 7.50 before converting.
        expect(parsePickAndMixTiers(bundleJson, rateJson)).toEqual([
            { minimumItems: 2, pricePerItem: 247.91 },
            { minimumItems: 3, pricePerItem: 239.65 },
            { minimumItems: 5, pricePerItem: 231.38 },
        ]);
    });

    it('sorts tiers by their item count', () => {
        const json = JSON.stringify({ tiers: [{ quantity: 3, price: { USD: 300 } }, { quantity: 1, price: { USD: 200 } }] });
        expect(parsePickAndMixTiers(json, rateJson).map(tier => tier.minimumItems)).toEqual([1, 3]);
    });

    it('throws on a bundle without tiers or USD prices, or an unexpected rate', () => {
        expect(() => parsePickAndMixTiers('{"tiers":[]}', rateJson)).toThrow('沒有分級');
        expect(() => parsePickAndMixTiers('{"tiers":[{"quantity":2,"price":{"EUR":1499}}]}', rateJson)).toThrow('分級看不懂');
        expect(() => parsePickAndMixTiers(bundleJson, '{"from":"USD","to":"EUR","rate":0.9}')).toThrow('匯率看不懂');
    });
});

describe('fetchBundleTiers', () => {
    it('fetches the bundle and the rate of a supported page', async () => {
        const fetchText = vi.fn((url: string) => Promise.resolve(url === fanaticalConversionRateUrl ? rateJson : bundleJson));
        const tiers = await fetchBundleTiers(pageUrl, fetchText);
        expect(tiers[0]).toEqual({ minimumItems: 2, pricePerItem: 247.91 });
        expect(fetchText.mock.calls.map(([url]) => url).sort()).toEqual([
            'https://www.fanatical.com/api/payment/get-conversion-rate/TWD',
            fanaticalPickAndMixUrl(slug),
        ].sort());
        expect(fanaticalPickAndMixUrl(slug)).toBe(`https://www.fanatical.com/api/pick-and-mix/${slug}/en`);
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
