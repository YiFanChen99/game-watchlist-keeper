import { describe, expect, it, vi } from 'vitest';
import { parsePackageAppId, parseSteamIds, resolveSteamAppIds, steamPackageUrl } from '../src/steamAppIds';

describe('parseSteamIds', () => {
    it('takes every app and the first package of each game', () => {
        const steamIds = parseSteamIds(JSON.stringify({
            a: ['sub/220956', 'app/751780'],
            wanderHero: ['app/1741400', 'sub/624102', 'app/3101770', 'sub/1101744'],
            b: ['sub/746169'],
            c: null,
        }));
        expect([...steamIds]).toEqual([
            ['a', { appIds: [751780], subId: 220956 }],
            ['wanderHero', { appIds: [1741400, 3101770], subId: 624102 }],
            ['b', { appIds: [], subId: 746169 }],
            ['c', { appIds: [], subId: null }],
        ]);
    });
});

// Body of steamPackageUrl(746169), trimmed.
const longDreamPackage = '{"746169":{"success":true,"data":{"name":"长梦","apps":[{"id":2088030,"name":"Long Dream"}]}}}';

describe('parsePackageAppId', () => {
    it('is the package\'s first app', () => {
        expect(parsePackageAppId(longDreamPackage, 746169)).toBe(2088030);
    });

    it('is null for an unknown or empty package', () => {
        expect(parsePackageAppId('{"1":{"success":false}}', 1)).toBeNull();
        expect(parsePackageAppId('{"1":{"success":true,"data":{"apps":[]}}}', 1)).toBeNull();
    });
});

describe('resolveSteamAppIds', () => {
    it('asks Steam only for the games ITAD tracks by a package alone', async () => {
        const fetchText = vi.fn((url: string) => Promise.resolve(url === steamPackageUrl(746169) ? longDreamPackage : '{}'));
        const appIds = await resolveSteamAppIds(new Map([
            ['a', { appIds: [751780, 2], subId: 220956 }],
            ['b', { appIds: [], subId: 746169 }],
            ['c', { appIds: [], subId: null }],
        ]), fetchText);
        expect([...appIds]).toEqual([['a', [751780, 2]], ['b', [2088030]]]);
        expect(fetchText).toHaveBeenCalledTimes(1);
    });
});
