import { type FilterPresetId, presetOf } from './presets';

/**
 * Local filter conditions for the SteamGifts list page.
 * Each condition hides the giveaways it matches; the conditions combine with OR.
 */
export interface FilterCriteria {
    /** Hide giveaways already entered, which SteamGifts marks with `is-faded`. */
    hideEntered: boolean;
    /** The preset (see presets.ts) that gives the levels' direction and how unmatched giveaways are treated. */
    preset: FilterPresetId;
    /** The want level (期待度) the preset keeps giveaways on one side of; `null` leaves it out. */
    wantLevel: number | null;
    /** The required account level the preset keeps giveaways on one side of; `null` leaves it out. */
    accountLevel: number | null;
    /**
     * `hideEntered` from before a preset that shows entered giveaways turned it off, to put back on
     * leaving that preset; `null` while no such preset is picked.
     */
    hideEnteredBefore: boolean | null;
    /** Hide giveaways that require a SteamGifts account level, e.g. `Level 2+`. */
    hideLevelRestricted: boolean;
    /** Hide region-restricted giveaways. */
    hideRegionRestricted: boolean;
}

export const defaultFilterCriteria: FilterCriteria = {
    hideEntered: false,
    preset: 'none',
    wantLevel: null,
    accountLevel: null,
    hideEnteredBefore: null,
    hideLevelRestricted: false,
    hideRegionRestricted: false,
};

/**
 * The criteria after picking `preset`: its two levels start at the preset's, and `hideEntered`
 * is turned off for a preset that shows entered giveaways, or put back on leaving one if it was
 * on before and is still off.
 */
export function pickPreset(criteria: FilterCriteria, preset: FilterPresetId): FilterCriteria {
    if (preset === criteria.preset) {
        return criteria;
    }
    const picked = presetOf(preset);
    let { hideEntered, hideEnteredBefore } = criteria;
    if (hideEnteredBefore !== null && !picked.showsEntered) {
        hideEntered = hideEntered || hideEnteredBefore;
        hideEnteredBefore = null;
    } else if (hideEnteredBefore === null && picked.showsEntered) {
        hideEnteredBefore = hideEntered;
        hideEntered = false;
    }
    return {
        ...criteria,
        hideEntered,
        preset: picked.id,
        wantLevel: picked.wantLevel,
        accountLevel: picked.accountLevel,
        hideEnteredBefore,
    };
}

/**
 * Reads criteria saved by an earlier version or edited by hand.
 * Each field with a wrong type falls back to its default, so a bad value never throws.
 * Criteria saved before the presets, with no preset, read as no preset.
 */
export function parseFilterCriteria(raw: unknown): FilterCriteria {
    if (typeof raw !== 'object' || raw === null) {
        return { ...defaultFilterCriteria };
    }
    const stored = raw as Partial<Record<keyof FilterCriteria, unknown>>;
    const flag = (value: unknown, fallback: boolean): boolean => (typeof value === 'boolean' ? value : fallback);
    const level = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);
    const preset = presetOf(typeof stored.preset === 'string' ? stored.preset : defaultFilterCriteria.preset);
    const filtersLevels = preset.bound !== null;
    return {
        hideEntered: flag(stored.hideEntered, defaultFilterCriteria.hideEntered),
        preset: preset.id,
        wantLevel: filtersLevels ? level(stored.wantLevel) : null,
        accountLevel: filtersLevels ? level(stored.accountLevel) : null,
        hideEnteredBefore: preset.showsEntered && typeof stored.hideEnteredBefore === 'boolean' ? stored.hideEnteredBefore : null,
        hideLevelRestricted: flag(stored.hideLevelRestricted, defaultFilterCriteria.hideLevelRestricted),
        hideRegionRestricted: flag(stored.hideRegionRestricted, defaultFilterCriteria.hideRegionRestricted),
    };
}
