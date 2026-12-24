import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import {
    customDomainCertificateQueryOptions,
    useCreateCustomDomain,
    useCustomDomains,
    useDeleteCustomDomain,
    useImportCustomDomainCertificate,
    useIssueCustomDomainCertificate,
    useRemoveCustomDomainCertificate,
} from '@/api/server/domains/queries';
import type {
    AddDomainValues,
    CustomDomain,
    CustomDomainCertificate,
    CustomDomainCertificateBundle,
    CustomDomainTarget,
    ImportCertificateValues,
    IssueCertificateValues,
} from '@/api/server/domains/types';
import { useCurrentServerUuid } from '@/api/server/queries';
import { notifyHttpError } from '@/plugins/notifications';
import { usePermissions } from '@/plugins/usePermissions';
import { pageStatus, pageStatusFixtures, type PageStatusModel } from '../pageStatus';
import { implementViews } from '../registry';
import { attempt } from './attempt';

export type {
    AddDomainValues,
    CustomDomain,
    CustomDomainCertificate,
    CustomDomainCertificateBundle,
    CustomDomainTarget,
    ImportCertificateValues,
    IssueCertificateValues,
};

export interface ServerDomainsModel {
    readonly domains: readonly CustomDomain[];
    readonly canManage: boolean;
    readonly creating: boolean;
    readonly removingId: number | null;
    readonly importingId: number | null;
    readonly issuingId: number | null;
    readonly removingCertificateId: number | null;
    readonly validateDomain: (value: string) => string | undefined;
    /** Loads the certificate chain and private key when the certificate dialog opens. */
    readonly loadCertificate: (id: number) => Promise<CustomDomainCertificateBundle | null>;
    /** Core reports mutation failures with a toast; these resolve whether the action succeeded. */
    readonly actions: {
        readonly create: (values: AddDomainValues) => Promise<boolean>;
        readonly remove: (id: number) => Promise<boolean>;
        readonly importCertificate: (id: number, values: ImportCertificateValues) => Promise<boolean>;
        readonly issueCertificate: (id: number, values: IssueCertificateValues) => Promise<boolean>;
        readonly removeCertificate: (id: number) => Promise<boolean>;
    };
}

declare module '../registry' {
    interface ViewModels {
        'page.server.domains': PageStatusModel;
        'server.domains': ServerDomainsModel;
    }
}

export const validateDomain = (value: string): string | undefined => {
    let domain = value.trim();

    if (domain === '') {
        return 'Enter a domain name such as app.example.com.';
    }

    domain = domain
        .replace(/^https?:\/\//i, '')
        .replace(/\/.*$/, '')
        .replace(/:\d+$/, '')
        .replaceAll(/^\/+|\/+$/g, '')
        .replace(/\.+$/, '')
        .toLowerCase();

    if (domain.includes('*')) {
        return 'Wildcard domains are not supported. Add each hostname individually.';
    }

    if (/^[\d.]+$/.test(domain)) {
        return 'Enter a domain name, not an IP address.';
    }

    if (domain.length > 253) {
        return 'The domain name may not be longer than 253 characters.';
    }

    const labels = domain.split('.');

    if (labels.length < 2) {
        return 'Enter a full domain name such as app.example.com.';
    }

    if (labels.some((label) => label === '' || label.length > 63 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label))) {
        return 'Enter a valid domain name such as app.example.com.';
    }

    const tld = labels.at(-1) ?? '';

    if (!/^(?:[a-z]{2,63}|xn--[a-z0-9-]{2,59})$/.test(tld)) {
        return 'Enter a valid domain name such as app.example.com.';
    }

    return undefined;
};

function useDomainsPageModel(): PageStatusModel {
    const uuid = useCurrentServerUuid() ?? '';

    return pageStatus(useCustomDomains(uuid));
}

function useDomainsModel(): ServerDomainsModel {
    const uuid = useCurrentServerUuid() ?? '';
    const queryClient = useQueryClient();
    const query = useCustomDomains(uuid);
    const [canManage] = usePermissions('settings.domains');
    const createMutation = useCreateCustomDomain(uuid);
    const deleteMutation = useDeleteCustomDomain(uuid);
    const importMutation = useImportCustomDomainCertificate(uuid);
    const issueMutation = useIssueCustomDomainCertificate(uuid);
    const removeCertificateMutation = useRemoveCustomDomainCertificate(uuid);

    const create = useCallback(
        (values: AddDomainValues) => attempt(() => createMutation.mutateAsync(values)),
        [createMutation]
    );
    const remove = useCallback((id: number) => attempt(() => deleteMutation.mutateAsync(id)), [deleteMutation]);
    const importCertificate = useCallback(
        (id: number, values: ImportCertificateValues) => attempt(() => importMutation.mutateAsync({ id, values })),
        [importMutation]
    );
    const issueCertificate = useCallback(
        (id: number, values: IssueCertificateValues) => attempt(() => issueMutation.mutateAsync({ id, values })),
        [issueMutation]
    );
    const removeCertificate = useCallback(
        (id: number) => attempt(() => removeCertificateMutation.mutateAsync(id)),
        [removeCertificateMutation]
    );
    const loadCertificate = useCallback(
        async (id: number): Promise<CustomDomainCertificateBundle | null> => {
            try {
                return await queryClient.fetchQuery(customDomainCertificateQueryOptions(uuid, id));
            } catch (error) {
                notifyHttpError(error, 'Unable to load SSL certificate');

                return null;
            }
        },
        [queryClient, uuid]
    );

    return useMemo(
        () => ({
            domains: query.data ?? [],
            canManage,
            creating: createMutation.isPending,
            removingId: deleteMutation.isPending ? (deleteMutation.variables ?? null) : null,
            importingId: importMutation.isPending ? (importMutation.variables?.id ?? null) : null,
            issuingId: issueMutation.isPending ? (issueMutation.variables?.id ?? null) : null,
            removingCertificateId: removeCertificateMutation.isPending
                ? (removeCertificateMutation.variables ?? null)
                : null,
            validateDomain,
            loadCertificate,
            actions: { create, remove, importCertificate, issueCertificate, removeCertificate },
        }),
        [
            query.data,
            canManage,
            createMutation.isPending,
            deleteMutation.isPending,
            deleteMutation.variables,
            importMutation.isPending,
            importMutation.variables,
            issueMutation.isPending,
            issueMutation.variables,
            removeCertificateMutation.isPending,
            removeCertificateMutation.variables,
            loadCertificate,
            create,
            remove,
            importCertificate,
            issueCertificate,
            removeCertificate,
        ]
    );
}

const resolved = async () => true;

const sampleCertificate: CustomDomainCertificate = {
    issuer: "Let's Encrypt (R11)",
    subject: 'app.example.com',
    domains: ['app.example.com'],
    fingerprint: '3A:5C:7E:9F:11:22:33:44:55:66:77:88:99:AA:BB:CC:DD:EE:FF:00:11:22:33:44:55:66:77:88:99:AA:BB:CC',
    issuedAt: '2026-12-01T00:00:00+00:00',
    expiresAt: '2027-03-01T00:00:00+00:00',
    expired: false,
};

const sampleCertificateBundle: CustomDomainCertificateBundle = {
    certificate: '-----BEGIN CERTIFICATE-----\nMIIB...example-certificate...\n-----END CERTIFICATE-----\n',
    privateKey: '-----BEGIN PRIVATE KEY-----\nMIIE...example-private-key...\n-----END PRIVATE KEY-----\n',
};

const sampleTarget: CustomDomainTarget = {
    allocationId: 1,
    host: 'node.example.com',
    ip: '203.0.113.10',
    port: 25565,
    scheme: 'https',
    address: 'node.example.com:25565',
    dns: { type: 'CNAME', name: 'app.example.com', value: 'node.example.com' },
};

const sampleDomain = (options: Partial<CustomDomain> = {}): CustomDomain => ({
    id: 1,
    domain: 'app.example.com',
    allocationId: 1,
    sslMode: 'letsencrypt',
    sslStatus: 'active',
    hasCertificate: true,
    certificate: sampleCertificate,
    target: sampleTarget,
    lastError: null,
    createdAt: '2026-12-01T00:00:00+00:00',
    updatedAt: '2026-12-01T00:00:00+00:00',
    ...options,
});

const fixture = (options: Partial<ServerDomainsModel> = {}): ServerDomainsModel => ({
    domains: [sampleDomain()],
    canManage: true,
    creating: false,
    removingId: null,
    importingId: null,
    issuingId: null,
    removingCertificateId: null,
    validateDomain,
    loadCertificate: async () => sampleCertificateBundle,
    actions: {
        create: resolved,
        remove: resolved,
        importCertificate: resolved,
        issueCertificate: resolved,
        removeCertificate: resolved,
    },
    ...options,
});

implementViews({
    'page.server.domains': {
        use: useDomainsPageModel,
        fixtures: pageStatusFixtures,
    },
    'server.domains': {
        use: useDomainsModel,
        fixtures: {
            default: () => fixture(),
            empty: () => fixture({ domains: [] }),
            multiple: () =>
                fixture({
                    domains: [
                        sampleDomain(),
                        sampleDomain({
                            id: 2,
                            domain: 'www.example.com',
                            sslMode: 'imported',
                            sslStatus: 'active',
                            certificate: {
                                ...sampleCertificate,
                                issuer: 'Example CA',
                                subject: 'www.example.com',
                                domains: ['www.example.com', 'example.com'],
                                fingerprint: 'AA:BB:CC',
                            },
                            target: {
                                ...sampleTarget,
                                dns: { type: 'A', name: 'www.example.com', value: '203.0.113.10' },
                            },
                        }),
                        sampleDomain({
                            id: 3,
                            domain: 'blog.example.com',
                            sslMode: 'none',
                            sslStatus: 'none',
                            hasCertificate: false,
                            certificate: null,
                        }),
                    ],
                }),
            failed: () =>
                fixture({
                    domains: [
                        sampleDomain({
                            sslMode: 'letsencrypt',
                            sslStatus: 'failed',
                            hasCertificate: false,
                            certificate: null,
                            lastError:
                                "Let's Encrypt request failed: DNS problem: NXDOMAIN looking up A for app.example.com",
                        }),
                    ],
                }),
            expired: () =>
                fixture({
                    domains: [
                        sampleDomain({
                            certificate: {
                                ...sampleCertificate,
                                expiresAt: '2026-01-01T00:00:00+00:00',
                                expired: true,
                            },
                        }),
                    ],
                }),
            noTarget: () =>
                fixture({
                    domains: [
                        sampleDomain({
                            target: null,
                            sslMode: 'none',
                            sslStatus: 'none',
                            hasCertificate: false,
                            certificate: null,
                        }),
                    ],
                }),
            readOnly: () => fixture({ canManage: false }),
        },
    },
});
