// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { AxiosAdapter } from 'axios';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import http from '@/api/http';
import { createExtensionTestHost, createTestServer, type ExtensionTestHost } from '@/sdk/testing';
import { View } from '../View';

vi.mock('@/plugins/notifications', () => ({ notifyHttpError: vi.fn() }));

interface RawCertificate {
    issuer: string | null;
    subject: string | null;
    domains: string[] | null;
    fingerprint: string | null;
    issued_at: string | null;
    expires_at: string | null;
    expired: boolean;
}

interface RawTarget {
    allocation_id: number | null;
    host: string | null;
    ip: string | null;
    port: number | null;
    scheme: string | null;
    address: string | null;
    dns: { type: string; name: string; value: string } | null;
}

interface RawDomain {
    id: number;
    domain: string;
    allocation_id: number | null;
    ssl_mode: string;
    ssl_status: string;
    has_certificate: boolean;
    certificate: RawCertificate | null;
    target: RawTarget | null;
    last_error: string | null;
    created_at: string | null;
    updated_at: string | null;
}

interface RequestBody {
    domain?: string;
    method?: string;
    dns_api_token?: string;
    certificate?: string;
    private_key?: string;
}

const sampleCertificate: RawCertificate = {
    issuer: "Let's Encrypt (R11)",
    subject: 'app.example.com',
    domains: ['app.example.com'],
    fingerprint: '3A:5C:7E:9F:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00',
    issued_at: '2026-12-01T00:00:00+00:00',
    expires_at: '2027-03-01T00:00:00+00:00',
    expired: false,
};

const sampleTarget: RawTarget = {
    allocation_id: 1,
    host: 'node.example.com',
    ip: '203.0.113.10',
    port: 25565,
    scheme: 'https',
    address: 'node.example.com:25565',
    dns: { type: 'CNAME', name: 'app.example.com', value: 'node.example.com' },
};

const rawDomain = (options: Partial<RawDomain> = {}): RawDomain => ({
    id: 1,
    domain: 'app.example.com',
    allocation_id: 1,
    ssl_mode: 'letsencrypt',
    ssl_status: 'active',
    has_certificate: true,
    certificate: sampleCertificate,
    target: sampleTarget,
    last_error: null,
    created_at: '2026-12-01T00:00:00+00:00',
    updated_at: '2026-12-01T00:00:00+00:00',
    ...options,
});

const noCertificate = (id = 1, domain = 'app.example.com'): RawDomain =>
    rawDomain({
        id,
        domain,
        ssl_mode: 'none',
        ssl_status: 'none',
        has_certificate: false,
        certificate: null,
        target: {
            ...sampleTarget,
            dns: { type: 'CNAME', name: domain, value: 'node.example.com' },
        },
    });

interface AdapterCertificateAttributes {
    certificate: string;
    private_key: string;
}

interface AdapterListData {
    object: string;
    data: { object: string; attributes: RawDomain }[];
}

interface AdapterResourceData {
    object: string;
    attributes?: RawDomain | AdapterCertificateAttributes;
}

type AdapterData = AdapterListData | AdapterResourceData | '';

interface AdapterResult {
    data: AdapterData;
    status?: number;
}

const response = (config: Parameters<AxiosAdapter>[0], data: AdapterData, status = 200) => ({
    config,
    headers: {},
    status,
    statusText: status === 204 ? 'No Content' : 'OK',
    data,
});

const originalAdapter = http.defaults.adapter;
let domains: RawDomain[];
let requests: { method: string; path: string; body: RequestBody | undefined }[];
let host: ExtensionTestHost | undefined;
let portal: HTMLElement;

type Handler = (method: string, path: string, body: RequestBody | undefined) => AdapterResult | null;

const handleGetList: Handler = (method, path) => {
    if (method !== 'get' || path.endsWith('/certificate')) {
        return null;
    }

    return {
        data: {
            object: 'list',
            data: domains.map((attributes) => ({ object: 'custom_domain', attributes })),
        },
    };
};

const handleCreate: Handler = (method, path, body) => {
    const requested = body?.domain;

    if (method !== 'post' || !path.endsWith('/domains') || !requested) {
        return null;
    }

    const created = noCertificate(9, requested.toLowerCase());

    domains = [...domains, created];

    return { data: { object: 'custom_domain', attributes: created }, status: 201 };
};

const handleIssue: Handler = (method, path, body) => {
    if (method !== 'post' || !path.endsWith('/certificate/issue') || !body) {
        return null;
    }

    const id = Number(path.split('/').at(-3));
    const existing = domains.find((item) => item.id === id);

    if (!existing) {
        return null;
    }

    const updated = rawDomain({
        ...existing,
        ssl_mode: 'letsencrypt',
        ssl_status: 'active',
        has_certificate: true,
        certificate: {
            ...sampleCertificate,
            issuer: body.method === 'cloudflare' ? "Let's Encrypt (Cloudflare DNS)" : "Let's Encrypt (HTTP)",
        },
        last_error: null,
    });

    domains = domains.map((item) => (item.id === id ? updated : item));

    return { data: { object: 'custom_domain', attributes: updated } };
};

const handleImport: Handler = (method, path, body) => {
    if (method !== 'post' || !path.endsWith('/certificate/import') || !body) {
        return null;
    }

    const id = Number(path.split('/').at(-3));
    const existing = domains.find((item) => item.id === id);

    if (!existing) {
        return null;
    }

    const updated = rawDomain({
        ...existing,
        ssl_mode: 'imported',
        ssl_status: 'active',
        has_certificate: true,
        certificate: {
            ...sampleCertificate,
            issuer: 'Example CA',
        },
        last_error: null,
    });

    domains = domains.map((item) => (item.id === id ? updated : item));

    return { data: { object: 'custom_domain', attributes: updated } };
};

const handleViewCertificate: Handler = (method, path) => {
    if (method !== 'get' || !path.endsWith('/certificate')) {
        return null;
    }

    return {
        data: {
            object: 'custom_domain_certificate',
            attributes: {
                certificate: '-----BEGIN CERTIFICATE-----\nTESTCHAIN\n-----END CERTIFICATE-----\n',
                private_key: '-----BEGIN PRIVATE KEY-----\nTESTKEY\n-----END PRIVATE KEY-----\n',
            },
        },
    };
};

const handleRemoveCertificate: Handler = (method, path) => {
    if (method !== 'delete' || !path.endsWith('/certificate')) {
        return null;
    }

    const id = Number(path.split('/').at(-2));
    const existing = domains.find((item) => item.id === id);

    if (!existing) {
        return null;
    }

    const updated = noCertificate(existing.id, existing.domain);

    domains = domains.map((item) => (item.id === id ? updated : item));

    return { data: { object: 'custom_domain', attributes: updated } };
};

const handleDelete: Handler = (method, path) => {
    if (method !== 'delete' || path.endsWith('/certificate')) {
        return null;
    }

    const id = Number(path.split('/').at(-1));

    domains = domains.filter((item) => item.id !== id);

    return { data: '', status: 204 };
};

const handlers: Handler[] = [
    handleGetList,
    handleCreate,
    handleIssue,
    handleImport,
    handleViewCertificate,
    handleRemoveCertificate,
    handleDelete,
];

beforeEach(() => {
    domains = [];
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

async function renderDomains(initial: RawDomain[] = [], permissions?: string[]) {
    domains = initial;
    const server = createTestServer(permissions ? { owner: false, permissions } : {});

    host = createExtensionTestHost({ server });
    render(<View name='page.server.domains' />, { wrapper: host.Wrapper });

    await screen.findByText(initial.length > 0 ? 'DNS target' : 'No custom domains');
}

const sent = (method: string, suffix: RegExp) =>
    requests.filter((request) => request.method === method && suffix.test(request.path));

it('shows the DNS target, certificate details, and stored certificate files', async () => {
    await renderDomains([rawDomain()]);

    expect(screen.getAllByText('app.example.com').length).toBeGreaterThan(0);
    expect(screen.getByDisplayValue('CNAME')).toBeVisible();
    expect(screen.getByDisplayValue('node.example.com')).toBeVisible();
    expect(screen.getByText("Let's Encrypt (R11)")).toBeVisible();
    expect(screen.getByText('SSL certificate', { selector: 'h3' })).toBeVisible();
    expect(screen.getAllByText("Let's Encrypt").length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'View certificate' }));
    const dialog = await screen.findByRole('dialog');

    expect(await within(dialog).findByDisplayValue(/TESTCHAIN/)).toBeVisible();
    expect(within(dialog).getByDisplayValue(/TESTKEY/)).toBeVisible();
    expect(sent('get', /\/certificate$/)).toHaveLength(1);
});

it('validates the domain and adds it with the expected payload', async () => {
    await renderDomains([]);

    fireEvent.click(screen.getByRole('button', { name: 'Add domain' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Domain'), { target: { value: 'not a domain' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add domain' }));

    expect(await within(dialog).findByText('Enter a full domain name such as app.example.com.')).toBeVisible();
    expect(sent('post', /\/domains$/)).toHaveLength(0);

    fireEvent.change(within(dialog).getByLabelText('Domain'), { target: { value: 'Shop.Example.com' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Add domain' }));

    await waitFor(() => expect(sent('post', /\/domains$/)).toHaveLength(1));
    expect(sent('post', /\/domains$/)[0].body).toEqual({ domain: 'Shop.Example.com' });
    expect(await screen.findAllByText('shop.example.com')).not.toHaveLength(0);
    expect(await screen.findByText('No SSL')).toBeVisible();
});

it("issues a Let's Encrypt certificate through HTTP-01", async () => {
    await renderDomains([noCertificate()]);

    fireEvent.click(screen.getByRole('button', { name: 'Issue SSL' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Issue certificate' }));

    await waitFor(() => expect(sent('post', /\/certificate\/issue$/)).toHaveLength(1));
    expect(sent('post', /\/certificate\/issue$/)[0].body).toEqual({ method: 'http' });
    expect(await screen.findByText("Let's Encrypt (HTTP)")).toBeVisible();
});

it('issues a certificate through Cloudflare DNS-01 with an API token', async () => {
    const user = userEvent.setup();

    await renderDomains([noCertificate()]);

    fireEvent.click(screen.getByRole('button', { name: 'Issue SSL' }));
    const dialog = await screen.findByRole('dialog');

    await user.click(within(dialog).getByRole('combobox', { name: 'Validation method' }));
    await user.click(await screen.findByRole('option', { name: 'DNS-01 (Cloudflare)' }));

    fireEvent.change(within(dialog).getByLabelText('Cloudflare API token'), { target: { value: 'cf-secret-token' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Issue certificate' }));

    await waitFor(() => expect(sent('post', /\/certificate\/issue$/)).toHaveLength(1));
    expect(sent('post', /\/certificate\/issue$/)[0].body).toEqual({
        method: 'cloudflare',
        dns_api_token: 'cf-secret-token',
    });
    expect(await screen.findByText("Let's Encrypt (Cloudflare DNS)")).toBeVisible();
});

it('imports an existing certificate and key', async () => {
    await renderDomains([noCertificate()]);

    fireEvent.click(screen.getByRole('button', { name: 'Import certificate' }));
    const dialog = await screen.findByRole('dialog');

    fireEvent.change(within(dialog).getByLabelText('Certificate (PEM)'), {
        target: { value: '-----BEGIN CERTIFICATE-----\nCHAIN\n-----END CERTIFICATE-----' },
    });
    fireEvent.change(within(dialog).getByLabelText('Private key (PEM)'), {
        target: { value: '-----BEGIN PRIVATE KEY-----\nKEY\n-----END PRIVATE KEY-----' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Import certificate' }));

    await waitFor(() => expect(sent('post', /\/certificate\/import$/)).toHaveLength(1));
    expect(sent('post', /\/certificate\/import$/)[0].body).toEqual({
        certificate: '-----BEGIN CERTIFICATE-----\nCHAIN\n-----END CERTIFICATE-----',
        private_key: '-----BEGIN PRIVATE KEY-----\nKEY\n-----END PRIVATE KEY-----',
    });
    expect(await screen.findByText('Imported SSL')).toBeVisible();
    expect(await screen.findByText('Example CA')).toBeVisible();
});

it('removes the certificate and deletes the domain once confirmed', async () => {
    await renderDomains([rawDomain()]);

    fireEvent.click(screen.getByRole('button', { name: 'Remove certificate' }));
    let dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Remove certificate' }));
    await waitFor(() => expect(sent('delete', /\/certificate$/)).toHaveLength(1));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(await screen.findByText('No SSL')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: 'Delete app.example.com' }));
    dialog = await screen.findByRole('dialog');

    fireEvent.click(within(dialog).getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(sent('delete', /\/domains\/1$/)).toHaveLength(1));
    expect(await screen.findByText('No custom domains')).toBeVisible();
});

it('hides management actions from users without the settings.domains permission', async () => {
    await renderDomains([rawDomain()], ['file.read']);

    expect(await screen.findByText('SSL certificate', { selector: 'h3' })).toBeVisible();
    expect(
        screen.getByText('You need the settings.domains permission to manage custom domains and SSL certificates.')
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Add domain' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Issue SSL' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Import certificate' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'View certificate' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete app.example.com' })).not.toBeInTheDocument();
});
