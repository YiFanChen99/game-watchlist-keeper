import { afterEach, describe, expect, it } from 'vitest';

import { hideOtherScriptsButtons } from '../../src/page/hideOtherScriptsButtons';

afterEach(() => {
    document.head.innerHTML = '';
    document.body.innerHTML = '';
});

describe('hideOtherScriptsButtons', () => {
    it('hides both buttons, whenever they are added', () => {
        hideOtherScriptsButtons();
        document.body.innerHTML = `
            <div class="page__heading">
                <div class="page__heading__breadcrumbs"><a href="/">Giveaways</a></div>
                <a id="vote_all" href="#"><i class="fa fa-plus"></i> Vote all</a>
                <a href="" data-mode="hide" title="Toggle Entered Rows: Show"><i class="fa fa-expand"></i></a>
                <a href="" data-mode="show" title="Toggle Entered Rows: Hide"><i class="fa fa-expand"></i></a>
                <a href="/account/settings/giveaways"><i class="fa fa-cog"></i></a>
            </div>`;

        const display = (selector: string) =>
            [...document.querySelectorAll(selector)].map((element) => getComputedStyle(element).display);
        expect(display('#vote_all')).toEqual(['none']);
        expect(display('[title^="Toggle Entered Rows"]')).toEqual(['none', 'none']);
        expect(display('a[href="/account/settings/giveaways"]')).not.toEqual(['none']);
    });

    it('does not add a second stylesheet when called again', () => {
        hideOtherScriptsButtons();
        hideOtherScriptsButtons();
        expect(document.querySelectorAll('#ekko-other-scripts-style')).toHaveLength(1);
    });
});
