import { useCallback, useEffect, useState } from 'react';

/** Per-card appearance overrides, saved in this browser beside each server's banner. */
export const CARD_LAYOUT_OPTIONS = [
    { id: 'inherit', label: 'Theme default' },
    { id: 'showcase', label: 'Showcase' },
    { id: 'compact', label: 'Compact' },
    { id: 'split', label: 'Split' },
    { id: 'minimal', label: 'Minimal' },
    { id: 'cinematic', label: 'Cinematic' },
] as const;

export type ServerCardLayout = (typeof CARD_LAYOUT_OPTIONS)[number]['id'];

export const CARD_SURFACE_OPTIONS = [
    { id: 'inherit', label: 'Theme default' },
    { id: 'theme', label: 'Theme surface' },
    { id: 'glass', label: 'Glass' },
    { id: 'gradient', label: 'Gradient' },
    { id: 'outline', label: 'Outline' },
    { id: 'terminal', label: 'Terminal' },
] as const;

export type ServerCardSurface = (typeof CARD_SURFACE_OPTIONS)[number]['id'];

export interface ServerCardPreferences {
    readonly layout: ServerCardLayout;
    readonly surface: ServerCardSurface;
    readonly showRuntime: boolean;
    readonly showDescription: boolean;
    readonly showAddress: boolean;
    readonly showMetrics: boolean;
}

export const DEFAULT_SERVER_CARD_PREFERENCES: ServerCardPreferences = {
    layout: 'inherit',
    surface: 'inherit',
    showRuntime: true,
    showDescription: true,
    showAddress: true,
    showMetrics: true,
};

interface StoredCardPreferences {
    readonly layout?: string;
    readonly surface?: string;
    readonly showRuntime?: boolean;
    readonly showDescription?: boolean;
    readonly showAddress?: boolean;
    readonly showMetrics?: boolean;
}

const STORAGE_PREFIX = 'pterodactyl:server-card:';
const layoutIds = new Set<string>(CARD_LAYOUT_OPTIONS.map(({ id }) => id));
const surfaceIds = new Set<string>(CARD_SURFACE_OPTIONS.map(({ id }) => id));

function isLayout(value: string | undefined): value is ServerCardLayout {
    return value !== undefined && layoutIds.has(value);
}

function isSurface(value: string | undefined): value is ServerCardSurface {
    return value !== undefined && surfaceIds.has(value);
}

function flag(value: boolean | undefined, fallback: boolean): boolean {
    if (value === true) {
        return true;
    }

    if (value === false) {
        return false;
    }

    return fallback;
}

function storage(): Storage | null {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
}

export function cardPreferencesStorageKey(uuid: string): string {
    return `${STORAGE_PREFIX}${uuid}`;
}

export function isDefaultServerCardPreferences(preferences: ServerCardPreferences): boolean {
    return (
        preferences.layout === DEFAULT_SERVER_CARD_PREFERENCES.layout &&
        preferences.surface === DEFAULT_SERVER_CARD_PREFERENCES.surface &&
        preferences.showRuntime === DEFAULT_SERVER_CARD_PREFERENCES.showRuntime &&
        preferences.showDescription === DEFAULT_SERVER_CARD_PREFERENCES.showDescription &&
        preferences.showAddress === DEFAULT_SERVER_CARD_PREFERENCES.showAddress &&
        preferences.showMetrics === DEFAULT_SERVER_CARD_PREFERENCES.showMetrics
    );
}

/** Reads saved preferences, tolerating older or malformed records field by field. */
export function readServerCardPreferences(uuid: string): ServerCardPreferences {
    const fallback = DEFAULT_SERVER_CARD_PREFERENCES;

    try {
        const stored = storage()?.getItem(cardPreferencesStorageKey(uuid));

        if (!stored) {
            return fallback;
        }

        const parsed = JSON.parse(stored) as StoredCardPreferences | null;

        if (parsed === null) {
            return fallback;
        }

        return {
            layout: isLayout(parsed.layout) ? parsed.layout : fallback.layout,
            surface: isSurface(parsed.surface) ? parsed.surface : fallback.surface,
            showRuntime: flag(parsed.showRuntime, fallback.showRuntime),
            showDescription: flag(parsed.showDescription, fallback.showDescription),
            showAddress: flag(parsed.showAddress, fallback.showAddress),
            showMetrics: flag(parsed.showMetrics, fallback.showMetrics),
        };
    } catch {
        return fallback;
    }
}

/** Saves preferences, removing the record when they are the defaults. */
export function persistServerCardPreferences(uuid: string, preferences: ServerCardPreferences | null): boolean {
    const store = storage();

    if (!store) {
        return false;
    }

    try {
        if (preferences === null || isDefaultServerCardPreferences(preferences)) {
            store.removeItem(cardPreferencesStorageKey(uuid));
        } else {
            store.setItem(cardPreferencesStorageKey(uuid), JSON.stringify(preferences));
        }

        return true;
    } catch {
        return false;
    }
}

export function useServerCardPreferences(uuid: string) {
    const [preferences, setPreferences] = useState<ServerCardPreferences>(() => readServerCardPreferences(uuid));

    useEffect(() => {
        setPreferences(readServerCardPreferences(uuid));
    }, [uuid]);

    const savePreferences = useCallback(
        (next: ServerCardPreferences | null): boolean => {
            if (!persistServerCardPreferences(uuid, next)) {
                return false;
            }

            setPreferences(readServerCardPreferences(uuid));

            return true;
        },
        [uuid]
    );

    return { preferences, savePreferences };
}
