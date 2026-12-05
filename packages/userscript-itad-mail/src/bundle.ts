import {
    bundleStoreHosts,
    fetchBundleTiers,
    formatBundleTier,
    isBundleUrl,
    type BundleTiers,
} from '@watchlist/bundle-price-scraper';
import type { FetchText } from '@watchlist/core';

import { createAnnotation, doneAttribute, mailSender } from './mail';

/** ITAD wraps a Fanatical link in Awin's affiliate redirect, the store URL in its `ued` parameter. */
const affiliateRedirect = { host: /(^|\.)awin1\.com$/i, parameter: 'ued' };

/** The store URL a mail link goes to: unwrapped from ITAD's affiliate redirect, without following it. */
export function storeUrlOf(href: string): string {
    try {
        const url = new URL(href);
        if (affiliateRedirect.host.test(url.hostname)) {
            return url.searchParams.get(affiliateRedirect.parameter) ?? href;
        }
    } catch {
        // Not an absolute URL: no redirect to unwrap.
    }
    return href;
}

/** A bundle in an ITAD mail: its link, and the store page it goes to. */
export interface MailBundle {
    link: HTMLAnchorElement;
    url: string;
}

/**
 * The bundles under `root` not annotated yet, in mails ITAD sent: links to a store's bundle page
 * that `@watchlist/bundle-price-scraper` can read. Other candidate links are marked so a rescan skips
 * them; `findGames` already warns about links without a sender.
 */
export function findBundles(root: ParentNode): MailBundle[] {
    const selector = bundleStoreHosts.map(host => `a[href*="${host}"]:not([${doneAttribute}])`).join(', ');
    const bundles: MailBundle[] = [];
    for (const link of root.querySelectorAll<HTMLAnchorElement>(selector)) {
        const url = storeUrlOf(link.href);
        if (mailSender(link) !== 'itad' || !isBundleUrl(url)) {
            link.setAttribute(doneAttribute, '');
            continue;
        }
        bundles.push({ link, url });
    }
    return bundles;
}

/** A bundle page's tiers, fewest items first. */
export type BundleLookup = (url: string) => Promise<BundleTiers>;

/** Reads each bundle page once per page load; a failed read is tried again next time. */
export function createBundleLookup(fetchText: FetchText): BundleLookup {
    const bundles = new Map<string, Promise<BundleTiers>>();
    return url => {
        let tiers = bundles.get(url);
        if (!tiers) {
            tiers = fetchBundleTiers(url, fetchText);
            tiers.catch(() => bundles.delete(url));
            bundles.set(url, tiers);
        }
        return tiers;
    };
}

/** Put the bundle's cheapest tier after its link, e.g. `Fanatical (2+ 款，每款 NT$247.91)`. */
export async function annotateBundle({ link, url }: MailBundle, lookup: BundleLookup): Promise<void> {
    link.setAttribute(doneAttribute, '');
    const show = createAnnotation(link);
    show('讀取 bundle…');
    try {
        const [cheapest] = await lookup(url);
        show(formatBundleTier(cheapest));
    } catch (error) {
        console.error('ITAD Mail Annotator:', error);
        show('讀取失敗', error instanceof Error ? error.message : String(error));
    }
}
