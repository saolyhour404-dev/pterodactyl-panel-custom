/** @vitest-environment jsdom */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AxiosResponse } from 'axios';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { http, type ServerPluginsModel } from '@/sdk';
import { renderView } from '@/sdk/testing';
import { addonsForFamily, RUNTIME_ADDONS } from '@/themes/classic/views/server/plugins/catalog';
import { detectRuntime } from '@/themes/classic/views/server/plugins/detect';
import ModpackInstaller from '@/themes/classic/views/server/plugins/ModpackInstaller';
import ModrinthBrowser, { installModrinthProject } from '@/themes/classic/views/server/plugins/ModrinthBrowser';
import PluginsPanel from '@/themes/classic/views/server/plugins/PluginsPanel';
import RuntimeAddons from '@/themes/classic/views/server/plugins/RuntimeAddons';
import { createTestServer } from '@/views/fixtures';

const uuid = '11111111-1111-4111-8111-111111111111';
const paper = detectRuntime(createTestServer({ eggTags: ['minecraft', 'paper'] }));
const node = detectRuntime(createTestServer({ eggTags: ['nodejs'] }));

const luckperms = {
    project_id: 'luckperms',
    slug: 'luckperms',
    title: 'LuckPerms',
    description: 'A permissions plugin for Minecraft servers.',
    icon_url: null,
    downloads: 1_200_000,
    categories: ['management', 'utility'],
};

const version = {
    name: 'LuckPerms 5.4.3',
    version_number: '5.4.3',
    game_versions: ['1.21.1'],
    loaders: ['paper'],
    files: [
        {
            url: 'https://cdn.modrinth.com/data/luckperms/LuckPerms-5.4.3.jar',
            filename: 'LuckPerms-5.4.3.jar',
            primary: true,
        },
    ],
};

function mockPost() {
    return vi.spyOn(http, 'post').mockResolvedValue({ data: undefined } as AxiosResponse);
}

type ResponseBody =
    | readonly (typeof version)[]
    | { readonly hits: readonly (typeof luckperms)[] }
    | { readonly error: string };

function jsonResponse(body: ResponseBody, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('Modrinth installs through Wings', () => {
    it('asks for a compatible version, creates the folder and pulls the primary file', async () => {
        const fetcher = vi.fn().mockResolvedValue(jsonResponse([version]));

        vi.stubGlobal('fetch', fetcher);
        const post = mockPost();
        const runtime = { ...paper, version: '1.21.1', loaders: ['paper', 'spigot', 'bukkit'] };

        const result = await installModrinthProject({
            uuid,
            runtime,
            projectType: 'plugin',
            projectId: 'luckperms',
            existingNames: new Set(),
        });

        const requested = new URL(String(fetcher.mock.calls[0]?.[0]));

        expect(requested.pathname).toBe('/v2/project/luckperms/version');
        expect(JSON.parse(requested.searchParams.get('loaders') ?? '[]')).toEqual(['paper', 'spigot', 'bukkit']);
        expect(JSON.parse(requested.searchParams.get('game_versions') ?? '[]')).toEqual(['1.21.1']);
        expect(post).toHaveBeenNthCalledWith(1, `/api/client/servers/${uuid}/files/create-folder`, {
            root: '/',
            name: 'plugins',
        });
        expect(post.mock.calls[1]?.[0]).toBe(`/api/client/servers/${uuid}/files/pull`);
        expect(post.mock.calls[1]?.[1]).toMatchObject({
            url: version.files[0].url,
            directory: '/plugins',
            filename: 'LuckPerms-5.4.3.jar',
            foreground: true,
        });
        expect(result).toEqual({ filename: 'LuckPerms-5.4.3.jar', version: '5.4.3', directory: 'plugins' });
    });

    it('skips folder creation when the server already lists the target and uses /mods for mods', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([version])));
        const post = mockPost();
        const fabric = detectRuntime(createTestServer({ eggTags: ['minecraft', 'fabric'] }));

        await installModrinthProject({
            uuid,
            runtime: fabric,
            projectType: 'mod',
            projectId: 'sodium',
            existingNames: new Set(['mods']),
        });

        expect(post).toHaveBeenCalledTimes(1);
        expect(post.mock.calls[0]?.[0]).toBe(`/api/client/servers/${uuid}/files/pull`);
        expect(post.mock.calls[0]?.[1]).toMatchObject({ directory: '/mods', filename: 'LuckPerms-5.4.3.jar' });
    });

    it('explains when no build matches the server instead of downloading a wrong file', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse([])));
        const post = mockPost();

        await expect(
            installModrinthProject({ uuid, runtime: paper, projectType: 'plugin', projectId: 'luckperms' })
        ).rejects.toThrow(/No compatible build was found/);
        expect(post).not.toHaveBeenCalled();
    });

    it('shows a clear error when Modrinth is unavailable', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ error: 'unavailable' }, 503)));
        const post = mockPost();

        await expect(
            installModrinthProject({ uuid, runtime: paper, projectType: 'plugin', projectId: 'luckperms' })
        ).rejects.toThrow(/HTTP 503/);
        expect(post).not.toHaveBeenCalled();
    });
});

describe('plugins interface', () => {
    it('searches Modrinth, installs a plugin and marks it installed', async () => {
        const fetcher = vi.fn(async (input: RequestInfo | URL) => {
            const url = String(input);

            return url.includes('/search') ? jsonResponse({ hits: [luckperms] }) : jsonResponse([version]);
        });

        vi.stubGlobal('fetch', fetcher);
        const post = mockPost();
        const onInstalled = vi.fn();

        render(
            <ModrinthBrowser
                runtime={paper}
                uuid={uuid}
                projectType='plugin'
                canInstall
                existingNames={new Set(['plugins'])}
                onInstalled={onInstalled}
            />
        );

        expect(await screen.findByRole('link', { name: /LuckPerms/ })).toHaveAttribute(
            'href',
            'https://modrinth.com/plugin/luckperms'
        );
        expect(screen.getByText('1.2M downloads')).toBeVisible();

        fireEvent.click(screen.getByRole('button', { name: 'Install' }));

        expect(await screen.findByRole('button', { name: 'Installed' })).toBeDisabled();
        expect(onInstalled).toHaveBeenCalledOnce();
        expect(post).toHaveBeenCalledOnce();
        expect(post.mock.calls[0]?.[1]).toMatchObject({ directory: '/plugins', filename: 'LuckPerms-5.4.3.jar' });
    });

    it('keeps the catalog browseable but disables install when file permissions are missing', async () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ hits: [luckperms] })));
        render(<ModrinthBrowser runtime={paper} uuid={uuid} projectType='plugin' canInstall={false} />);

        expect(await screen.findByRole('link', { name: /LuckPerms/ })).toBeVisible();
        expect(screen.getByRole('button', { name: 'Install' })).toBeDisabled();
        expect(screen.getByText(/File Create/)).toBeVisible();
    });

    it('sends a Node.js add-on command through the console API', async () => {
        const post = mockPost();
        const addons = addonsForFamily('nodejs');

        render(<RuntimeAddons runtime={node} uuid={uuid} addons={addons} canUseConsole />);

        expect(screen.getByText('Chromium headless')).toBeVisible();
        expect(screen.getByText('FFmpeg')).toBeVisible();

        const ffmpeg = screen.getByText('FFmpeg').closest('li');

        expect(ffmpeg).not.toBeNull();
        fireEvent.click(within(ffmpeg!).getByRole('button', { name: 'Send to console' }));

        await waitFor(() =>
            expect(post).toHaveBeenCalledWith(`/api/client/servers/${uuid}/command`, {
                command: 'npm install ffmpeg-static',
            })
        );
        expect(within(ffmpeg!).getByRole('button', { name: 'Sent' })).toBeDisabled();
    });

    it('downloads and extracts a server pack after confirmation', async () => {
        const post = mockPost();
        const onInstalled = vi.fn();

        render(<ModpackInstaller uuid={uuid} canInstall onInstalled={onInstalled} />);

        fireEvent.change(screen.getByLabelText('Direct download URL'), {
            target: { value: 'https://example.com/packs/server-pack.zip?download=1' },
        });
        await waitFor(() => expect(screen.getByLabelText('Archive file name')).toHaveValue('server-pack.zip'));

        fireEvent.click(screen.getByRole('button', { name: 'Install server pack' }));
        const dialog = await screen.findByRole('dialog');

        fireEvent.click(within(dialog).getByRole('button', { name: 'Install server pack' }));

        await waitFor(() => expect(post).toHaveBeenCalledTimes(2));
        expect(post.mock.calls[0]?.[0]).toBe(`/api/client/servers/${uuid}/files/pull`);
        expect(post.mock.calls[0]?.[1]).toMatchObject({
            url: 'https://example.com/packs/server-pack.zip?download=1',
            filename: 'server-pack.zip',
            directory: '/',
        });
        expect(post.mock.calls[1]?.[0]).toBe(`/api/client/servers/${uuid}/files/decompress`);
        expect(post.mock.calls[1]?.[1]).toEqual({ root: '/', file: 'server-pack.zip' });
        expect(onInstalled).toHaveBeenCalledOnce();
    });

    it('shows the detected runtime on the Plugins page', () => {
        vi.stubGlobal('fetch', vi.fn().mockResolvedValue(jsonResponse({ hits: [] })));
        const view = renderView('page.server.plugins', { fixture: 'default' });

        try {
            expect(screen.getByRole('heading', { name: 'Plugins' })).toBeVisible();
            expect(screen.getByText(/Minecraft · Paper/)).toBeVisible();
            expect(screen.getByRole('tab', { name: 'Plugins' })).toHaveAttribute('aria-selected', 'true');
        } finally {
            view.unmount();
        }
    });

    it('shows a Java application as Java rather than Minecraft', () => {
        const model: ServerPluginsModel = {
            server: createTestServer({ eggTags: ['java'] }),
            fileNames: [],
            scanning: false,
            readError: false,
            refreshFiles: () => {},
        };

        render(<PluginsPanel model={model} />);

        expect(screen.getByText('Java')).toBeVisible();
        expect(screen.queryByText(/^Minecraft ·/)).toBeNull();
    });
});

describe('runtime add-on catalog', () => {
    it('offers browser and media packages for Node.js and Python, plus more developer packages', () => {
        const nodeNames = addonsForFamily('nodejs').map(({ name }) => name);
        const pythonNames = addonsForFamily('python').map(({ name }) => name);

        expect(nodeNames).toEqual(
            expect.arrayContaining([
                'Playwright browsers',
                'Chromium headless',
                'FFmpeg',
                'Cheerio',
                'ExcelJS',
                'Archiver',
            ])
        );
        expect(pythonNames).toEqual(
            expect.arrayContaining(['Playwright browsers', 'FFmpeg', 'OpenCV headless', 'pypdf', 'openpyxl'])
        );
    });

    it('uses each runtime’s own package manager and returns no add-ons for unsupported families', () => {
        expect(addonsForFamily('bun').every(({ runtime }) => runtime === 'bun')).toBe(true);
        expect(addonsForFamily('bun').some(({ command }) => command.startsWith('bun add '))).toBe(true);
        expect(addonsForFamily('ruby').some(({ command }) => command.startsWith('gem install --user-install '))).toBe(
            true
        );
        expect(addonsForFamily('php').some(({ command }) => command.startsWith('composer require '))).toBe(true);
        expect(addonsForFamily('go')).toEqual([]);
        expect(addonsForFamily('deno')).toEqual([]);
        expect(addonsForFamily('java')).toEqual([]);
    });

    it('keeps every add-on identifier unique', () => {
        const ids = RUNTIME_ADDONS.map(({ id }) => id);

        expect(new Set(ids).size).toBe(ids.length);
        expect(ids.length).toBeGreaterThan(20);
    });
});
