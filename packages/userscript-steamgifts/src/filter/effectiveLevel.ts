import type { GiveawayRow } from '../page/giveawayRows';

/**
 * The level the filter's Lv select compares. A required account level, a short time to enter and a
 * region restriction each leave only a share of the entrants, so the shares are multiplied, and the
 * level that alone leaves the closest share is the giveaway's effective level.
 *
 * The shares and levels below come from ACTIVE-USERS.md. Change them here.
 */

/**
 * The percentage of entrants a required account level leaves, by level from 0. Lv1–Lv5 are measured
 * on ended giveaways of the same games; Lv6 and up are the shares of active users.
 */
export const entrantShares: readonly number[] = [100, 75, 49, 44, 38, 27, 17, 10, 5, 3, 1.5];

/** Values up to `max` leave the share that `level` leaves. */
export interface AdjustmentBound {
    readonly max: number;
    readonly level: number;
}

/** By the minutes a giveaway is open in all, from the shortest up; a longer one is not adjusted. */
export const durationLevels: readonly AdjustmentBound[] = [
    { max: 70, level: 5 },
    { max: 3 * 60, level: 3 },
    { max: 12 * 60, level: 1 },
];

/** By the number of regions a giveaway is open to, from the narrowest up; a wider one is not adjusted. */
export const regionLevels: readonly AdjustmentBound[] = [
    { max: 3, level: 7 },
    { max: 30, level: 5 },
    { max: 90, level: 3 },
    { max: 240, level: 1 },
];

export interface EffectiveLevel {
    readonly level: number;
    /** How the level came about, for a tooltip, e.g. `Lv1 75% × 3 小時內 44% = 33%`; the closest level is on a second line. */
    readonly explanation: string;
}

/**
 * The effective level of a giveaway; its required level when nothing adjusts it. A region count or
 * duration that is unknown (e.g. not read yet) adjusts nothing.
 */
export function effectiveLevelOf(row: Pick<GiveawayRow, 'accountLevel' | 'durationMinutes' | 'regionCount'>): EffectiveLevel {
    const factors: { label: string; share: number }[] = [];
    if (row.accountLevel > 0) {
        factors.push({ label: `Lv${row.accountLevel}`, share: shareOf(row.accountLevel) });
    }
    const duration = boundOf(durationLevels, row.durationMinutes);
    if (duration) {
        factors.push({ label: durationLabel(duration.max), share: shareOf(duration.level) });
    }
    const region = boundOf(regionLevels, row.regionCount);
    if (region) {
        factors.push({ label: `開放 ${row.regionCount} 區`, share: shareOf(region.level) });
    }

    const share = factors.reduce((product, factor) => product * factor.share / 100, 100);
    const level = closestLevel(share);
    const product = factors.map(factor => `${factor.label} ${factor.share}%`).join(' × ');
    return {
        level,
        explanation: `${product}${factors.length > 1 ? ` = ${formatShare(share)}%` : ''}\n最接近 Lv${level}（${shareOf(level)}%）`,
    };
}

/**
 * The narrowest bound the value is within. No value, or 0 and below (a region page without results,
 * which should not happen to a giveaway the user can see), is within none.
 */
function boundOf(bounds: readonly AdjustmentBound[], value: number | null): AdjustmentBound | undefined {
    return value === null || value <= 0 ? undefined : bounds.find(bound => value <= bound.max);
}

/** A level above the table leaves what its last level leaves. */
function shareOf(level: number): number {
    return entrantShares[Math.min(level, entrantShares.length - 1)] ?? 100;
}

function closestLevel(share: number): number {
    let closest = 0;
    entrantShares.forEach((candidate, level) => {
        if (Math.abs(candidate - share) < Math.abs(shareOf(closest) - share)) {
            closest = level;
        }
    });
    return closest;
}

function durationLabel(minutes: number): string {
    return minutes % 60 === 0 ? `${minutes / 60} 小時內` : `${minutes} 分內`;
}

/** Whole percents, with one decimal below 10. */
function formatShare(share: number): string {
    return String(share < 10 ? Math.round(share * 10) / 10 : Math.round(share));
}
