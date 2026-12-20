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
    it('labels the rows whose want level is above the picked one or unknown, with the matched games', () => {
        document.body.innerHTML = listPage([{ name: 'A' }, { name: 'B' }, { name: 'C' }, { name: 'D' }, { name: 'E' }]);
        annotate([
            { level: 4, text: 'W4' },
            { level: 3, text: 'W3' },
            { level: 2, text: 'W3/2' },
            { level: null, text: 'W-No' },
            null,
        ]);
        show(3);
        expect(labels()).toEqual(['W4', null, null, 'W-No', 'W?']);
        const titles = [...document.querySelectorAll<HTMLElement>('.ekko-want-level')].map(label => label.title);
        expect(titles).toEqual(['Game 0: W4', 'Game 3: W-No', '對不到 Sheet']);
    });

    it('draws an unknown want level in grey, apart from the orange above the picked one', () => {
        document.body.innerHTML = listPage([{ name: 'A' }, { name: 'B' }]);
        annotate([{ level: 4, text: 'W4' }, null]);
        show(3);
        const colors = [...document.querySelectorAll<HTMLElement>('.ekko-want-level')].map(label => label.style.color);
        expect(colors[0]).not.toBe(colors[1]);
    });

    it('turns an unknown label into the level once the row is matched', () => {
        document.body.innerHTML = listPage([{ name: 'A' }]);
        annotate([null]);
        show(null);
        expect(labels()).toEqual(['W?']);
        annotate([{ level: 4, text: 'W4' }]);
        show(null);
        expect(labels()).toEqual(['W4']);
        expect(document.querySelectorAll('.ekko-want-level')).toHaveLength(1);
    });

    it('labels every row with a want level of 1 or more, or an unknown one, without a picked one', () => {
        document.body.innerHTML = listPage([{ name: 'A' }, { name: 'B' }, { name: 'C' }]);
        annotate([{ level: 1, text: 'W1' }, { level: 0, text: 'W0' }, { level: null, text: 'W-No' }]);
        show(null);
        expect(labels()).toEqual(['W1', null, 'W-No']);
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
