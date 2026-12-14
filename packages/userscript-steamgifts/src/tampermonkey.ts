import { createItadApiKey, createWithSheetApi } from '@watchlist/tampermonkey-requests';

/**
 * Starts its prompts, its line on the setup page and its console messages. Unlike the other
 * scripts it keeps `Ekko`, since without it the name is that of another userscript, SteamGifts Helper.
 */
export const scriptName = 'Ekko SteamGifts Helper';

export { fetchText } from '@watchlist/tampermonkey-requests';

export const withSheetApi = createWithSheetApi(scriptName);

export const itadApiKey = createItadApiKey(scriptName);
