/** @vitest-environment jsdom */
import { afterEach, describe, expect, it } from 'vitest';
import {
    CARD_LAYOUT_OPTIONS,
    CARD_SURFACE_OPTIONS,
    DEFAULT_SERVER_CARD_PREFERENCES,
    cardPreferencesStorageKey,
    isDefaultServerCardPreferences,
    persistServerCardPreferences,
    readServerCardPreferences,
} from '@/themes/classic/views/server/toolkit/cardPreferences';

const uuid = '11111111-1111-4111-8111-111111111111';

afterEach(() => localStorage.clear());

describe('server card preferences', () => {
    it('defaults to inheriting the theme and showing every detail', () => {
        expect(readServerCardPreferences(uuid)).toEqual(DEFAULT_SERVER_CARD_PREFERENCES);
        expect(isDefaultServerCardPreferences(DEFAULT_SERVER_CARD_PREFERENCES)).toBe(true);
        expect(CARD_LAYOUT_OPTIONS.map(({ id }) => id)).toEqual([
            'inherit',
            'showcase',
            'compact',
            'split',
            'minimal',
            'cinematic',
        ]);
        expect(CARD_SURFACE_OPTIONS.map(({ id }) => id)).toContain('inherit');
        expect(CARD_SURFACE_OPTIONS.map(({ id }) => id)).toContain('glass');
    });

    it('saves, reads and clears a custom card layout and style', () => {
        const preferences = {
            layout: 'split' as const,
            surface: 'gradient' as const,
            showRuntime: false,
            showDescription: true,
            showAddress: false,
            showMetrics: true,
        };

        expect(persistServerCardPreferences(uuid, preferences)).toBe(true);
        expect(readServerCardPreferences(uuid)).toEqual(preferences);
        expect(isDefaultServerCardPreferences(preferences)).toBe(false);

        expect(persistServerCardPreferences(uuid, null)).toBe(true);
        expect(localStorage.getItem(cardPreferencesStorageKey(uuid))).toBeNull();
        expect(readServerCardPreferences(uuid)).toEqual(DEFAULT_SERVER_CARD_PREFERENCES);
    });

    it('removes a record that equals the defaults', () => {
        localStorage.setItem(cardPreferencesStorageKey(uuid), JSON.stringify({ surface: 'glass', showMetrics: false }));
        expect(persistServerCardPreferences(uuid, DEFAULT_SERVER_CARD_PREFERENCES)).toBe(true);
        expect(localStorage.getItem(cardPreferencesStorageKey(uuid))).toBeNull();
    });

    it('recovers valid fields from malformed or partially unknown records', () => {
        localStorage.setItem(cardPreferencesStorageKey(uuid), 'not json');
        expect(readServerCardPreferences(uuid)).toEqual(DEFAULT_SERVER_CARD_PREFERENCES);

        localStorage.setItem(cardPreferencesStorageKey(uuid), JSON.stringify('invalid'));
        expect(readServerCardPreferences(uuid)).toEqual(DEFAULT_SERVER_CARD_PREFERENCES);

        localStorage.setItem(cardPreferencesStorageKey(uuid), JSON.stringify({ layout: 'mosaic' }));
        expect(readServerCardPreferences(uuid)).toEqual(DEFAULT_SERVER_CARD_PREFERENCES);

        localStorage.setItem(
            cardPreferencesStorageKey(uuid),
            JSON.stringify({ layout: 'cinematic', surface: 'unknown', showRuntime: false, showMetrics: 'no', extra: true })
        );
        expect(readServerCardPreferences(uuid)).toEqual({
            ...DEFAULT_SERVER_CARD_PREFERENCES,
            layout: 'cinematic',
            showRuntime: false,
        });
    });
});
