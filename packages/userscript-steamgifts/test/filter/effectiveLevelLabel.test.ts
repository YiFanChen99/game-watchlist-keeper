import { afterEach, describe, expect, it } from 'vitest';

import { showEffectiveLevels } from '../../src/filter/effectiveLevelLabel';
import { readGiveawayRows } from '../../src/page/giveawayRows';
import { writeRegionCount } from '../../src/page/regionCount';
import { listPage } from '../pages';

const show = () => {
    showEffectiveLevels(readGiveawayRows(document));
};

/** Each row's label, `null` for none. */
const labels = () => [...document.querySelectorAll('.giveaway__row-outer-wrap')]
    .map(row => row.querySelector('.giveaway__columns > .ekko-effective-level')?.textContent ?? null);

afterEach(() => {
    document.body.innerHTML = '';
});

describe('showEffectiveLevels', () => {
    it('labels only the rows whose effective level differs from the required one, with how it came about', () => {
        document.body.innerHTML = listPage([
            { name: 'Long', level: 'Level 1+' },
            { name: 'Short', level: 'Level 1+', minutes: 170 },
            { name: 'Short without a level', minutes: 60 },
        ]);
        show();
        expect(labels()).toEqual([null, '≈ Level 4+', '≈ Level 5+']);
        expect(document.querySelector<HTMLElement>('.ekko-effective-level')?.title).toBe('Lv1 75% × 3 小時內 44% = 33%\n最接近 Lv4（38%）');
    });

    it('updates the label once the region count is read, and keeps the required level readable', () => {
        document.body.innerHTML = listPage([{ name: 'Short', level: 'Level 1+', minutes: 170 }]);
        show();
        const row = document.querySelector<HTMLElement>('.giveaway__row-outer-wrap');
        if (row) {
            writeRegionCount(row, 240);
        }
        show();
        expect(document.querySelectorAll('.ekko-effective-level')).toHaveLength(1);
        expect(labels()).toEqual(['≈ Level 5+']);
        expect(readGiveawayRows(document)[0]?.row.accountLevel).toBe(1);
    });
});
