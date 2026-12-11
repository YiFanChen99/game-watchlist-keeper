import { createItadApiKey, createWithSheetApi } from '@watchlist/tampermonkey-requests';

import { type FilterCriteria, parseFilterCriteria } from './filter/criteria';

/** Starts its prompts and its line on the setup page. */
export const scriptName = 'SteamGifts Annotator';

export { fetchText } from '@watchlist/tampermonkey-requests';

export const withSheetApi = createWithSheetApi(scriptName);

export const itadApiKey = createItadApiKey(scriptName);

/** The Tampermonkey storage key of the list filter's conditions. */
const filterCriteriaKey = 'filterCriteria';

/** The saved list filter conditions; the defaults when none are saved or the saved value is malformed. */
export function loadFilterCriteria(): FilterCriteria {
    return parseFilterCriteria(GM_getValue<unknown>(filterCriteriaKey, undefined));
}

export function saveFilterCriteria(criteria: FilterCriteria): void {
    GM_setValue(filterCriteriaKey, criteria);
}
