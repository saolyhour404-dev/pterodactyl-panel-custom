// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { AxiosAdapter } from 'axios';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import http from '@/api/http';
import { createExtensionTestHost, createTestServer, type ExtensionTestHost } from '@/sdk/testing';
import { View } from '../View';

vi.mock('@/plugins/notifications', () => ({ notifyHttpError: vi.fn() }));

interface RawRun {
    id: number;
    status: string;
    trigger: string;
    commit_sha: string | null;
    commit_message: string | null;
    pusher: string | null;
    error: string | null;
    restart_error: string | null;
    started_at: string | null;
    finished_at: string | null;
    created_at: string | null;
}

interface RawDeployment {
    id: number;
    repository: string;
    repository_url: string;
    branch: string;
    target_path: string;
    auto_deploy: boolean;
    auto_restart: boolean;
    has_token: boolean;
    webhook_created: boolean;
    webhook_url: string;
    webhook_secret: string;
    webhook_error: string | null;
    last_status: string | null;
    last_error: string | null;
    last_deployed_sha: string | null;
    last_deployed_at: string | null;
    created_at: string | null;
    updated_at: string | null;
    runs: RawRun[];
}

interface RequestBody {
    repository?: string;
    branch?: string;
    target_path?: string;
    token?: string;
    remove_token?: boolean;
    auto_deploy?: boolean;
    auto_restart?: boolean;
    deploy_now?: boolean;
}

const rawDeployment = (options: Partial<RawDeployment> = {}): RawDeployment => ({
    id: 1,
    repository: 'octocat/Hello-World',
    repository_url: 'https://github.com/octocat/Hello-World',
    branch: 'main',
    target_path: '',
    auto_deploy: true,
    auto_restart: true,
    has_token: true,
    webhook_created: true,
    webhook_url: 'https://panel.test/api/github/webhook/examplekey',
    webhook_secret: 'example-secret',
    webhook_error: null,
    last_status: 'success',
    last_error: null,
    last_deployed_sha: '4fcb1f440f904a1aa8bf7cc8a14d0f264fcb1f44',
    last_deployed_at: '2026-12-19T10:00:12+00:00',
    created_at: '2026-12-19T09:00:00+00:00',
    updated_at: '2026-12-19T10:00:12+00:00',
    runs: [
        {
            id: 2,
            status: 'success',
            trigger: 'webhook',
            commit_sha: '4fcb1f440f904a1aa8bf7cc8a14d0f264fcb1f44',
            commit_message: 'Update homepage hero',
            pusher: 'octocat',
            error: null,
            restart_error: null,
            started_at: '2026-12-19T10:00:00+00:00',
            finished_at: '2026-12-19T10:00:12+00:00',
            created_at: '2026-12-19T10:00:00+00:00',
        },
    ],
    ...options,
});

interface AdapterListData {
    object: string;
    data: { object: string; attributes: RawDeployment }[];
}

interface AdapterRunAttributes {
    id: number;
    status: string;
    trigger: string;
}

interface AdapterResourceData {
    object: string;
    attributes?: RawDeployment | AdapterRunAttributes;
}

type AdapterData = AdapterListData | AdapterResourceData;

interface AdapterResult {
    data: AdapterData | '';
    status?: number;
}

const response = (config: Parameters<AxiosAdapter>[0], data: AdapterData | '', status = 200) => ({
    config,
    headers: {},
    status,
    statusText: status === 204 ? 'No Content' : 'OK',
    data,
});

const originalAdapter = http.defaults.adapter;
let deployments: RawDeployment[];
let requests: { method: string; path: string; body: RequestBody | undefined }[];
let host: ExtensionTestHost | undefined;
let portal: HTMLElement;

type Handler = (method: string, path: string, body: RequestBody | undefined) => AdapterResult | null;

const handleGet: Handler = (method) => {
    if (method !== 'get') {
        return null;
    }

    return {
        data: {
            object: 'list',
            data: deployments.map((attributes) => ({ object: 'github_deployment', attributes })),
        },
    };
};

const handleCreate: Handler = (method, path, body) => {
    if (method !== 'post' || !path.endsWith('/deployments') || !body) {
        return null;
    }

    const created = rawDeployment({
        id: 9,
        repository: body.repository ?? 'octocat/Hello-World',
        branch: body.branch ?? 'main',
        target_path: body.target_path ?? '',
        auto_deploy: body.auto_deploy ?? true,
        auto_restart: body.auto_restart ?? true,
        has_token: Boolean(body.token),
        webhook_created: Boolean(body.token),
        last_status: body.deploy_now === false ? null : 'pending',
        runs: [],
    });

    deployments = [...deployments, created];

    return { data: { object: 'github_deployment', attributes: created }, status: 201 };
};

const handleDeploy: Handler = (method, path) => {
    if (method !== 'post' || !path.endsWith('/deploy')) {
        return null;
    }

    return {
        data: {
            object: 'github_deployment_run',
            attributes: { id: 10, status: 'pending', trigger: 'manual' },
        },
        status: 202,
    };
};

const handleUpdate: Handler = (method, path, body) => {
    if (method !== 'post' || !body) {
        return null;
    }

    const id = Number(path.split('/').at(-1));
    const existing = deployments.find((item) => item.id === id);

    if (!existing) {
        return null;
    }

    const updated: RawDeployment = {
        ...existing,
        repository: body.repository ?? existing.repository,
        branch: body.branch ?? existing.branch,
        target_path: body.target_path ?? existing.target_path,
        auto_deploy: body.auto_deploy ?? existing.auto_deploy,
        auto_restart: body.auto_restart ?? existing.auto_restart,
    };

    deployments = deployments.map((item) => (item.id === id ? updated : item));

    return { data: { object: 'github_deployment', attributes: updated } };
};

const handleDelete: Handler = (method, path) => {
    if (method !== 'delete') {
        return null;
    }

    const id = Number(path.split('/').at(-1));

    deployments = deployments.filter((item) => item.id !== id);

    return { data: '', status: 204 };
};

const handlers: Handler[] = [handleGet, handleCreate, handleDeploy, handleUpdate, handleDelete];

beforeEach(() => {
    deployments = [];
    requests = [];
    portal = document.body.appendChild(Object.assign(document.createElement('div'), { id: 'modal-portal' }));
    http.defaults.adapter = (async (config) => {
        const path = new URL(config.url!, 'https://panel.test').pathname;
        const method = config.method ?? 'get';
        const body: RequestBody | undefined = config.data
            ? (JSON.parse(String(config.data)) as RequestBody)
            : undefined;

        requests.push({ method, path, body });

        const result = handlers.map((handler) => handler(method, path, body)).find((item) => item !== null) ?? {
            data: { object: 'unknown' },
        };

        return response(config, result.data, result.status ?? 200);
    }) satisfies AxiosAdapter;
});

afterEach(() => {
    cleanup();
    host?.dispose();
    host = undefined;
    portal.remove();
    http.defaults.adapter = originalAdapter;
});

async function renderGitHub(initial: RawDeployment[] = [], permissions?: string[]) {
    deployments = initial;
    const server = createTestServer(permissions ? { owner: false, permissions } : {});

    host = createExtensionTestHost({ server });
    render(<View name='page.server.github' />, { wrapper: host.Wrapper });

    await screen.findByText(initial.length > 0 ? initial[0].repository : 'No GitHub repositories connected');
}

const sent = (method: string, suffix: RegExp) =>
    requests.filter((request) => request.method === method && suffix.test(request.path));

it('shows connected repositories, runs, and manual webhook details when no webhook was created', async () => {
    await renderGitHub([
        rawDeployment({
            has_token: false,
            webhook_created: false,
            webhook_error: null,
        }),
    ]);

    expect(screen.getByText('octocat/Hello-World')).toBeVisible();
    expect(screen.getAllByText('Deployed').length).toBeGreaterThan(0);
    expect(screen.getByText('Update homepage hero')).toBeVisible();
    expect(screen.getByText('GitHub push')).toBeVisible();
    expect(screen.getByText('/')).toBeVisible();
    expect(screen.getByText('Webhook not connected')).toBeVisible();
    expect(screen.getByText('Add the GitHub webhook manually')).toBeVisible();
    expect(screen.getByDisplayValue('https://panel.test/api/github/webhook/examplekey')).toBeVisible();
    expect(screen.getByDisplayValue('example-secret')).toBeVisible();
});

it('explains automatic webhook failures and shows the manual setup values', async () => {
    await renderGitHub([
        rawDeployment({
            webhook_created: false,
            webhook_error: 'GitHub could not create the webhook automatically (HTTP 403).',
        }),
    ]);

    expect(screen.getByText('Automatic webhook setup failed')).toBeVisible();
    expect(screen.getByText('GitHub could not create the webhook automatically (HTTP 403).')).toBeVisible();
    expect(screen.getByDisplayValue('https://panel.test/api/github/webhook/examplekey')).toBeVisible();
});

it('connects a repository with validated form values and posts the expected payload', async () => {
    await renderGitHub([]);

    fireEvent.click(screen.getByRole('button', { name: 'Connect repository' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('GitHub repository'), { target: { value: 'not a repo' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Connect repository' }));

    expect(
        await within(dialog).findByText(
            'Enter a GitHub repository as owner/repo or a https://github.com/owner/repo URL.'
        )
    ).toBeVisible();
    expect(sent('post', /\/deployments$/)).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText('GitHub repository'), {
        target: { value: 'octocat/Spoon-Knife' },
    });
    fireEvent.change(within(dialog).getByLabelText('Branch'), { target: { value: 'develop' } });
    fireEvent.change(within(dialog).getByLabelText('Target folder'), { target: { value: 'site' } });
    fireEvent.change(within(dialog).getByLabelText('GitHub access token (optional)'), {
        target: { value: 'ghp_secret' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Connect repository' }));

    await waitFor(() => expect(sent('post', /\/deployments$/)).toHaveLength(1));
    expect(sent('post', /\/deployments$/)[0].body).toEqual({
        repository: 'octocat/Spoon-Knife',
        branch: 'develop',
        target_path: 'site',
        auto_deploy: true,
        auto_restart: true,
        token: 'ghp_secret',
        deploy_now: true,
    });
    expect(await screen.findByText('octocat/Spoon-Knife')).toBeVisible();
    expect(screen.getByText('/site')).toBeVisible();
});

it('deploys manually, updates settings, and removes the connection', async () => {
    await renderGitHub([rawDeployment()]);

    fireEvent.click(screen.getByRole('button', { name: 'Deploy now' }));
    await waitFor(() => expect(sent('post', /\/deployments\/1\/deploy$/)).toHaveLength(1));

    fireEvent.click(screen.getByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Target folder'), { target: { value: 'public' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save changes' }));

    await waitFor(() => expect(sent('post', /\/deployments\/1$/)).toHaveLength(1));
    expect(sent('post', /\/deployments\/1$/)[0].body).toEqual({
        repository: 'octocat/Hello-World',
        branch: 'main',
        target_path: 'public',
        auto_deploy: true,
        auto_restart: true,
    });
    expect(await screen.findByText('/public')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Disconnect octocat/Hello-World' }));
    const confirm = await screen.findByRole('dialog');

    fireEvent.click(within(confirm).getByRole('button', { name: 'Disconnect' }));
    await waitFor(() => expect(sent('delete', /\/deployments\/1$/)).toHaveLength(1));
    expect(await screen.findByText('No GitHub repositories connected')).toBeVisible();
});

it('hides management actions from users without file create and update permissions', async () => {
    await renderGitHub([rawDeployment()], ['file.read']);

    expect(
        screen.getByText('You need file create and file update permissions to manage GitHub deployments.')
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Connect repository' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Deploy now' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Edit' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Disconnect octocat/Hello-World' })).not.toBeInTheDocument();
});
