import { type FilterCriteria, parseFilterCriteria } from './criteria';

/** The Tampermonkey storage key of the list filter's conditions. */
const filterCriteriaKey = 'filterCriteria';

/** The saved list filter conditions; the defaults when none are saved or the saved value is malformed. */
export function loadFilterCriteria(): FilterCriteria {
    return parseFilterCriteria(GM_getValue<unknown>(filterCriteriaKey, undefined));
}

export function saveFilterCriteria(criteria: FilterCriteria): void {
    GM_setValue(filterCriteriaKey, criteria);
}
