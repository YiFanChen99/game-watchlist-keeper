import { afterEach, describe, expect, it } from 'vitest';

import { showEffectiveLevels } from '../../src/filter/effectiveLevelLabel';
import { showWantLevels } from '../../src/filter/wantLevelLabel';
import { readGiveawayRows } from '../../src/page/giveawayRows';
import { writeWantLabel, writeWantLevel } from '../../src/page/wantLevel';
import { listPage } from '../pages';

/** Writes each row's want level and label as the annotation does; `null` for a row matching no game. */
function annotate(wants: ({ level: number | null; text: string } | null)[]): void {
    document.querySelectorAll<HTMLElement>('.giveaway__row-outer-wrap').forEach((row, index) => {
        const want = wants[index] ?? null;
        writeWantLevel(row, want?.level ?? null);
        writeWantLabel(row, want && { text: want.text, tooltip: `Game ${index}: ${want.text}` });
    });
}

const show = (picked: number | null) => {
    showWantLevels(readGiveawayRows(document), picked);
};

/** Each row's label, `null` for none. */
const labels = () => [...document.querySelectorAll('.giveaway__row-outer-wrap')]
    .map(row => row.querySelector('.giveaway__columns > .ekko-want-level')?.textContent ?? null);

afterEach(() => {
    document.body.innerHTML = '';
});

describe('showWantLevels', () => {
    it('labels only the rows whose want level is above the picked one, with the matched games', () => {
        document.body.innerHTML = listPage([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }, { name: 'E' }]);
        annotate([
            { level: 4, text: 'W4' },
            { level: 3, text: 'W3' },
            { level: 2, text: 'W3/2' },
            { level: null, text: 'W-No' },
            null,
        ]);
        show(3);
        expect(labels()).toEqual(['W4', null, null, null, null]);
        expect(document.querySelector<HTMLElement>('.ekko-want-level')?.title).toBe('Game 0: W4');
    });

    it('labels every row with a want level of 1 or more without a picked one', () => {
        document.body.innerHTML = listPage([{ name: 'A' }, { name: 'B' }, { name: 'C' }]);
        annotate([{ level: 1, text: 'W1' }, { level: 0, text: 'W0' }, { level: null, text: 'W-No' }]);
        show(null);
        expect(labels()).toEqual(['W1', null, null]);
    });

    it('updates the labels when the picked want level changes', () => {
        document.body.innerHTML = listPage([{ name: 'A' }, { name: 'B' }]);
        annotate([{ level: 4, text: 'W4' }, { level: 3, text: 'W3' }]);
        show(2);
        expect(labels()).toEqual(['W4', 'W3']);
        show(3);
        expect(labels()).toEqual(['W4', null]);
        expect(document.querySelectorAll('.ekko-want-level')).toHaveLength(1);
    });

    it('stays after the effective level, also one added after it', () => {
        document.body.innerHTML = listPage([{ name: 'Short', level: 'Level 1+', minutes: 170 }]);
        annotate([{ level: 4, text: 'W4' }]);
        show(null);
        showEffectiveLevels(readGiveawayRows(document));
        show(null);
        const classes = [...document.querySelectorAll('.giveaway__columns > *')].slice(-2).map(element => element.className);
        expect(classes).toEqual(['ekko-effective-level', 'ekko-want-level']);
    });
});
