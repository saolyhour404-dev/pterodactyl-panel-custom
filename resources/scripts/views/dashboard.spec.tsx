/** @vitest-environment jsdom */
import { act, cleanup, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeAll, expect, it, vi } from 'vitest';
import type * as ServerQueries from '@/api/account/servers/queries';
import { createExtensionTestHost, createTestServer, createTestServerCard, type ExtensionTestHost } from '@/sdk/testing';
import { registerClassicTheme } from './classic';
import { ViewFixtureProvider, View } from './View';
import { clearThemeLayers, registerViewLayer, type ViewProps } from './registry';
import './dashboard';

const useServerResourceUsage = vi.hoisted(() => vi.fn((_uuid: string, _enabled?: boolean) => ({ data: undefined })));

vi.mock('@/api/account/servers/queries', async (importOriginal) => ({
    ...(await importOriginal<typeof ServerQueries>()),
    useServerResourceUsage,
}));

let host: ExtensionTestHost | undefined;

beforeAll(() => registerClassicTheme());

afterEach(() => {
    cleanup();
    host?.dispose();
    host = undefined;
    useServerResourceUsage.mockClear();
});

async function renderInApp(children: ReactNode) {
    host = createExtensionTestHost({ path: '/' });
    const { Wrapper } = host;

    await act(async () => {
        render(children, { wrapper: Wrapper });
    });
}

it('shows a maintenance badge instead of loading stats when the node is under maintenance', async () => {
    const server = createTestServer({ name: 'Survival' });

    await renderInApp(
        <View
            name='dashboard.serverCard'
            server={{ ...server, attributes: { ...server.attributes, is_node_under_maintenance: true } }}
        />
    );

    expect(await screen.findByText('Under Maintenance')).toBeVisible();
    expect(useServerResourceUsage).toHaveBeenCalledWith(server.attributes.uuid, false);
});

it('loads stats for a server on an available node', async () => {
    const server = createTestServer({ name: 'Survival' });

    await renderInApp(<View name='dashboard.serverCard' server={server} />);

    expect(await screen.findByText('Survival')).toBeVisible();
    expect(screen.queryByText('Under Maintenance')).not.toBeInTheDocument();
    expect(useServerResourceUsage).toHaveBeenCalledWith(server.attributes.uuid, true);
});

it('gives owners power actions from list data, which carries no per-server meta', async () => {
    registerViewLayer('theme', 'theme', {
        'dashboard.serverCard': ({ model }: ViewProps<'dashboard.serverCard'>) => (
            <span>start: {String(model.permissions.start)}</span>
        ),
    });
    const server = createTestServer({ name: 'Survival' });

    try {
        await renderInApp(
            <View
                name='dashboard.serverCard'
                server={{ ...server, meta: undefined, attributes: { ...server.attributes, server_owner: true } }}
            />
        );

        expect(await screen.findByText('start: true')).toBeVisible();
    } finally {
        clearThemeLayers();
    }
});

it('renders the classic server list from a fixture, with a link and power state per row', async () => {
    await renderInApp(
        <ViewFixtureProvider fixtures={{ 'dashboard.serverList': 'servers' }}>
            <View name='dashboard.serverList' />
        </ViewFixtureProvider>
    );

    const survival = await screen.findByRole('link', { name: 'Survival' });

    expect(survival).toHaveAttribute('href', '/server/a1b2c3d4');
    expect(survival).toHaveAttribute('data-status', 'success');
    expect(survival.querySelector('[data-part="status"]')).toHaveClass('bg-success');
    expect(survival).toHaveTextContent('IP: 127.0.0.1:25565');
    expect(survival).toHaveTextContent(/CPU:\s*12\.00% \/ 100%/);
    expect(survival).toHaveTextContent(/RAM:\s*256 MiB \/ 1 GiB/);
    expect(survival).toHaveTextContent(/Disk:\s*512 MiB \/ 2 GiB/);
    expect(survival).toHaveTextContent('Manage server');
    expect(screen.getByRole('link', { name: 'Creative' }).querySelector('[data-part="status"]')).toHaveClass(
        'bg-destructive'
    );
    expect(screen.getByRole('switch')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Customize game card for Survival' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')[0]).toHaveAttribute('data-card-local-layout', 'inherit');
});

it('shows admin server and egg banners before local customization', async () => {
    const managed = createTestServer({
        identifier: 'managed',
        uuid: '22222222-2222-4222-8222-222222222222',
        name: 'Managed',
        bannerUrl: 'https://cdn.example.test/banners/server.jpg',
        eggBannerUrl: 'https://cdn.example.test/banners/egg.jpg',
    });
    const eggOnly = createTestServer({
        identifier: 'egg-only',
        uuid: '33333333-3333-4333-8333-333333333333',
        name: 'Egg only',
        eggBannerUrl: 'https://cdn.example.test/banners/egg.jpg',
    });

    await renderInApp(
        <ViewFixtureProvider
            models={{
                'dashboard.serverList': {
                    servers: [
                        {
                            ...createTestServerCard({
                                identifier: managed.attributes.identifier,
                                uuid: managed.attributes.uuid,
                                name: 'Managed',
                            }),
                            server: managed,
                        },
                        {
                            ...createTestServerCard({
                                identifier: eggOnly.attributes.identifier,
                                uuid: eggOnly.attributes.uuid,
                                name: 'Egg only',
                            }),
                            server: eggOnly,
                        },
                    ],
                    totals: { servers: 2, runningOnPage: 2, offlineOnPage: 0 },
                    loading: false,
                    pagination: { total: 2, count: 2, perPage: 50, currentPage: 1, totalPages: 1 },
                    scope: 'mine',
                    canViewOthers: false,
                    canCreateServers: false,
                    actions: { setPage: () => {}, setScope: () => {} },
                },
            }}
        >
            <View name='dashboard.serverList' />
        </ViewFixtureProvider>
    );

    const managedLink = await screen.findByRole('link', { name: 'Managed' });
    const eggLink = screen.getByRole('link', { name: 'Egg only' });

    expect(managedLink.querySelector('img')).toHaveAttribute('src', 'https://cdn.example.test/banners/server.jpg');
    expect(eggLink.querySelector('img')).toHaveAttribute('src', 'https://cdn.example.test/banners/egg.jpg');
    expect(screen.queryByRole('button', { name: 'Customize banner for Managed' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Customize banner for Egg only' })).not.toBeInTheDocument();
});

it('shows a detected-runtime default banner when no admin banner is configured', async () => {
    const server = createTestServer({
        identifier: 'survival-default',
        uuid: '44444444-4444-4444-8444-444444444444',
        name: 'Survival default',
        eggTags: ['minecraft', 'paper'],
    });

    await renderInApp(
        <ViewFixtureProvider
            models={{
                'dashboard.serverList': {
                    servers: [
                        {
                            ...createTestServerCard({
                                identifier: server.attributes.identifier,
                                uuid: server.attributes.uuid,
                                name: server.attributes.name,
                            }),
                            server,
                        },
                    ],
                    totals: { servers: 1, runningOnPage: 1, offlineOnPage: 0 },
                    loading: false,
                    pagination: { total: 1, count: 1, perPage: 50, currentPage: 1, totalPages: 1 },
                    scope: 'mine',
                    canViewOthers: false,
                    canCreateServers: false,
                    actions: { setPage: () => {}, setScope: () => {} },
                },
            }}
        >
            <View name='dashboard.serverList' />
        </ViewFixtureProvider>
    );

    const link = await screen.findByRole('link', { name: 'Survival default' });

    expect(link.querySelector('img')).toHaveAttribute(
        'src',
        'https://cdn.tepapsor.site/minecraft-key-art-feature.avif'
    );
    expect(screen.getByRole('button', { name: 'Customize game card for Survival default' })).toBeInTheDocument();
});

it('shows the empty state and the dashboard error from fixtures', async () => {
    await renderInApp(
        <ViewFixtureProvider fixtures={{ 'dashboard.serverList': 'empty', 'page.dashboard': 'error' }}>
            <View name='dashboard.serverList' />
            <View name='page.dashboard' />
        </ViewFixtureProvider>
    );

    expect(await screen.findByText('No servers yet')).toBeVisible();
    expect(screen.queryByRole('switch')).not.toBeInTheDocument();
    expect(screen.getByText('Request failed with status code 500.')).toBeVisible();
});
