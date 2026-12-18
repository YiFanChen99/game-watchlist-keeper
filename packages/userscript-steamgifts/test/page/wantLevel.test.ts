import { describe, expect, it } from 'vitest';

import { readWantLabel, readWantLevel, writeWantLabel, writeWantLevel } from '../../src/page/wantLevel';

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

describe('the want label on a list row', () => {
    it('reads back the label that was written, and none once removed', () => {
        const element = document.createElement('div');
        writeWantLabel(element, { text: 'W3/2', tooltip: 'A: 3\nB: 2' });
        expect(readWantLabel(element)).toEqual({ text: 'W3/2', tooltip: 'A: 3\nB: 2' });
        writeWantLabel(element, null);
        expect(element.hasAttribute('data-ekko-want-text')).toBe(false);
        expect(readWantLabel(element)).toBeNull();
    });
});
