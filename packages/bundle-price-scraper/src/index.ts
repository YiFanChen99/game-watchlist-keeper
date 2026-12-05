import type { FetchText } from '@watchlist/core';

import { fanaticalPickAndMixSlug, fetchPickAndMixTiers } from './fanatical';
import type { BundleTiers } from './tier';

export { formatBundleTier, type BundleTier, type BundleTiers } from './tier';
export {
    fanaticalConversionRateUrl,
    fanaticalPickAndMixSlug,
    fanaticalPickAndMixUrl,
    parsePickAndMixTiers,
} from './fanatical';

/**
 * Hosts whose bundle pages may be supported, for a caller to pick candidate links cheaply
 * (e.g. `a[href*="fanatical.com"]`) before asking `isBundleUrl`.
 */
export const bundleStoreHosts: readonly string[] = ['fanatical.com'];

/** Whether `fetchBundleTiers` can read the bundle page at `url`. */
export function isBundleUrl(url: string): boolean {
    return fanaticalPickAndMixSlug(url) !== null;
}

/** The tiers of the bundle page at `url`, fewest items first; rejects for a URL `isBundleUrl` refuses. */
export function fetchBundleTiers(url: string, fetchText: FetchText): Promise<BundleTiers> {
    const slug = fanaticalPickAndMixSlug(url);
    if (slug === null) {
        return Promise.reject(new Error(`不支援的 bundle 網址：${url}`));
    }
    return fetchPickAndMixTiers(slug, fetchText);
}
