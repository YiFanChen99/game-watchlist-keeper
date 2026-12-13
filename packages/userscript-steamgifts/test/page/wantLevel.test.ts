import { describe, expect, it } from 'vitest';

import { readWantLevel, writeWantLevel } from '../../src/page/wantLevel';

describe('the want level on a list row', () => {
    const row = () => document.createElement('div');

    it('reads back the level that was written', () => {
        const element = row();
        writeWantLevel(element, 3);
        expect(element.dataset.ekkoWant).toBe('3');
        expect(readWantLevel(element)).toBe(3);
    });

    it('removes the attribute when the level is null', () => {
        const element = row();
        writeWantLevel(element, 3);
        writeWantLevel(element, null);
        expect(element.hasAttribute('data-ekko-want')).toBe(false);
        expect(readWantLevel(element)).toBeNull();
    });

    it('reads a row without the attribute as null', () => {
        expect(readWantLevel(row())).toBeNull();
    });

    it('reads a value that is not an integer as null', () => {
        const element = row();
        element.dataset.ekkoWant = 'abc';
        expect(readWantLevel(element)).toBeNull();
    });
});
