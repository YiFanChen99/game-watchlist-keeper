import { defaultFilterCriteria, type FilterCriteria, pickPreset } from './criteria';
import { accountLevels, presetOf, wantLevels } from './presets';

/** The Tampermonkey storage key of what the list filter remembers: `{ hideEntered, preset, wantLevel, accountLevel }`. */
const filterCriteriaKey = 'filterCriteria';

/**
 * The conditions a page starts with: the saved 隱藏已入, then the saved preset as if just picked, so
 * 退 turns 隱藏已入 off, then the saved levels. A level that is missing or malformed starts at the
 * preset's, and any other such field at its default.
 */
export function loadFilterCriteria(): FilterCriteria {
    const value = GM_getValue<unknown>(filterCriteriaKey, undefined);
    const saved = (typeof value === 'object' && value !== null ? value : {}) as Partial<Record<keyof FilterCriteria, unknown>>;
    const picked = pickPreset(
        { ...defaultFilterCriteria, hideEntered: saved.hideEntered === true },
        presetOf(typeof saved.preset === 'string' ? saved.preset : defaultFilterCriteria.preset).id,
    );
    return {
        ...picked,
        wantLevel: savedLevel(saved.wantLevel, wantLevels, picked.wantLevel),
        accountLevel: savedLevel(saved.accountLevel, accountLevels, picked.accountLevel),
    };
}

/**
 * Saves 隱藏已入, the preset and its levels. 隱藏已入 is saved as it would be on leaving the preset,
 * so 退 turning it off for a while is still undone on leaving 退 on a later page.
 */
export function saveFilterCriteria(criteria: FilterCriteria): void {
    const { preset, wantLevel, accountLevel } = criteria;
    GM_setValue(filterCriteriaKey, { hideEntered: pickPreset(criteria, 'none').hideEntered, preset, wantLevel, accountLevel });
}

/** `saved` if its select offers it, `null` (`—`) included; otherwise `fallback`. */
function savedLevel(saved: unknown, offered: readonly number[], fallback: number | null): number | null {
    return saved === null || (typeof saved === 'number' && offered.includes(saved)) ? saved : fallback;
}
