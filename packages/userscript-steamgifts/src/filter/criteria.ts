/**
 * Local filter conditions for the SteamGifts list page.
 * Each condition hides the giveaways it matches; the conditions combine with OR.
 */
export interface FilterCriteria {
    /** Hide giveaways already entered, which SteamGifts marks with `is-faded`. */
    hideEntered: boolean;
    /** Hide giveaways whose wishlist level (期待度) is below this; `null` turns the condition off. */
    minimumWantLevel: number | null;
    /** With `minimumWantLevel` set: keep giveaways that are not matched to the sheet. */
    keepUnmatched: boolean;
    /** Hide giveaways that require a SteamGifts account level, e.g. `Level 2+`. */
    hideLevelRestricted: boolean;
    /** Hide region-restricted giveaways. */
    hideRegionRestricted: boolean;
}

export const defaultFilterCriteria: FilterCriteria = {
    hideEntered: false,
    minimumWantLevel: null,
    keepUnmatched: true,
    hideLevelRestricted: false,
    hideRegionRestricted: false,
};

/**
 * Reads criteria saved by an earlier version or edited by hand.
 * Each field with a wrong type falls back to its default, so a bad value never throws.
 */
export function parseFilterCriteria(raw: unknown): FilterCriteria {
    if (typeof raw !== 'object' || raw === null) {
        return { ...defaultFilterCriteria };
    }
    const stored = raw as Partial<Record<keyof FilterCriteria, unknown>>;
    const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);
    const level = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
    return {
        hideEntered: flag(stored.hideEntered, defaultFilterCriteria.hideEntered),
        minimumWantLevel: level(stored.minimumWantLevel),
        keepUnmatched: flag(stored.keepUnmatched, defaultFilterCriteria.keepUnmatched),
        hideLevelRestricted: flag(stored.hideLevelRestricted, defaultFilterCriteria.hideLevelRestricted),
        hideRegionRestricted: flag(stored.hideRegionRestricted, defaultFilterCriteria.hideRegionRestricted),
    };
}
