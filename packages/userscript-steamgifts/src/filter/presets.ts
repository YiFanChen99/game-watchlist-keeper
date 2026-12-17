/**
 * The list filter's presets, picked in the panel's first select. Each one gives the direction
 * of the want level (期待度) and account level conditions, the levels its two selects start at,
 * and how it treats giveaways not matched to the sheet. Change the presets here.
 */
export interface FilterPreset {
    readonly id: FilterPresetId;
    /** The text of the preset's option. */
    readonly label: string;
    /** What the preset keeps, one line of the preset select's tooltip. */
    readonly description: string;
    /** `atLeast` keeps giveaways at the picked levels and above, `atMost` those at them and below. */
    readonly bound: LevelBound;
    /** The want level the preset starts at; `null` (`—`) leaves the want level out. */
    readonly wantLevel: number | null;
    /** The required account level the preset starts at; `null` (`—`) leaves the account level out. */
    readonly accountLevel: number | null;
    /** With a want level: keep giveaways not matched to the sheet. */
    readonly keepUnmatched: boolean;
    /**
     * Turn 隱藏已入 off while the preset is picked, e.g. to leave entered giveaways. Leaving the
     * preset turns it back on if it was on before and is still off.
     */
    readonly showsEntered: boolean;
}

export type FilterPresetId = 'none' | 'high' | 'middle' | 'low' | 'withdraw';

export type LevelBound = 'atLeast' | 'atMost';

/** The want levels offered, as `W1`–`W5`. */
export const wantLevels: readonly number[] = [1, 2, 3, 4, 5];

/** The account levels offered, as `Lv1`–`Lv5`. */
export const accountLevels: readonly number[] = [1, 2, 3, 4, 5];

/**
 * For `atLeast` with both levels set: how many account levels each want level above the picked one
 * counts as, so a game wanted more may have more entrants, e.g. W2 Lv1 also keeps W3 and up without a
 * level. 2, as Lv2 leaves about half the entrants (see effectiveLevel.ts): one want level more is worth
 * competing with about twice as many.
 */
export const accountLevelsPerWantLevel = 2;

/** `—`, which starts without levels, so it filters nothing until one is picked by hand. */
const noPreset: FilterPreset = {
    id: 'none', label: '—', description: '不帶條件，自選時只留條件以上的',
    bound: 'atLeast', wantLevel: null, accountLevel: null, keepUnmatched: true, showsEntered: false,
};

/**
 * The presets, in the order of their options. The two conditions combine with AND: a giveaway must
 * pass both to stay, the account level with what its want level adds (`accountLevelsPerWantLevel`).
 */
export const filterPresets: readonly FilterPreset[] = [
    noPreset,
    {
        id: 'high', label: '高', description: '只留條件以上的，對不到 Sheet 的也藏',
        bound: 'atLeast', wantLevel: 4, accountLevel: null, keepUnmatched: false, showsEntered: false,
    },
    {
        id: 'middle', label: '中', description: '只留條件以上的',
        bound: 'atLeast', wantLevel: 3, accountLevel: 2, keepUnmatched: true, showsEntered: false,
    },
    {
        id: 'low', label: '低', description: '只留條件以上的',
        bound: 'atLeast', wantLevel: 2, accountLevel: 1, keepUnmatched: true, showsEntered: false,
    },
    {
        id: 'withdraw', label: '退', description: '只留條件以下的，暫時顯示已入',
        bound: 'atMost', wantLevel: 2, accountLevel: 2, keepUnmatched: true, showsEntered: true,
    },
];

/** The preset with this id; the `none` preset for an id no preset has. */
export function presetOf(id: string): FilterPreset {
    return filterPresets.find(preset => preset.id === id) ?? noPreset;
}
