/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import type { SdkServer } from '@/sdk';
import {
    BANNER_PRESETS,
    DEFAULT_BANNER_URLS,
    bannerStorageKey,
    defaultBannerFor,
    defaultBannerUrlFor,
    defaultPresetFor,
    isDefaultBanner,
    isRemoteImageUrl,
    persistServerBanner,
    presetStyle,
    readServerBanner,
} from '@/themes/classic/views/server/toolkit/banners';
import { createTestServer } from '@/views/fixtures';

const uuid = '11111111-1111-4111-8111-111111111111';
const image =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=';

afterEach(() => localStorage.clear());

function serverFor(
    options: {
        name?: string;
        tags?: string[];
        image?: string;
        variables?: string[];
    } = {}
): SdkServer {
    const built = createTestServer({ name: options.name ?? 'Test server', eggTags: options.tags });
    const variableNames = options.variables ?? [];

    return {
        ...built,
        attributes: {
            ...built.attributes,
            docker_image: options.image ?? built.attributes.docker_image,
            relationships:
                variableNames.length > 0
                    ? {
                          variables: {
                              object: 'list',
                              data: variableNames.map((envVariable) => ({
                                  object: 'egg_variable',
                                  attributes: {
                                      name: envVariable,
                                      description: '',
                                      env_variable: envVariable,
                                      default_value: '',
                                      server_value: null,
                                      is_editable: true,
                                      rules: '',
                                  },
                              })),
                          },
                      }
                    : built.attributes.relationships,
        },
    };
}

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

    it('keeps the built-in default banner URLs in code', () => {
        expect(DEFAULT_BANNER_URLS).toEqual({
            minecraft: 'https://cdn.tepapsor.site/minecraft-key-art-feature.avif',
            nodejs: 'https://cdn.tepapsor.site/nodejs-logo.webp',
            mysql: 'https://cdn.tepapsor.site/mysql-la-gi-1.jpeg',
            'static-web': 'https://cdn.tepapsor.site/azurestaticwebapp.png',
            python: 'https://cdn.tepapsor.site/R.jpg',
            laravel: 'https://cdn.tepapsor.site/R%20(1).jpg',
            rust: 'https://cdn.tepapsor.site/OIP.webp',
            redis: 'https://cdn.tepapsor.site/HZ4LfVTakAAReoq.jpg',
        });
    });

    it('resolves a default banner image from detected game and web app runtimes', () => {
        expect(defaultBannerUrlFor(serverFor({ tags: ['minecraft', 'paper'] }))).toBe(DEFAULT_BANNER_URLS.minecraft);
        expect(defaultBannerUrlFor(serverFor({ image: 'ghcr.io/pterodactyl/yolks:nodejs_24' }))).toBe(
            DEFAULT_BANNER_URLS.nodejs
        );
        expect(defaultBannerUrlFor(serverFor({ image: 'ghcr.io/parkervcp/yolks:mariadb_11.4' }))).toBe(
            DEFAULT_BANNER_URLS.mysql
        );
        expect(
            defaultBannerUrlFor(
                serverFor({
                    image: 'ghcr.io/pterodactyl/yolks:nodejs_24',
                    variables: ['SPA_FALLBACK', 'WEB_ROOT'],
                })
            )
        ).toBe(DEFAULT_BANNER_URLS['static-web']);
        expect(defaultBannerUrlFor(serverFor({ image: 'ghcr.io/pterodactyl/yolks:python_3.12' }))).toBe(
            DEFAULT_BANNER_URLS.python
        );
        expect(
            defaultBannerUrlFor(
                serverFor({
                    image: 'ghcr.io/pterodactyl/yolks:debian_bookworm',
                    variables: ['USE_REDIS', 'REDIS_CLIENT'],
                })
            )
        ).toBe(DEFAULT_BANNER_URLS.laravel);
        expect(
            defaultBannerUrlFor(serverFor({ name: 'Rust', tags: ['rust'], image: 'ghcr.io/pterodactyl/games:rust' }))
        ).toBe(DEFAULT_BANNER_URLS.rust);
        expect(defaultBannerUrlFor(serverFor({ image: 'ghcr.io/pterodactyl/yolks:redis_7' }))).toBe(
            DEFAULT_BANNER_URLS.redis
        );
    });

    it('returns no detected default banner for other or multi-stack servers', () => {
        expect(defaultBannerUrlFor(serverFor())).toBeNull();
        expect(
            defaultBannerUrlFor(
                serverFor({
                    name: 'PHP Web App',
                    image: 'ghcr.io/pterodactyl/yolks:debian_bookworm',
                    variables: ['WEB_ROOT'],
                })
            )
        ).toBeNull();
        expect(
            defaultBannerUrlFor(
                serverFor({
                    name: 'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
                    image: 'ghcr.io/parkervcp/yolks:mariadb_11.4',
                    variables: ['STACK', 'LARAVEL_REPO', 'PYTHON_REPO', 'NODE_REPO'],
                })
            )
        ).toBeNull();
    });

    it('treats only the untouched preset as the per-server default banner', () => {
        const other = BANNER_PRESETS.find(({ id }) => id !== defaultPresetFor(uuid))!;

        expect(isDefaultBanner(defaultBannerFor(uuid), uuid)).toBe(true);
        expect(isDefaultBanner({ preset: other.id, image: null }, uuid)).toBe(false);
        expect(isDefaultBanner({ preset: defaultPresetFor(uuid), image }, uuid)).toBe(false);
    });
});
