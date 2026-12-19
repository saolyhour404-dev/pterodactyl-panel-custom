import type { SdkServer } from '@/sdk';

export type RuntimeFamily =
    | 'minecraft'
    | 'java'
    | 'nodejs'
    | 'bun'
    | 'deno'
    | 'python'
    | 'php'
    | 'ruby'
    | 'go'
    | 'generic';
export type MinecraftEngine =
    | 'paper'
    | 'purpur'
    | 'spigot'
    | 'bukkit'
    | 'folia'
    | 'fabric'
    | 'forge'
    | 'neoforge'
    | 'quilt'
    | 'velocity'
    | 'waterfall'
    | 'bungeecord'
    | 'sponge'
    | 'bedrock'
    | 'pocketmine'
    | 'java';

export interface RuntimeSupport {
    readonly plugins: boolean;
    readonly mods: boolean;
    readonly modpacks: boolean;
    readonly addons: boolean;
}

export interface DetectedRuntime {
    readonly family: RuntimeFamily;
    /** The title shown in the dashboard card and Plugins page: e.g. "Minecraft · Paper 1.21.1". */
    readonly label: string;
    readonly engine: MinecraftEngine | null;
    readonly engineLabel: string | null;
    /** The game version, when it can be read from variables or root files. */
    readonly version: string | null;
    readonly runtimeVersion: string | null;
    readonly supports: RuntimeSupport;
    /** Where the detection came from, such as "egg tags" or "root files". */
    readonly evidence: readonly string[];
    readonly confidence: 'high' | 'medium' | 'low';
    /** Modrinth loader names this runtime accepts, in preference order. */
    readonly loaders: readonly string[];
}

interface VariableSignal {
    readonly key: string;
    readonly value: string;
}

interface DetectionSource {
    readonly label: string;
    readonly text: string;
}

interface FileSignal {
    readonly family: RuntimeFamily | null;
    readonly engine: MinecraftEngine | null;
}

interface FamilySelection {
    readonly family: RuntimeFamily;
    readonly confidence: DetectedRuntime['confidence'];
    readonly evidence: readonly string[];
}

const ENGINE_LABELS = {
    paper: 'Paper',
    purpur: 'Purpur',
    spigot: 'Spigot',
    bukkit: 'Bukkit',
    folia: 'Folia',
    fabric: 'Fabric',
    forge: 'Forge',
    neoforge: 'NeoForge',
    quilt: 'Quilt',
    velocity: 'Velocity',
    waterfall: 'Waterfall',
    bungeecord: 'BungeeCord',
    sponge: 'Sponge',
    bedrock: 'Bedrock',
    pocketmine: 'PocketMine',
    java: 'Java',
} as const satisfies Record<MinecraftEngine, string>;

const ENGINE_PATTERNS: readonly { readonly engine: MinecraftEngine; readonly pattern: RegExp }[] = [
    { engine: 'neoforge', pattern: /\bneoforge\b|\bneoforge[-_.]/ },
    { engine: 'purpur', pattern: /\bpurpur\b|\bpurpur[-_.]/ },
    { engine: 'paper', pattern: /\bpaper\b|\bpaperclip\b|\bpaper[-_.]/ },
    { engine: 'folia', pattern: /\bfolia\b|\bfolia[-_.]/ },
    { engine: 'spigot', pattern: /\bspigot\b|\bspigot[-_.]/ },
    { engine: 'bukkit', pattern: /\bbukkit\b/ },
    { engine: 'velocity', pattern: /\bvelocity\b|\bvelocity[-_.]/ },
    { engine: 'waterfall', pattern: /\bwaterfall\b|\bwaterfall[-_.]/ },
    { engine: 'bungeecord', pattern: /\bbungee(?:cord)?\b|\bbungee[-_.]/ },
    { engine: 'quilt', pattern: /\bquilt\b|\bquilt[-_.]/ },
    { engine: 'fabric', pattern: /\bfabric\b|\bfabric[-_.]/ },
    { engine: 'forge', pattern: /\bforge\b|\bforge[-_.]/ },
    { engine: 'sponge', pattern: /\bsponge\b|\bspongeforge\b|\bspongevanilla\b/ },
    { engine: 'bedrock', pattern: /\bbedrock\b/ },
    { engine: 'pocketmine', pattern: /\bpocketmine\b|\bnukkit\b/ },
] as const;

const MINECRAFT_FAMILY =
    /\bminecraft\b|\bpaper\b|\bpurpur\b|\bspigot\b|\bbukkit\b|\bfolia\b|\bfabric\b|\bforge\b|\bneoforge\b|\bquilt\b|\bsponge\b|\bvelocity\b|\bwaterfall\b|\bbungee(?:cord)?\b|\bbedrock\b|\bpocketmine\b|\bnukkit\b|\bmc[-_ ]?version\b|\bserver[-_ ]?jarfile\b|\beula\b/;
const BUN_FAMILY = /\bbun\b|\bbunx\b|\bbunfig\b|\bbun\s+lock\b/;
const DENO_FAMILY = /\bdeno\b|\bdeno\s+(?:json|jsonc|lock)\b/;
const NODE_FAMILY = /\bnode(?:js)?\b|\bnpm\b|\bnpx\b|\byarn\b|\bpnpm\b|\bpackage[-_ ]?json\b/;
const PYTHON_FAMILY =
    /\bpython3?\b|\bpip3?\b|\bvenv\b|\bvirtualenv\b|\bdjango\b|\bflask\b|\buvicorn\b|\bgunicorn\b|\bpoetry\b|\brequirements[-_ ]?txt\b|\bpyproject\b|\bpy[-_ ]?file\b/;
const PHP_FAMILY = /\bphp\b|\blaravel\b|\bcomposer\b|\bartisan\b|\bsymfony\b|\bwordpress\b/;
const RUBY_FAMILY = /\bruby\b|\bbundler\b|\bgemfile\b|\bgems?\b|\brakefile\b|\brack\b|\bpuma\b/;
const JAVA_FAMILY =
    /\bjava\b|\bjvm\b|\bjdk\b|\bopenjdk\b|\bgraalvm\b|\bspring\b|\bquarkus\b|\btomcat\b|\bjetty\b|\bwildfly\b|\bmaven\b|\bgradle\b|\bjar\b/;
const GO_FAMILY = /\bgo\b|\bgolang\b|\bgo\s+(?:mod|run|build|test)\b/;

const NODE_STEMS = ['package.json', 'package-lock.json', 'yarn.lock', 'pnpm-lock.yaml', 'node_modules', '.nvmrc'];
const BUN_STEMS = ['bun.lock', 'bun.lockb', 'bunfig.toml'];
const DENO_STEMS = ['deno.json', 'deno.jsonc', 'deno.lock'];
const RUBY_STEMS = ['gemfile', 'gemfile.lock', 'rakefile', 'config.ru', 'app.rb'];
const PHP_STEMS = ['composer.json', 'composer.lock', 'artisan', 'index.php', 'wp-config.php', 'wp-config-sample.php'];
const GO_STEMS = ['go.mod', 'go.sum', 'main.go'];
const JAVA_STEMS = [
    'pom.xml',
    'build.gradle',
    'build.gradle.kts',
    'settings.gradle',
    'settings.gradle.kts',
    'gradlew',
    'mvnw',
    'application.properties',
    'application.yml',
];
const PYTHON_STEMS = [
    'requirements.txt',
    'pyproject.toml',
    'pipfile',
    'main.py',
    'app.py',
    'bot.py',
    'manage.py',
    'wsgi.py',
    '.python-version',
];
const MINECRAFT_STEMS = ['server.properties', 'eula.txt', 'version_history.json', 'world'];

const LOADERS_BY_ENGINE = {
    paper: ['paper', 'spigot', 'bukkit'],
    purpur: ['paper', 'spigot', 'bukkit'],
    spigot: ['paper', 'spigot', 'bukkit'],
    bukkit: ['paper', 'spigot', 'bukkit'],
    folia: ['paper', 'spigot', 'bukkit'],
    java: ['paper', 'spigot', 'bukkit'],
    velocity: ['velocity'],
    waterfall: ['waterfall', 'bungeecord'],
    bungeecord: ['waterfall', 'bungeecord'],
    fabric: ['fabric'],
    quilt: ['quilt', 'fabric'],
    forge: ['forge'],
    neoforge: ['neoforge', 'forge'],
    sponge: [],
    bedrock: [],
    pocketmine: [],
} as const satisfies Record<MinecraftEngine, readonly string[]>;

const normalize = (value: string): string =>
    value
        .toLowerCase()
        .replaceAll(/[_./:-]+/g, ' ')
        .replaceAll(/\s+/g, ' ')
        .trim();

function variableSignals(server: SdkServer): VariableSignal[] {
    const variables = server.attributes.relationships?.variables;

    if (!variables || !('data' in variables)) {
        return [];
    }

    return variables.data.map(({ attributes }) => ({
        key: attributes.env_variable,
        value: attributes.server_value ?? attributes.default_value,
    }));
}

function findEngine(text: string): MinecraftEngine | null {
    for (const { engine, pattern } of ENGINE_PATTERNS) {
        if (pattern.test(text)) {
            return engine;
        }
    }

    return null;
}

function findFamily(text: string): RuntimeFamily | null {
    if (!text) {
        return null;
    }

    if (MINECRAFT_FAMILY.test(text)) {
        return 'minecraft';
    }

    if (BUN_FAMILY.test(text)) {
        return 'bun';
    }

    if (DENO_FAMILY.test(text)) {
        return 'deno';
    }

    if (NODE_FAMILY.test(text)) {
        return 'nodejs';
    }

    if (PYTHON_FAMILY.test(text)) {
        return 'python';
    }

    if (PHP_FAMILY.test(text)) {
        return 'php';
    }

    if (RUBY_FAMILY.test(text)) {
        return 'ruby';
    }

    if (JAVA_FAMILY.test(text)) {
        return 'java';
    }

    if (GO_FAMILY.test(text)) {
        return 'go';
    }

    return null;
}

function fileSignal(fileNames: readonly string[]): FileSignal {
    const names = fileNames.map((name) => name.toLowerCase());
    const text = names.join(' ');
    const hasStem = (stems: readonly string[]) => names.some((name) => stems.includes(name));

    if (hasStem(BUN_STEMS)) {
        return { family: 'bun', engine: null };
    }

    if (hasStem(DENO_STEMS)) {
        return { family: 'deno', engine: null };
    }

    if (hasStem(RUBY_STEMS)) {
        return { family: 'ruby', engine: null };
    }

    if (hasStem(PHP_STEMS)) {
        return { family: 'php', engine: null };
    }

    if (hasStem(GO_STEMS)) {
        return { family: 'go', engine: null };
    }

    if (hasStem(JAVA_STEMS)) {
        return { family: 'java', engine: null };
    }

    if (hasStem(NODE_STEMS)) {
        return { family: 'nodejs', engine: null };
    }

    if (hasStem(PYTHON_STEMS)) {
        return { family: 'python', engine: null };
    }

    const engine = findEngine(text);

    if (engine || hasStem(MINECRAFT_STEMS)) {
        return { family: 'minecraft', engine: engine ?? 'java' };
    }

    const detected = findFamily(text);

    if (detected) {
        return { family: detected, engine: null };
    }

    return { family: null, engine: null };
}

function selectFamily(sources: readonly DetectionSource[], files: FileSignal, hint: string): FamilySelection {
    const structured = sources.find(({ text }) => findFamily(text) !== null);

    if (structured) {
        const structuredFamily = findFamily(structured.text) ?? 'generic';
        // A generic "java" egg can still be running a Minecraft server. Root files such as
        // eula.txt or server.properties are the stronger signal in that case.
        const family = structuredFamily === 'java' && files.family === 'minecraft' ? 'minecraft' : structuredFamily;

        return {
            family,
            confidence: 'high',
            evidence: [
                ...sources
                    .filter(({ text }) => {
                        const matched = findFamily(text);

                        return matched === family || matched === structuredFamily;
                    })
                    .map(({ label }) => label),
                ...(files.family === family ? ['root files'] : []),
            ],
        };
    }

    if (files.family) {
        return { family: files.family, confidence: 'medium', evidence: ['root files'] };
    }

    const hinted = findFamily(hint);

    if (hinted) {
        return { family: hinted, confidence: 'low', evidence: ['server name'] };
    }

    return { family: 'generic', confidence: 'low', evidence: [] };
}

function minecraftVersion(
    variables: readonly VariableSignal[],
    fileNames: readonly string[],
    image: string,
    invocation: string
): string | null {
    for (const { key, value } of variables) {
        if (
            /^(?:mc|minecraft|server|game|paper|fabric|forge|purpur|spigot|folia|velocity|bungee(?:cord)?|waterfall)_?(?:version|ver)$/i.test(
                key
            )
        ) {
            const match = value.match(/\b1\.\d+(?:\.\d+)?\b/);

            if (match) {
                return match[0];
            }
        }
    }

    const jarNames = variables.filter(({ key }) => /jarfile|jar_file|server_jar/i.test(key)).map(({ value }) => value);
    const text = `${jarNames.join(' ')} ${fileNames.join(' ')} ${invocation}`;
    const match = text.match(/\b1\.\d+(?:\.\d+)?\b/);

    if (match) {
        return match[0];
    }

    // Do not read the engine/container version from an image (e.g. java_17) as a game version.
    const imageMatch = image.match(/\b(?:minecraft|mc)[_.-]?(1\.\d+(?:\.\d+)?)\b/);

    return imageMatch?.[1] ?? null;
}

const RUNTIME_VERSION_PATTERNS = {
    nodejs: /\bnode(?:js)?[\s_:/@-]*v?(\d{1,2}(?:\.\d+)?)\b/,
    bun: /\bbun[\s_:/@-]*v?(\d+(?:\.\d+)+)\b/,
    deno: /\bdeno[\s_:/@-]*v?(\d+(?:\.\d+)+)\b/,
    python: /\bpython3?[\s_:/@-]*v?(\d+\.\d+(?:\.\d+)?)\b/,
    php: /\bphp[\s_:/@-]*v?(\d+\.\d+(?:\.\d+)?)\b/,
    ruby: /\bruby[\s_:/@-]*v?(\d+\.\d+(?:\.\d+)?)\b/,
    java: /\b(?:java|jdk|openjdk|graalvm)[\s_:/@-]*v?(\d{1,2}(?:\.\d+)*)\b/,
    go: /\bgo(?:lang)?[\s_:/@-]*v?(\d\.\d+(?:\.\d+)?)\b/,
} as const satisfies Record<Exclude<RuntimeFamily, 'minecraft' | 'generic'>, RegExp>;

const RUNTIME_VERSION_KEYS = {
    nodejs: /\bnode(?:js)?\b.*\bversion\b/,
    bun: /\bbun\b.*\bversion\b/,
    deno: /\bdeno\b.*\bversion\b/,
    python: /\bpython3?\b.*\bversion\b/,
    php: /\bphp\b.*\bversion\b/,
    ruby: /\bruby\b.*\bversion\b/,
    java: /\b(?:java|jdk|jvm|openjdk)\b.*\bversion\b/,
    go: /\bgo(?:lang)?\b.*\bversion\b/,
} as const satisfies Record<Exclude<RuntimeFamily, 'minecraft' | 'generic'>, RegExp>;

const ADDON_FAMILIES: ReadonlySet<RuntimeFamily> = new Set(['nodejs', 'python', 'bun', 'php', 'ruby']);

function runtimeVersionFor(family: RuntimeFamily, text: string): string | null {
    if (family === 'minecraft' || family === 'generic') {
        return null;
    }

    return text.match(RUNTIME_VERSION_PATTERNS[family])?.[1] ?? null;
}

function variableVersionFor(family: RuntimeFamily, variables: readonly VariableSignal[]): string | null {
    if (family === 'minecraft' || family === 'generic') {
        return null;
    }

    const keyPattern = RUNTIME_VERSION_KEYS[family];

    for (const { key, value } of variables) {
        if (!keyPattern.test(normalize(key))) {
            continue;
        }

        const match = value.match(/\bv?(\d+(?:\.\d+){0,3})\b/i);

        if (match?.[1]) {
            return match[1];
        }
    }

    return null;
}

function pickRuntimeVersion(
    family: RuntimeFamily,
    variables: readonly VariableSignal[],
    rawEngineText: string
): string | null {
    if (family === 'minecraft' || family === 'generic') {
        return null;
    }

    return variableVersionFor(family, variables) ?? runtimeVersionFor(family, rawEngineText);
}

function supportFor(family: RuntimeFamily, engine: MinecraftEngine | null): RuntimeSupport {
    if (ADDON_FAMILIES.has(family)) {
        return { plugins: false, mods: false, modpacks: false, addons: true };
    }

    if (family !== 'minecraft') {
        return { plugins: false, mods: false, modpacks: false, addons: false };
    }

    if (engine === 'bedrock' || engine === 'pocketmine') {
        return { plugins: false, mods: false, modpacks: false, addons: false };
    }

    if (engine === 'velocity' || engine === 'waterfall' || engine === 'bungeecord') {
        return { plugins: true, mods: false, modpacks: false, addons: false };
    }

    if (engine === 'fabric' || engine === 'quilt' || engine === 'forge' || engine === 'neoforge') {
        return { plugins: false, mods: true, modpacks: true, addons: false };
    }

    if (engine === 'sponge') {
        return { plugins: true, mods: false, modpacks: false, addons: false };
    }

    return { plugins: true, mods: false, modpacks: true, addons: false };
}

function loadersFor(family: RuntimeFamily, engine: MinecraftEngine | null): readonly string[] {
    if (family !== 'minecraft' || engine === null) {
        return [];
    }

    return LOADERS_BY_ENGINE[engine];
}

const RUNTIME_LABELS = {
    java: 'Java',
    nodejs: 'Node.js',
    bun: 'Bun',
    deno: 'Deno',
    python: 'Python',
    php: 'PHP',
    ruby: 'Ruby',
    go: 'Go',
    generic: 'Server',
} as const satisfies Record<Exclude<RuntimeFamily, 'minecraft'>, string>;

function titleFor(
    family: RuntimeFamily,
    engineLabel: string | null,
    version: string | null,
    runtimeVersion: string | null
): string {
    if (family === 'minecraft') {
        const title = `Minecraft · ${engineLabel ?? 'Java'}`;

        return version ? `${title} ${version}` : title;
    }

    const title = RUNTIME_LABELS[family];

    return runtimeVersion ? `${title} ${runtimeVersion}` : title;
}

/**
 * Works out what a server runs from information the client already receives: egg tags and
 * features, the Docker image, startup command and variables, and optionally its root files.
 * No extra API call is needed unless the caller supplies the file names from a directory listing.
 */
export function detectRuntime(server: SdkServer, fileNames: readonly string[] = []): DetectedRuntime {
    const attributes = server.attributes;
    const variables = variableSignals(server);
    const rawVariableText = variables.flatMap(({ key, value }) => [key, value]).join(' ');
    const variableText = normalize(rawVariableText);
    const sources: DetectionSource[] = [
        { label: 'egg tags', text: normalize(attributes.egg_tags.join(' ')) },
        { label: 'egg features', text: normalize((attributes.egg_features ?? []).join(' ')) },
        { label: 'Docker image', text: normalize(attributes.docker_image) },
        { label: 'startup command', text: normalize(attributes.invocation) },
        { label: 'startup variables', text: variableText },
    ];
    const files = fileSignal(fileNames);
    const hint = normalize(`${attributes.name} ${attributes.description ?? ''}`);
    const selection = selectFamily(sources, files, hint);
    const { family } = selection;
    const engineText = `${sources.map(({ text }) => text).join(' ')} ${fileNames.join(' ')}`;
    const rawEngineText = `${attributes.egg_tags.join(' ')} ${(attributes.egg_features ?? []).join(' ')} ${attributes.docker_image} ${attributes.invocation} ${rawVariableText}`;
    const engine = family === 'minecraft' ? (findEngine(engineText) ?? files.engine ?? 'java') : null;
    const version =
        family === 'minecraft'
            ? minecraftVersion(variables, fileNames, attributes.docker_image, attributes.invocation)
            : null;
    const runtimeVersion = pickRuntimeVersion(family, variables, rawEngineText);
    const engineLabel = engine ? ENGINE_LABELS[engine] : null;

    return {
        family,
        label: titleFor(family, engineLabel, version, runtimeVersion),
        engine,
        engineLabel,
        version,
        runtimeVersion,
        supports: supportFor(family, engine),
        evidence: selection.evidence,
        confidence: selection.confidence,
        loaders: loadersFor(family, engine),
    };
}
