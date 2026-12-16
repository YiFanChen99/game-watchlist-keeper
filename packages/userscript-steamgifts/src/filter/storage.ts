import { defaultFilterCriteria, type FilterCriteria, pickPreset } from './criteria';

/** The Tampermonkey storage key of what the list filter remembers: `{ hideEntered }`. */
const filterCriteriaKey = 'filterCriteria';

/**
 * The conditions a page starts with: the saved 隱藏已入 and the defaults for the rest. Presets and
 * levels saved by an earlier version are ignored, and so is a malformed value.
 */
export function loadFilterCriteria(): FilterCriteria {
    const saved = GM_getValue<unknown>(filterCriteriaKey, undefined);
    const hideEntered = typeof saved === 'object' && saved !== null && 'hideEntered' in saved && saved.hideEntered === true;
    return { ...defaultFilterCriteria, hideEntered };
}

/**
 * Saves 隱藏已入 only. The next page starts at `—`, so it is saved as it would be on going back
 * there: 退 turning it off for a while is not remembered.
 */
export function saveFilterCriteria(criteria: FilterCriteria): void {
    GM_setValue(filterCriteriaKey, { hideEntered: pickPreset(criteria, 'none').hideEntered });
}
