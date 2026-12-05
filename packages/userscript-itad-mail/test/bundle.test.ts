import type { BundleTiers } from '@watchlist/bundle-price-scraper';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { findGames } from '../src/annotator';
import { annotateBundle, createBundleLookup, findBundles, storeUrlOf, type BundleLookup, type MailBundle } from '../src/bundle';
import { loadBundleMail, loadSpecialsMail } from './fixtures';

const pageUrl = 'https://www.fanatical.com/en/pick-and-mix/prestige-collection-build-your-own-bundle';

const tiers: BundleTiers = [
    { minimumItems: 2, pricePerItem: 247.91 },
    { minimumItems: 3, pricePerItem: 239.65 },
];

beforeEach(() => {
    document.body.innerHTML = loadBundleMail();
});

afterEach(() => {
    vi.restoreAllMocks();
});

function findBundle(): MailBundle {
    const [bundle] = findBundles(document);
    if (!bundle) {
        throw new Error('no bundle');
    }
    return bundle;
}

describe('storeUrlOf', () => {
    it("unwraps Awin's affiliate redirect without following it", () => {
        expect(storeUrlOf(`https://www.awin1.com/cread.php?awinmid=118821&awinaffid=235265&ued=${encodeURIComponent(pageUrl)}`)).toBe(pageUrl);
    });

    it('keeps any other link', () => {
        expect(storeUrlOf(pageUrl)).toBe(pageUrl);
        expect(storeUrlOf('https://www.awin1.com/cread.php?awinmid=1')).toBe('https://www.awin1.com/cread.php?awinmid=1');
    });
});

describe('findBundles', () => {
    it("finds the mail's bundle link with its store page", () => {
        const bundles = findBundles(document);
        expect(bundles).toHaveLength(1);
        expect(bundles[0]?.url).toBe(pageUrl);
        expect(bundles[0]?.link.textContent).toContain('Build Your Own Prestige Collection');
    });

    it("still finds the mail's games", () => {
        const games = findGames(document);
        expect(games).toHaveLength(30);
        expect(games.filter(game => game.mark).map(game => game.link.textContent)).toEqual(['Mole', 'Windswept', 'KARMA: The Dark World']);
    });

    it('skips a bundle once annotated', async () => {
        await annotateBundle(findBundle(), () => Promise.resolve(tiers));
        expect(findBundles(document)).toEqual([]);
    });

    it('skips the bundle link of a mail from anyone else', () => {
        document.querySelector('.gD')?.setAttribute('email', 'friend@example.com');
        expect(findBundles(document)).toEqual([]);
    });

    it('skips a bundle of a store or kind not supported, e.g. Humble Bundle or a Fanatical tiered bundle', () => {
        document.body.innerHTML = loadSpecialsMail();
        expect(findBundles(document)).toEqual([]);
        document.body.innerHTML = loadBundleMail();
        const link = findBundle().link;
        link.href = 'https://www.fanatical.com/en/bundle/some-bundle';
        link.removeAttribute('data-ekko-itad');
        expect(findBundles(document)).toEqual([]);
    });
});

describe('annotateBundle', () => {
    /** Starts annotating the mail's bundle: the annotation right after its link, and the promise of the read. */
    const annotateWith = (lookup: BundleLookup) => {
        const bundle = findBundle();
        const done = annotateBundle(bundle, lookup);
        return { annotation: bundle.link.nextElementSibling, done };
    };

    it("shows the cheapest tier's price per item right after the link", async () => {
        const lookup = vi.fn<BundleLookup>(() => Promise.resolve(tiers));
        const { annotation, done } = annotateWith(lookup);
        expect(annotation?.textContent).toBe(' (讀取 bundle…)');
        await done;
        expect(annotation?.textContent).toBe(' (2+ 款，每款 NT$247.91)');
        expect(lookup).toHaveBeenCalledWith(pageUrl);
    });

    it('shows a failed read, with the error as its title', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        const { annotation, done } = annotateWith(() => Promise.reject(new Error('Failed to GET …: 403')));
        await done;
        expect(annotation?.textContent).toBe(' (讀取失敗)');
        expect(annotation instanceof HTMLElement ? annotation.title : '').toBe('Failed to GET …: 403');
    });
});

describe('createBundleLookup', () => {
    const catalogJson = JSON.stringify({ pickandmix: [{ slug: 'prestige-collection-build-your-own-bundle', tiers: [{ quantity: 2, price: { USD: 1499 } }] }] });
    const rateJson = JSON.stringify({ from: 'USD', to: 'TWD', rate: 33.0548 });
    const respond = (url: string) => Promise.resolve(url.includes('conversion-rate') ? rateJson : catalogJson);

    it('reads each bundle page once', async () => {
        const fetchText = vi.fn(respond);
        const lookup = createBundleLookup(fetchText);
        expect(await lookup(pageUrl)).toEqual([{ minimumItems: 2, pricePerItem: 247.91 }]);
        await lookup(pageUrl);
        expect(fetchText).toHaveBeenCalledTimes(2);
    });

    it('reads a bundle page again after a failed read', async () => {
        const fetchText = vi.fn(respond).mockRejectedValueOnce(new Error('403'));
        const lookup = createBundleLookup(fetchText);
        await expect(lookup(pageUrl)).rejects.toThrow('403');
        expect(await lookup(pageUrl)).toHaveLength(1);
    });
});
