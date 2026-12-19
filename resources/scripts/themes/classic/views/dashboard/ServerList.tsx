import { useState } from 'react';
import { Activity, Palette, PowerOff, Server as ServerIcon, type LucideIcon } from 'lucide-react';
import {
    cn,
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
    NewLinkButton,
    PageHeading,
    PanelLink,
    Pagination,
    Spinner,
    Switch,
} from '@/sdk';
import { Slot, View, type ServerListItem, type ServerListModel, type ViewProps } from '@/sdk/theme';
import BannerCustomizer from '../server/toolkit/BannerCustomizer';
import { defaultBannerUrlFor, isDefaultBanner, isRemoteImageUrl } from '../server/toolkit/banners';
import { useServerCardPreferences } from '../server/toolkit/cardPreferences';
import { BannerBackdrop, useServerBanner } from '../server/toolkit/ServerBanner';
import { serverTone } from './status';

function ServerRow({ item }: { item: ServerListItem }) {
    const { server } = item;
    const [bannerOpen, setBannerOpen] = useState(false);
    const { banner, saveBanner } = useServerBanner(item.uuid);
    const { preferences, savePreferences } = useServerCardPreferences(item.uuid);
    const adminBannerUrl =
        [server.attributes.banner_url, server.attributes.egg_banner_url].find(isRemoteImageUrl) ?? null;
    const defaultBannerUrl = defaultBannerUrlFor(server);
    const bannerImageUrl = adminBannerUrl ?? (isDefaultBanner(banner, item.uuid) ? defaultBannerUrl : null);
    const tone = serverTone(item.state);

    return (
        <article
            data-card-root
            data-card-status={tone}
            data-card-local-layout={preferences.layout}
            data-card-local-surface={preferences.surface}
            data-card-show-runtime={preferences.showRuntime ? 'true' : 'false'}
            data-card-show-description={preferences.showDescription ? 'true' : 'false'}
            data-card-show-address={preferences.showAddress ? 'true' : 'false'}
            data-card-show-metrics={preferences.showMetrics ? 'true' : 'false'}
            className='relative overflow-hidden rounded-2xl border border-border bg-terminal text-terminal-foreground shadow-xs transition-[border-color,box-shadow] duration-200 hover:border-primary/25 hover:shadow-lg'
        >
            <PanelLink
                destination={{ to: '/server/$id', params: { id: item.identifier } }}
                aria-label={item.name}
                data-status={tone}
                className='group relative block text-terminal-foreground no-underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary'
            >
                <span data-card-backdrop aria-hidden className='absolute inset-0'>
                    <BannerBackdrop
                        setting={banner}
                        imageUrl={bannerImageUrl}
                        className='transition-transform duration-500 ease-out group-hover:scale-[1.02]'
                    />
                </span>
                <span data-card-part='shade' aria-hidden className='absolute inset-0 bg-terminal/60' />
                <span
                    data-card-part='scrim'
                    aria-hidden
                    className='absolute inset-0 bg-linear-to-t from-terminal/90 via-terminal/20 to-terminal/10'
                />
                <div data-card-content className='relative flex min-h-[17.5rem] flex-col p-5 sm:p-6'>
                    <Slot name='dashboard.serverRow.before' data={server} />
                    <View name='dashboard.serverCard' server={server} />
                    <Slot name='dashboard.serverRow.metrics.after' data={server} />
                    <Slot name='dashboard.serverRow.after' data={server} />
                    <div
                        data-card-manage
                        className='mt-5 flex h-9 w-full shrink-0 items-center justify-center rounded-lg border border-terminal-foreground/20 bg-terminal/25 px-4 text-center text-sm font-semibold text-terminal-foreground shadow-xs backdrop-blur-sm transition-colors group-hover:border-terminal-foreground/35 group-hover:bg-terminal/45'
                    >
                        Manage server
                    </div>
                </div>
            </PanelLink>
            <button
                type='button'
                aria-label={`Customize game card for ${item.name}`}
                title='Customize game card'
                data-card-banner-button
                onClick={() => setBannerOpen(true)}
                className='absolute right-5 top-5 z-30 inline-flex size-8 items-center justify-center rounded-full border border-terminal-foreground/20 bg-terminal/45 text-terminal-foreground/85 shadow-sm backdrop-blur transition-colors hover:bg-terminal/80 hover:text-terminal-foreground focus-visible:outline-offset-2 sm:right-6 sm:top-6'
            >
                <Palette aria-hidden className='size-3.5' />
            </button>
            <BannerCustomizer
                open={bannerOpen}
                uuid={item.uuid}
                serverName={item.name}
                banner={banner}
                defaultImageUrl={defaultBannerUrl}
                bannerLocked={adminBannerUrl !== null}
                preferences={preferences}
                onClose={() => setBannerOpen(false)}
                onChange={saveBanner}
                onPreferencesChange={savePreferences}
            />
        </article>
    );
}

const summaryTone = {
    accent: 'bg-accent text-accent-foreground',
    success: 'bg-success/10 text-success',
    muted: 'bg-secondary text-muted-foreground',
} as const;

function SummaryCard({
    icon: SummaryIcon,
    label,
    value,
    hint,
    tone,
}: {
    icon: LucideIcon;
    label: string;
    value: number;
    hint: string;
    tone: keyof typeof summaryTone;
}) {
    return (
        <div className='flex items-center gap-3.5 rounded-xl border border-border bg-card p-3 shadow-xs sm:p-4'>
            <span
                className={cn(
                    'hidden size-10 shrink-0 items-center justify-center rounded-xl sm:flex',
                    summaryTone[tone]
                )}
            >
                <SummaryIcon aria-hidden className='size-4.5' />
            </span>
            <div className='min-w-0'>
                <p className='text-xs font-medium text-muted-foreground'>{label}</p>
                <p className='mt-0.5 text-xl font-semibold leading-none tracking-tight tabular-nums text-foreground sm:text-2xl'>
                    {value}
                </p>
                <p className='mt-1.5 hidden truncate text-xs text-muted-foreground sm:block'>{hint}</p>
            </div>
        </div>
    );
}

function NoServers({ model }: { model: ServerListModel }) {
    const others = model.scope === 'others';

    return (
        <Empty className='border border-border bg-card'>
            <EmptyHeader>
                <EmptyMedia variant='icon'>
                    <ServerIcon />
                </EmptyMedia>
                <EmptyTitle>{others ? 'No other servers' : 'No servers yet'}</EmptyTitle>
                <EmptyDescription>
                    {others
                        ? 'There are no servers owned by other users.'
                        : 'Servers you own or are invited to will appear here.'}
                </EmptyDescription>
            </EmptyHeader>
            {model.canCreateServers && (
                <EmptyContent>
                    <NewLinkButton to='/panel/servers/new'>New server</NewLinkButton>
                </EmptyContent>
            )}
        </Empty>
    );
}

export default function ServerList({ model, className }: ViewProps<'dashboard.serverList'>) {
    const others = model.scope === 'others';
    const { pagination } = model;
    const hasMultiplePages = (pagination?.totalPages ?? 1) > 1;

    return (
        <div className={className}>
            <PageHeading
                title='Servers'
                description={
                    others
                        ? 'Servers owned by other users across your panel.'
                        : 'Monitor usage and open a server to pick up where you left off.'
                }
                actions={
                    model.canViewOthers && (
                        <div className='inline-flex items-center rounded-xl border border-border bg-card px-3 py-2 shadow-xs'>
                            <Switch
                                checked={others}
                                onChange={() => model.actions.setScope(others ? 'mine' : 'others')}
                                label={others ? "Showing others' servers" : 'Showing your servers'}
                                controlPosition='end'
                                className='gap-2'
                            />
                        </div>
                    )
                }
            />
            <Slot name='dashboard.before' />

            {model.servers.length > 0 && (
                <div data-card-summary-grid className='mb-6 grid grid-cols-3 gap-2.5 sm:gap-3'>
                    <SummaryCard
                        icon={ServerIcon}
                        label='Total servers'
                        value={model.totals.servers}
                        hint={others ? 'Across the panel' : 'In your workspace'}
                        tone='accent'
                    />
                    <SummaryCard
                        icon={Activity}
                        label='Running'
                        value={model.totals.runningOnPage}
                        hint={hasMultiplePages ? 'On this page' : 'Online and running'}
                        tone='success'
                    />
                    <SummaryCard
                        icon={PowerOff}
                        label='Offline'
                        value={model.totals.offlineOnPage}
                        hint={hasMultiplePages ? 'On this page' : 'Not running right now'}
                        tone='muted'
                    />
                </div>
            )}

            {pagination ? (
                <Pagination
                    data={{
                        data: [...model.servers],
                        meta: {
                            pagination: {
                                total: pagination.total,
                                count: pagination.count,
                                per_page: pagination.perPage,
                                current_page: pagination.currentPage,
                                total_pages: pagination.totalPages,
                            },
                        },
                    }}
                    onPageSelect={model.actions.setPage}
                >
                    {({ items }) =>
                        items.length > 0 ? (
                            <div data-card-grid className='flex flex-col gap-3'>
                                {items.map((item) => (
                                    <ServerRow key={item.uuid} item={item} />
                                ))}
                            </div>
                        ) : (
                            <NoServers model={model} />
                        )
                    }
                </Pagination>
            ) : (
                <Spinner centered size='large' />
            )}
            <Slot name='dashboard.after' />
        </div>
    );
}
