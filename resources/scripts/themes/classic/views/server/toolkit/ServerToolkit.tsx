import { useMemo, useState } from 'react';
import { Archive, Blocks, ChevronDown, ChevronUp, PackageOpen, Puzzle, Wrench, type LucideIcon } from 'lucide-react';
import { Badge, Button, cn, useServerFiles, type SdkServer } from '@/sdk';
import type { UiTone } from '@/sdk/theme';
import { addonsForFamily, type RuntimeAddon } from './catalog';
import { detectRuntime, type DetectedRuntime } from './detect';
import ModpackInstaller from './ModpackInstaller';
import ModrinthBrowser from './ModrinthBrowser';
import RuntimeAddons from './RuntimeAddons';
import { RuntimeIcon } from './RuntimeIcon';

type TabId = 'plugins' | 'mods' | 'modpacks' | 'addons';

interface ToolkitTab {
    readonly id: TabId;
    readonly label: string;
    readonly icon: LucideIcon;
}

interface ToolkitAccess {
    readonly canManageFiles: boolean;
    readonly canUseConsole: boolean;
    readonly existingNames: ReadonlySet<string>;
}

function permitted(permissions: readonly string[], permission: string): boolean {
    if (permissions.includes('*') || permissions.includes(permission)) {
        return true;
    }

    const prefix = permission.slice(0, permission.lastIndexOf('.'));

    return permissions.includes(`${prefix}.*`);
}

function tabsFor(runtime: DetectedRuntime): ToolkitTab[] {
    const tabs: ToolkitTab[] = [];

    if (runtime.supports.plugins) {
        tabs.push({ id: 'plugins', label: 'Plugins', icon: Puzzle });
    }

    if (runtime.supports.mods) {
        tabs.push({ id: 'mods', label: 'Mods', icon: PackageOpen });
    }

    if (runtime.supports.modpacks) {
        tabs.push({ id: 'modpacks', label: 'Modpacks', icon: Archive });
    }

    if (runtime.supports.addons) {
        tabs.push({ id: 'addons', label: 'Add-ons', icon: Blocks });
    }

    return tabs;
}

function addonSummary(runtime: DetectedRuntime): string {
    if (runtime.family === 'nodejs' || runtime.family === 'python') {
        return 'Browser, media and developer add-ons';
    }

    if (runtime.family === 'bun') {
        return 'Browser and developer add-ons';
    }

    return 'Curated developer add-ons';
}

function summaryFor(runtime: DetectedRuntime): string {
    const parts: string[] = [];

    if (runtime.supports.plugins) {
        parts.push('Plugins');
    }

    if (runtime.supports.mods) {
        parts.push('Mods');
    }

    if (runtime.supports.modpacks) {
        parts.push('Modpacks');
    }

    if (runtime.supports.addons) {
        parts.push(addonSummary(runtime));
    }

    return parts.join(' · ');
}

function confidenceTone(confidence: DetectedRuntime['confidence']): UiTone {
    if (confidence === 'high') {
        return 'success';
    }

    if (confidence === 'medium') {
        return 'info';
    }

    return 'warning';
}

function confidenceLabel(confidence: DetectedRuntime['confidence']): string {
    if (confidence === 'high') {
        return 'High confidence';
    }

    if (confidence === 'medium') {
        return 'Medium confidence';
    }

    return 'Low confidence';
}

function toolkitLead(runtime: DetectedRuntime, summary: string): string {
    if (runtime.family === 'generic') {
        return 'Open the toolkit and scan this server for matching plugins, modpacks and add-ons.';
    }

    if (!summary) {
        return runtime.label;
    }

    return `${runtime.label} · ${summary}`;
}

function emptyMessageFor(runtime: DetectedRuntime): string {
    if (runtime.family === 'minecraft') {
        return 'Automatic installs currently cover Minecraft Java servers using Paper, Purpur, Spigot, Fabric, Forge, NeoForge, Quilt, Velocity, Waterfall and BungeeCord. Bedrock and PocketMine servers manage extensions separately.';
    }

    if (runtime.family === 'java') {
        return 'This looks like a JVM application rather than a Minecraft server, so Minecraft plugin installers are hidden. Java-specific add-ons are not curated yet; manage dependencies with Maven, Gradle or the tools your egg provides.';
    }

    if (runtime.family === 'deno' || runtime.family === 'go') {
        return `Auto-detection recognises ${runtime.label}, but there are no curated add-on commands for it yet. You can still use its package manager from the server console.`;
    }

    return 'No runtime was detected yet. The toolkit recognises Minecraft Java, Node.js, Bun, Deno, Python, PHP, Ruby, Go and Java servers. Add a descriptive egg tag or choose an egg for one of those runtimes to unlock tailored tools.';
}

function detectionText(runtime: DetectedRuntime): string {
    return runtime.evidence.length > 0
        ? `Detected from ${runtime.evidence.join(', ')}.`
        : 'No runtime signals found yet.';
}

function DetectionSummary({ runtime, scanning }: { runtime: DetectedRuntime; scanning: boolean }) {
    return (
        <div className='flex flex-wrap items-center justify-between gap-3 bg-secondary/25 px-5 py-4'>
            <div className='flex min-w-0 items-center gap-3'>
                <span className='flex size-9 shrink-0 items-center justify-center rounded-lg bg-card text-primary shadow-xs ring-1 ring-border'>
                    <RuntimeIcon runtime={runtime} className='size-4' />
                </span>
                <div className='min-w-0'>
                    <p className='truncate text-sm font-medium text-foreground'>{runtime.label}</p>
                    <p className='mt-0.5 text-xs text-muted-foreground'>
                        {detectionText(runtime)}
                        {scanning && ' Scanning server files…'}
                    </p>
                </div>
            </div>
            <Badge tone={confidenceTone(runtime.confidence)} variant='soft' size='sm'>
                {confidenceLabel(runtime.confidence)}
            </Badge>
        </div>
    );
}

function ToolkitTabs({
    tabs,
    activeTab,
    onSelect,
}: {
    tabs: readonly ToolkitTab[];
    activeTab: TabId;
    onSelect: (tab: TabId) => void;
}) {
    return (
        <div
            role='tablist'
            aria-label='Server toolkit sections'
            className='flex gap-1 overflow-x-auto border-b border-border px-5'
        >
            {tabs.map((tab) => {
                const Glyph = tab.icon;
                const active = tab.id === activeTab;

                return (
                    <button
                        key={tab.id}
                        type='button'
                        role='tab'
                        id={`toolkit-tab-${tab.id}`}
                        aria-selected={active}
                        aria-controls='toolkit-tabpanel'
                        onClick={() => onSelect(tab.id)}
                        className={cn(
                            '-mb-px inline-flex shrink-0 cursor-pointer items-center gap-2 border-b-2 bg-transparent px-3 py-3 text-sm font-medium transition-colors',
                            active
                                ? 'border-primary text-foreground'
                                : 'border-transparent text-muted-foreground hover:text-foreground'
                        )}
                    >
                        <Glyph aria-hidden className='size-4' />
                        {tab.label}
                    </button>
                );
            })}
        </div>
    );
}

function ModrinthTab({
    projectType,
    runtime,
    uuid,
    access,
    onInstalled,
}: {
    projectType: 'plugin' | 'mod';
    runtime: DetectedRuntime;
    uuid: string;
    access: ToolkitAccess;
    onInstalled: () => void;
}) {
    return (
        <ModrinthBrowser
            runtime={runtime}
            uuid={uuid}
            projectType={projectType}
            canInstall={access.canManageFiles}
            existingNames={access.existingNames}
            onInstalled={onInstalled}
        />
    );
}

function ToolkitTabContent({
    activeTab,
    runtime,
    uuid,
    access,
    addons,
    onInstalled,
}: {
    activeTab: TabId;
    runtime: DetectedRuntime;
    uuid: string;
    access: ToolkitAccess;
    addons: readonly RuntimeAddon[];
    onInstalled: () => void;
}) {
    return (
        <div role='tabpanel' id='toolkit-tabpanel' aria-labelledby={`toolkit-tab-${activeTab}`} className='p-5'>
            {activeTab === 'plugins' && (
                <ModrinthTab
                    projectType='plugin'
                    runtime={runtime}
                    uuid={uuid}
                    access={access}
                    onInstalled={onInstalled}
                />
            )}
            {activeTab === 'mods' && (
                <ModrinthTab
                    projectType='mod'
                    runtime={runtime}
                    uuid={uuid}
                    access={access}
                    onInstalled={onInstalled}
                />
            )}
            {activeTab === 'modpacks' && (
                <ModpackInstaller uuid={uuid} canInstall={access.canManageFiles} onInstalled={onInstalled} />
            )}
            {activeTab === 'addons' && (
                <RuntimeAddons runtime={runtime} uuid={uuid} addons={addons} canUseConsole={access.canUseConsole} />
            )}
        </div>
    );
}

function NoTools({ runtime }: { runtime: DetectedRuntime }) {
    return (
        <div className='p-5'>
            <div className='rounded-xl border border-dashed border-border bg-secondary/25 p-5'>
                <p className='text-sm font-medium text-foreground'>No one-click tools for this server yet</p>
                <p className='mt-1.5 max-w-3xl text-sm leading-relaxed text-muted-foreground'>
                    {emptyMessageFor(runtime)}
                </p>
            </div>
        </div>
    );
}

function ServerToolkitPanel({ server }: { server: SdkServer }) {
    const uuid = server.attributes.uuid;
    const rootQuery = useServerFiles(uuid, '/');
    const rootFiles = rootQuery.data?.data;
    const fileNames = useMemo(() => (rootFiles ?? []).map(({ attributes }) => attributes.name), [rootFiles]);
    const runtime = useMemo(() => detectRuntime(server, fileNames), [server, fileNames]);
    const tabs = tabsFor(runtime);
    const [selectedTab, setSelectedTab] = useState<TabId | null>(null);
    const activeTab = tabs.find((tab) => tab.id === selectedTab)?.id ?? tabs[0]?.id ?? null;
    const permissions = server.meta?.is_server_owner ? ['*'] : (server.meta?.user_permissions ?? []);
    const access: ToolkitAccess = {
        canManageFiles: permitted(permissions, 'file.create') && permitted(permissions, 'file.update'),
        canUseConsole: permitted(permissions, 'control.console'),
        existingNames: new Set(fileNames),
    };
    const addons = addonsForFamily(runtime.family);

    return (
        <div id='server-toolkit-panel' className='border-t border-border'>
            <DetectionSummary runtime={runtime} scanning={rootQuery.isFetching} />

            {rootQuery.isError && (
                <p className='border-t border-border px-5 py-3 text-xs text-muted-foreground'>
                    Root files could not be read (File Read permission may be missing), so detection uses server
                    metadata only.
                </p>
            )}

            {tabs.length === 0 || activeTab === null ? (
                <NoTools runtime={runtime} />
            ) : (
                <>
                    <ToolkitTabs tabs={tabs} activeTab={activeTab} onSelect={setSelectedTab} />
                    <ToolkitTabContent
                        activeTab={activeTab}
                        runtime={runtime}
                        uuid={uuid}
                        access={access}
                        addons={addons}
                        onInstalled={() => void rootQuery.refetch()}
                    />
                </>
            )}
        </div>
    );
}

export default function ServerToolkit({ server }: { server: SdkServer }) {
    const [open, setOpen] = useState(false);
    const runtime = detectRuntime(server);
    const summary = summaryFor(runtime);

    return (
        <section className='mt-4 rounded-xl border border-border bg-card text-card-foreground shadow-xs'>
            <div className='flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between'>
                <div className='flex min-w-0 items-start gap-3.5'>
                    <span className='flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground'>
                        <Wrench aria-hidden className='size-4.5' />
                    </span>
                    <div className='min-w-0'>
                        <div className='flex flex-wrap items-center gap-2'>
                            <h2 className='font-header text-base font-semibold tracking-tight text-foreground'>
                                Server toolkit
                            </h2>
                            <Badge tone='success' variant='soft' size='sm'>
                                Auto-detected
                            </Badge>
                        </div>
                        <p className='mt-1 text-sm leading-relaxed text-muted-foreground'>
                            {toolkitLead(runtime, summary)}
                        </p>
                    </div>
                </div>
                <Button
                    type='button'
                    isSecondary
                    className='shrink-0 self-start sm:self-auto'
                    aria-expanded={open}
                    aria-controls='server-toolkit-panel'
                    onClick={() => setOpen((value) => !value)}
                >
                    {open ? 'Close toolkit' : 'Open toolkit'}
                    {open ? (
                        <ChevronUp aria-hidden className='size-4' />
                    ) : (
                        <ChevronDown aria-hidden className='size-4' />
                    )}
                </Button>
            </div>
            {open && <ServerToolkitPanel server={server} />}
        </section>
    );
}
