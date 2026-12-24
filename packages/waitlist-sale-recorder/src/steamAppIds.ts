import type { FetchText } from '@watchlist/core';
import { itadSteamShopId } from '@watchlist/steam-info-scraper';

/**
 * POST a JSON array of ITAD game ids here, with `itadApiKeyHeaders`, for each game's Steam ids
 * (`parseSteamIds`).
 */
export const itadSteamIdsUrl = `https://api.isthereanydeal.com/lookup/shop/${itadSteamShopId}/id/v1`;

/** The Steam ids ITAD tracks a game by. */
export interface SteamIds {
    /**
     * In ITAD's order. A game can have several: Wander Hero has its delisted store page
     * (1741400) first, then the current one (3101770).
     */
    appIds: number[];
    /** A package, for a game ITAD tracks only by one, e.g. 长梦 (`sub/746169`). */
    subId: number | null;
}

function idsOf(steamIds: readonly string[] | null, prefix: 'app/' | 'sub/'): number[] {
    return (steamIds ?? []).filter(steamId => steamId.startsWith(prefix)).map(steamId => Number(steamId.slice(prefix.length)));
}

/**
 * @param json Body of `itadSteamIdsUrl`: ITAD game id → Steam ids such as `app/751780`,
 *   `sub/220956`, or `null` for a game Steam does not sell.
 * @returns ITAD game id → its app ids and first package id.
 */
export function parseSteamIds(json: string): Map<string, SteamIds> {
    const data = JSON.parse(json) as Record<string, string[] | null>;
    return new Map(Object.entries(data).map(([itadId, steamIds]) => [itadId, {
        appIds: idsOf(steamIds, 'app/'),
        subId: idsOf(steamIds, 'sub/')[0] ?? null,
    }]));
}

/** Steam's details of package `subId`, with the apps it holds (`parsePackageAppId`). */
export function steamPackageUrl(subId: number): string {
    return `https://store.steampowered.com/api/packagedetails?packageids=${subId}`;
}

/** The subset of the `packagedetails` response that is read. */
type PackageDetailsResponse = Record<string, { success: boolean; data?: { apps?: { id: number }[] } } | undefined>;

/**
 * @param json Body of `steamPackageUrl(subId)`.
 * @returns The package's first app; `null` when Steam does not know the package or it holds none.
 */
export function parsePackageAppId(json: string, subId: number): number | null {
    const details = (JSON.parse(json) as PackageDetailsResponse)[String(subId)];
    return details?.success ? (details.data?.apps?.[0]?.id ?? null) : null;
}

/**
 * ITAD game id → its Steam app ids, in ITAD's order. A game ITAD tracks only by a package gets the
 * package's first app, one Steam request per such game; games without either are left out.
 */
export async function resolveSteamAppIds(steamIds: ReadonlyMap<string, SteamIds>, fetchText: FetchText): Promise<Map<string, number[]>> {
    const resolved = new Map<string, number[]>();
    for (const [itadId, { appIds, subId }] of steamIds) {
        if (appIds.length > 0) {
            resolved.set(itadId, appIds);
            continue;
        }
        const packageApp = subId === null ? null : parsePackageAppId(await fetchText(steamPackageUrl(subId)), subId);
        if (packageApp !== null) {
            resolved.set(itadId, [packageApp]);
        }
    }
    return resolved;
}
