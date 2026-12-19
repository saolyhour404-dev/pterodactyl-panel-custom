import type { SdkServer } from '@/sdk';

export const DEFAULT_BANNER_URLS = {
    minecraft: 'https://cdn.tepapsor.site/minecraft-key-art-feature.avif',
    nodejs: 'https://cdn.tepapsor.site/nodejs-logo.webp',
    mysql: 'https://cdn.tepapsor.site/mysql-la-gi-1.jpeg',
    'static-web': 'https://cdn.tepapsor.site/azurestaticwebapp.png',
    python: 'https://cdn.tepapsor.site/R.jpg',
    laravel: 'https://cdn.tepapsor.site/R%20(1).jpg',
    rust: 'https://cdn.tepapsor.site/OIP.webp',
    redis: 'https://cdn.tepapsor.site/HZ4LfVTakAAReoq.jpg',
} as const;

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

/** Whether a local banner still points at the untouched per-server default. */
export function isDefaultBanner(setting: ServerBannerSetting, uuid: string): boolean {
    const fallback = defaultBannerFor(uuid);

    return setting.image === null && setting.preset === fallback.preset;
}

function normalizeBannerText(...values: (string | null | undefined)[]): string {
    return values
        .filter((value): value is string => value !== null && value !== undefined && value !== '')
        .join(' ')
        .toLowerCase()
        .replaceAll(/[_./:-]+/g, ' ')
        .replaceAll(/\s+/g, ' ')
        .trim();
}

function eggVariableNames(server: SdkServer): ReadonlySet<string> {
    const variables = server.attributes.relationships?.variables;

    if (!variables || !('data' in variables) || !Array.isArray(variables.data)) {
        return new Set();
    }

    return new Set(variables.data.map(({ attributes }) => attributes.env_variable.toLowerCase()));
}

interface BannerSignals {
    readonly text: string;
    readonly image: string;
    readonly tags: ReadonlySet<string>;
    readonly variables: ReadonlySet<string>;
}

function isMultiStackWebApp({ variables }: BannerSignals): boolean {
    return (
        variables.has('stack') &&
        (variables.has('laravel_repo') || variables.has('python_repo') || variables.has('node_repo'))
    );
}

function isStaticWebBanner({ text, image, variables }: BannerSignals): boolean {
    return (
        variables.has('spa_fallback') ||
        /\bstatic\b/.test(text) ||
        (/\bnode(?:js)?\b/.test(image) && variables.has('web_root'))
    );
}

function isLaravelBanner({ text, variables }: BannerSignals): boolean {
    return (
        /\blaravel\b/.test(text) ||
        variables.has('use_redis') ||
        variables.has('redis_client') ||
        variables.has('app_key')
    );
}

function isMysqlBanner({ text, variables }: BannerSignals): boolean {
    return /\b(?:mysql|mariadb)\b/.test(text) || variables.has('mysql_database');
}

function isRedisBanner({ text, image, variables }: BannerSignals): boolean {
    return /\bredis\b/.test(text) || /\bredis\b/.test(image) || variables.has('redis_maxmemory_mb');
}

function isRustBanner({ text, tags }: BannerSignals): boolean {
    return tags.has('rust') || /\brust(?:dedicated)?\b/.test(text);
}

function isMinecraftBanner({ text, tags }: BannerSignals): boolean {
    return (
        tags.has('minecraft') ||
        /\b(?:minecraft|paper|purpur|spigot|bukkit|folia|fabric|forge|neoforge|quilt|sponge|velocity|waterfall|bungee(?:cord)?|bedrock|pocketmine)\b/.test(
            text
        )
    );
}

function isNodejsBanner({ text, tags }: BannerSignals): boolean {
    return tags.has('nodejs') || /\bnode(?:js)?\b/.test(text) || /\bnpm\b/.test(text);
}

function isPythonBanner({ text, tags, variables }: BannerSignals): boolean {
    return tags.has('python') || /\bpython3?\b/.test(text) || variables.has('app_module');
}

const DEFAULT_BANNER_RULES: readonly {
    readonly url: string;
    readonly matches: (signals: BannerSignals) => boolean;
}[] = [
    { url: DEFAULT_BANNER_URLS['static-web'], matches: isStaticWebBanner },
    { url: DEFAULT_BANNER_URLS.laravel, matches: isLaravelBanner },
    { url: DEFAULT_BANNER_URLS.mysql, matches: isMysqlBanner },
    { url: DEFAULT_BANNER_URLS.redis, matches: isRedisBanner },
    { url: DEFAULT_BANNER_URLS.rust, matches: isRustBanner },
    { url: DEFAULT_BANNER_URLS.minecraft, matches: isMinecraftBanner },
    { url: DEFAULT_BANNER_URLS.nodejs, matches: isNodejsBanner },
    { url: DEFAULT_BANNER_URLS.python, matches: isPythonBanner },
];

/**
 * The default cover for a server when neither the server, its egg, nor the browser has set one.
 * Built-in game and web app types are matched from the metadata the dashboard already receives.
 */
export function defaultBannerUrlFor(server: SdkServer): string | null {
    const attributes = server.attributes;
    const tags = (attributes.egg_tags ?? []).map((tag) => tag.toLowerCase());
    const text = normalizeBannerText(
        attributes.name,
        attributes.description,
        ...tags,
        ...(attributes.egg_features ?? []),
        attributes.docker_image,
        attributes.invocation
    );
    const signals: BannerSignals = {
        text,
        image: normalizeBannerText(attributes.docker_image),
        tags: new Set(tags),
        variables: eggVariableNames(server),
    };

    // The all-in-one web app has its own stack switcher, so it has no single runtime banner.
    if (isMultiStackWebApp(signals)) {
        return null;
    }

    return DEFAULT_BANNER_RULES.find(({ matches }) => matches(signals))?.url ?? null;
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
