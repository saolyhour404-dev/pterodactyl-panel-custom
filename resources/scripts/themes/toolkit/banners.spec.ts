/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import {
    BANNER_PRESETS,
    bannerStorageKey,
    defaultBannerFor,
    defaultPresetFor,
    isRemoteImageUrl,
    persistServerBanner,
    presetStyle,
    readServerBanner,
} from '@/themes/classic/views/server/toolkit/banners';

const uuid = '11111111-1111-4111-8111-111111111111';
const image =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=';

afterEach(() => localStorage.clear());

describe('server banner settings', () => {
    it('picks a stable preset for a server and a valid CSS token gradient for every preset', () => {
        const fallback = defaultBannerFor(uuid);

        expect(fallback).toEqual({ preset: defaultPresetFor(uuid), image: null });
        expect(fallback).toEqual(defaultBannerFor(uuid));
        expect(BANNER_PRESETS.map(({ id }) => id)).toContain(fallback.preset);

        for (const { id, style } of BANNER_PRESETS) {
            expect(presetStyle(id)).toBe(style);
            expect(style).toContain('var(--');
        }
    });

    it('saves, reads and clears a preset override', () => {
        const other = BANNER_PRESETS.find(({ id }) => id !== defaultPresetFor(uuid))!;

        expect(persistServerBanner(uuid, { preset: other.id, image: null })).toBe(true);
        expect(readServerBanner(uuid)).toEqual({ preset: other.id, image: null });

        expect(persistServerBanner(uuid, null)).toBe(true);
        expect(localStorage.getItem(bannerStorageKey(uuid))).toBeNull();
        expect(readServerBanner(uuid)).toEqual(defaultBannerFor(uuid));
    });

    it('saves an uploaded data URL as the image of a banner', () => {
        expect(persistServerBanner(uuid, { preset: 'ocean', image })).toBe(true);
        expect(readServerBanner(uuid)).toEqual({ preset: 'ocean', image });
    });

    it('falls back on malformed or unknown stored values', () => {
        localStorage.setItem(bannerStorageKey(uuid), 'not json');
        expect(readServerBanner(uuid)).toEqual(defaultBannerFor(uuid));

        localStorage.setItem(
            bannerStorageKey(uuid),
            JSON.stringify({ preset: 'unknown', image: 'javascript:alert(1)' })
        );
        expect(readServerBanner(uuid)).toEqual(defaultBannerFor(uuid));

        localStorage.setItem(bannerStorageKey(uuid), JSON.stringify({ preset: 'sunset', image: 'not-an-image' }));
        expect(readServerBanner(uuid)).toEqual({ preset: 'sunset', image: null });
    });

    it('removes an override that equals the default preset', () => {
        localStorage.setItem(bannerStorageKey(uuid), JSON.stringify({ preset: 'sunset', image: null }));
        expect(persistServerBanner(uuid, { preset: defaultPresetFor(uuid), image: null })).toBe(true);
        expect(localStorage.getItem(bannerStorageKey(uuid))).toBeNull();
    });

    it('only treats direct http(s) URLs as admin-managed banner images', () => {
        expect(isRemoteImageUrl('https://cdn.example.test/banners/minecraft.jpg?v=2')).toBe(true);
        expect(isRemoteImageUrl('http://panel.example.test/banner.png')).toBe(true);
        expect(isRemoteImageUrl('javascript:alert(1)')).toBe(false);
        expect(isRemoteImageUrl('data:image/png;base64,AAAA')).toBe(false);
        expect(isRemoteImageUrl('   ')).toBe(false);
        expect(isRemoteImageUrl(null)).toBe(false);
        expect(isRemoteImageUrl(undefined)).toBe(false);
    });
});
