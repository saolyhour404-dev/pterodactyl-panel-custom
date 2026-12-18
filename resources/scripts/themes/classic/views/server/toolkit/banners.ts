export const BANNER_PRESETS = [
    {
        id: 'aurora',
        label: 'Aurora',
        style: 'linear-gradient(135deg, var(--primary) 0%, var(--chart-1) 48%, var(--chart-4) 100%)',
    },
    {
        id: 'ocean',
        label: 'Ocean',
        style: 'linear-gradient(135deg, var(--chart-3) 0%, var(--primary) 55%, var(--chart-1) 100%)',
    },
    {
        id: 'sunset',
        label: 'Sunset',
        style: 'linear-gradient(135deg, var(--chart-5) 0%, var(--warning) 55%, var(--chart-2) 100%)',
    },
    {
        id: 'meadow',
        label: 'Meadow',
        style: 'linear-gradient(135deg, var(--chart-4) 0%, var(--primary) 52%, var(--chart-2) 100%)',
    },
    {
        id: 'midnight',
        label: 'Midnight',
        style: 'linear-gradient(135deg, var(--terminal-background) 0%, var(--chart-3) 60%, var(--chart-1) 100%)',
    },
    {
        id: 'lagoon',
        label: 'Lagoon',
        style: 'linear-gradient(135deg, var(--terminal-background) 0%, var(--chart-3) 55%, var(--primary) 100%)',
    },
] as const;

export type BannerPresetId = (typeof BANNER_PRESETS)[number]['id'];

export interface ServerBannerSetting {
    readonly preset: BannerPresetId;
    readonly image: string | null;
}

/** Keep stored banners comfortably inside localStorage's typical 5 MB quota. */
export const MAX_BANNER_BYTES = 2 * 1024 * 1024;

const STORAGE_PREFIX = 'pterodactyl:server-banner:';
const presetIds = new Set<string>(BANNER_PRESETS.map(({ id }) => id));

function isPresetId(value: string): value is BannerPresetId {
    return presetIds.has(value);
}

export function presetStyle(id: BannerPresetId): string {
    return BANNER_PRESETS.find((preset) => preset.id === id)?.style ?? BANNER_PRESETS[0].style;
}

export function isImageBanner(value: string | null | undefined): value is string {
    return value !== null && value !== undefined && /^data:image\/(?:png|jpe?g|webp|gif|avif);base64,/i.test(value);
}

/** Admin banner fields accept a direct http(s) image URL; anything else falls back to the local banner. */
export function isRemoteImageUrl(value: string | null | undefined): value is string {
    if (value === null || value === undefined || value.trim() === '') {
        return false;
    }

    try {
        const url = new URL(value);

        return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
        return false;
    }
}

/** A stable per-server default, so a fresh dashboard has a varied but consistent set of banners. */
export function defaultPresetFor(uuid: string): BannerPresetId {
    let hash = 0;

    for (let index = 0; index < uuid.length; index++) {
        hash = (hash * 31 + uuid.charCodeAt(index)) >>> 0;
    }

    return BANNER_PRESETS[hash % BANNER_PRESETS.length].id;
}

export function defaultBannerFor(uuid: string): ServerBannerSetting {
    return { preset: defaultPresetFor(uuid), image: null };
}

export function bannerStorageKey(uuid: string): string {
    return `${STORAGE_PREFIX}${uuid}`;
}

function storage(): Storage | null {
    try {
        return globalThis.localStorage ?? null;
    } catch {
        return null;
    }
}

interface StoredBanner {
    readonly preset?: string;
    readonly image?: string | null;
}

/** Reads a saved banner, falling back to the server's default preset. */
export function readServerBanner(uuid: string): ServerBannerSetting {
    const fallback = defaultBannerFor(uuid);

    try {
        const stored = storage()?.getItem(bannerStorageKey(uuid));

        if (!stored) {
            return fallback;
        }

        const parsed = JSON.parse(stored) as StoredBanner;
        const presetValue = parsed.preset ?? '';
        const preset = isPresetId(presetValue) ? presetValue : fallback.preset;
        const image = isImageBanner(parsed.image) ? parsed.image : null;

        return { preset, image };
    } catch {
        return fallback;
    }
}

/**
 * Saves a banner, or removes the saved override when given null or the default.
 * Returns false when the browser refused the write (quota or disabled storage).
 */
export function persistServerBanner(uuid: string, setting: ServerBannerSetting | null): boolean {
    const store = storage();

    if (!store) {
        return false;
    }

    try {
        const fallback = defaultBannerFor(uuid);
        const isDefault = setting === null || (!setting.image && setting.preset === fallback.preset);

        if (isDefault) {
            store.removeItem(bannerStorageKey(uuid));
        } else {
            store.setItem(bannerStorageKey(uuid), JSON.stringify(setting));
        }

        return true;
    } catch {
        return false;
    }
}
