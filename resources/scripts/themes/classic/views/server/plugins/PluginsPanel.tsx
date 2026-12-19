import { useMemo, useState } from 'react';
import { Archive, Blocks, PackageOpen, Puzzle, type LucideIcon } from 'lucide-react';
import { Badge, cn, type ServerPluginsModel } from '@/sdk';
import type { UiTone } from '@/sdk/theme';
import { addonsForFamily, type RuntimeAddon } from './catalog';
import { detectRuntime, type DetectedRuntime } from './detect';
import ModpackInstaller from './ModpackInstaller';
import ModrinthBrowser from './ModrinthBrowser';
import RuntimeAddons from './RuntimeAddons';
import { RuntimeIcon } from './RuntimeIcon';

type TabId = 'plugins' | 'mods' | 'modpacks' | 'addons';

interface PluginTab {
    readonly id: TabId;
    readonly label: string;
    readonly icon: LucideIcon;
}

interface PluginsAccess {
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

function tabsFor(runtime: DetectedRuntime): PluginTab[] {
    const tabs: PluginTab[] = [];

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

    return 'No runtime was detected yet. Plugin detection recognises Minecraft Java, Node.js, Bun, Deno, Python, PHP, Ruby, Go and Java servers. Add a descriptive egg tag or choose an egg for one of those runtimes to unlock tailored plugins and add-ons.';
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

function PluginTabs({
    tabs,
    activeTab,
    onSelect,
}: {
    tabs: readonly PluginTab[];
    activeTab: TabId;
    onSelect: (tab: TabId) => void;
}) {
    return (
        <div
            role='tablist'
            aria-label='Plugin sections'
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
                        id={`plugins-tab-${tab.id}`}
                        aria-selected={active}
                        aria-controls='plugins-tabpanel'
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
    access: PluginsAccess;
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

function PluginTabContent({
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
    access: PluginsAccess;
    addons: readonly RuntimeAddon[];
    onInstalled: () => void;
}) {
    return (
        <div role='tabpanel' id='plugins-tabpanel' aria-labelledby={`plugins-tab-${activeTab}`} className='p-5'>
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
                <p className='text-sm font-medium text-foreground'>No plugin tools for this server yet</p>
                <p className='mt-1.5 max-w-3xl text-sm leading-relaxed text-muted-foreground'>
                    {emptyMessageFor(runtime)}
                </p>
            </div>
        </div>
    );
}

export default function PluginsPanel({ model }: { model: ServerPluginsModel }) {
    const { server, fileNames, scanning, readError, refreshFiles } = model;
    const uuid = server.attributes.uuid;
    const runtime = useMemo(() => detectRuntime(server, fileNames), [server, fileNames]);
    const tabs = tabsFor(runtime);
    const [selectedTab, setSelectedTab] = useState<TabId | null>(null);
    const activeTab = tabs.find((tab) => tab.id === selectedTab)?.id ?? tabs[0]?.id ?? null;
    const permissions = server.meta?.is_server_owner ? ['*'] : (server.meta?.user_permissions ?? []);
    const access: PluginsAccess = {
        canManageFiles: permitted(permissions, 'file.create') && permitted(permissions, 'file.update'),
        canUseConsole: permitted(permissions, 'control.console'),
        existingNames: new Set(fileNames),
    };
    const addons = addonsForFamily(runtime.family);

    return (
        <div
            id='server-plugins-panel'
            className='overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xs'
        >
            <DetectionSummary runtime={runtime} scanning={scanning} />

            {readError && (
                <p className='border-t border-border px-5 py-3 text-xs text-muted-foreground'>
                    Root files could not be read (File Read permission may be missing), so detection uses server
                    metadata only.
                </p>
            )}

            {tabs.length === 0 || activeTab === null ? (
                <NoTools runtime={runtime} />
            ) : (
                <>
                    <PluginTabs tabs={tabs} activeTab={activeTab} onSelect={setSelectedTab} />
                    <PluginTabContent
                        activeTab={activeTab}
                        runtime={runtime}
                        uuid={uuid}
                        access={access}
                        addons={addons}
                        onInstalled={refreshFiles}
                    />
                </>
            )}
        </div>
    );
}
