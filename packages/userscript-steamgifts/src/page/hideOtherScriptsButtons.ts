const styleId = 'ekko-other-scripts-style';

/**
 * Buttons other userscripts add to the list heading, which the user does not want:
 * - `#vote_all` from "Steamgifts One-Click Entry": enters every giveaway on the page at once.
 *   It is added after every `.page__heading div`, so SteamGifts Helper's settings popup gets copies too.
 * - "Toggle Entered Rows" from "SteamGifts Helper", which has no setting to leave it out.
 *   The prefix match also covers the title it switches to on a click.
 */
export const hiddenButtonSelectors = ['#vote_all', '.page__heading a[title^="Toggle Entered Rows"]'];

/**
 * Hides those buttons with a stylesheet, so it works whenever the other scripts add them. Calling it again does nothing.
 */
export function hideOtherScriptsButtons(doc: Document = document): void {
    if (doc.getElementById(styleId)) {
        return;
    }
    const style = doc.createElement('style');
    style.id = styleId;
    style.textContent = `${hiddenButtonSelectors.join(', ')} { display: none !important; }`;
    doc.head.append(style);
}
