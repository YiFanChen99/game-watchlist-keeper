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
}

export const defaultFilterCriteria: FilterCriteria = {
    hideEntered: false,
    preset: 'none',
    wantLevel: null,
    accountLevel: null,
    hideEnteredBefore: null,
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

/** Back to the `—` preset without levels, also from levels picked by hand at `—`. */
export function clearPreset(criteria: FilterCriteria): FilterCriteria {
    return { ...pickPreset(criteria, 'none'), wantLevel: null, accountLevel: null };
}
