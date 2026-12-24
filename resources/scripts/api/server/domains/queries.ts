/* oxlint-disable rules/generated-api-mutations, no-restricted-properties -- Custom domain endpoints are custom routes outside the generated OpenAPI client. */
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import http from '@/api/http';
import { notifyHttpError } from '@/plugins/notifications';
import type {
    AddDomainValues,
    CustomDomain,
    CustomDomainCertificate,
    CustomDomainCertificateBundle,
    CustomDomainDnsRecord,
    CustomDomainTarget,
    DomainSslMode,
    DomainSslStatus,
    ImportCertificateValues,
    IssueCertificateValues,
} from './types';

export type {
    AddDomainValues,
    CustomDomain,
    CustomDomainCertificate,
    CustomDomainCertificateBundle,
    CustomDomainDnsRecord,
    CustomDomainTarget,
    DomainSslMode,
    DomainSslStatus,
    ImportCertificateValues,
    IssueCertificateValues,
} from './types';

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

interface RawCertificateBundle {
    certificate: string;
    private_key: string;
}

const base = (uuid: string) => `/api/domains/servers/${uuid}/domains`;

const toSslMode = (mode: string): DomainSslMode => (mode === 'letsencrypt' || mode === 'imported' ? mode : 'none');

const toSslStatus = (status: string): DomainSslStatus =>
    status === 'pending' || status === 'active' || status === 'failed' ? status : 'none';

const mapCertificate = (certificate: RawCertificate): CustomDomainCertificate => ({
    issuer: certificate.issuer,
    subject: certificate.subject,
    domains: certificate.domains ?? [],
    fingerprint: certificate.fingerprint,
    issuedAt: certificate.issued_at,
    expiresAt: certificate.expires_at,
    expired: certificate.expired,
});

const mapDns = (dns: RawTarget['dns']): CustomDomainDnsRecord | null => {
    if (dns === null) {
        return null;
    }

    if (dns.type === 'A') {
        return { type: 'A', name: dns.name, value: dns.value };
    }

    if (dns.type === 'CNAME') {
        return { type: 'CNAME', name: dns.name, value: dns.value };
    }

    return null;
};

const mapTarget = (target: RawTarget | null): CustomDomainTarget | null =>
    target === null
        ? null
        : {
              allocationId: target.allocation_id,
              host: target.host,
              ip: target.ip,
              port: target.port,
              scheme: target.scheme,
              address: target.address,
              dns: mapDns(target.dns),
          };

const mapDomain = (domain: RawDomain): CustomDomain => ({
    id: domain.id,
    domain: domain.domain,
    allocationId: domain.allocation_id,
    sslMode: toSslMode(domain.ssl_mode),
    sslStatus: toSslStatus(domain.ssl_status),
    hasCertificate: domain.has_certificate,
    certificate: domain.certificate ? mapCertificate(domain.certificate) : null,
    target: mapTarget(domain.target),
    lastError: domain.last_error,
    createdAt: domain.created_at,
    updatedAt: domain.updated_at,
});

export const customDomainsQueryKey = (uuid: string) => ['server-custom-domains', uuid] as const;

const fetchDomains = async (uuid: string): Promise<CustomDomain[]> => {
    const { data } = await http.get<{ data: { attributes: RawDomain }[] }>(base(uuid));

    return data.data.map((item) => mapDomain(item.attributes));
};

export const customDomainsQueryOptions = (uuid: string) =>
    queryOptions({
        queryKey: customDomainsQueryKey(uuid),
        queryFn: () => fetchDomains(uuid),
        retry: false,
    });

export function useCustomDomains(uuid: string) {
    return useQuery({
        ...customDomainsQueryOptions(uuid),
        enabled: uuid !== '',
        refetchInterval: (query) => (query.state.data?.some((domain) => domain.sslStatus === 'pending') ? 2500 : false),
    });
}

export const useCreateCustomDomain = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (values: AddDomainValues) => {
            const { data } = await http.post<{ object: string; attributes: RawDomain }>(base(uuid), {
                domain: values.domain.trim(),
            });

            return mapDomain(data.attributes);
        },
        onSuccess: async (domain) => {
            await queryClient.invalidateQueries({ queryKey: customDomainsQueryKey(uuid) });
            toast.success('Custom domain added', { description: domain.domain });
        },
        onError: (error) => notifyHttpError(error, 'Unable to add custom domain'),
    });
};

export const useDeleteCustomDomain = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (id: number) => {
            await http.delete(`${base(uuid)}/${id}`);
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: customDomainsQueryKey(uuid) });
            toast.success('Custom domain removed');
        },
        onError: (error) => notifyHttpError(error, 'Unable to remove custom domain'),
    });
};

export const useImportCustomDomainCertificate = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ id, values }: { id: number; values: ImportCertificateValues }) => {
            const { data } = await http.post<{ object: string; attributes: RawDomain }>(
                `${base(uuid)}/${id}/certificate/import`,
                {
                    certificate: values.certificate,
                    private_key: values.privateKey,
                },
                { timeout: 30000 }
            );

            return mapDomain(data.attributes);
        },
        onSuccess: async (domain) => {
            await queryClient.invalidateQueries({ queryKey: customDomainsQueryKey(uuid) });
            toast.success('SSL certificate imported', { description: domain.domain });
        },
        onError: (error) => notifyHttpError(error, 'Unable to import SSL certificate'),
    });
};

export const useIssueCustomDomainCertificate = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ id, values }: { id: number; values: IssueCertificateValues }) => {
            const body =
                values.method === 'cloudflare'
                    ? { method: values.method, dns_api_token: values.dnsToken.trim() }
                    : { method: values.method };

            const { data } = await http.post<{ object: string; attributes: RawDomain }>(
                `${base(uuid)}/${id}/certificate/issue`,
                body,
                { timeout: 180000 }
            );

            return mapDomain(data.attributes);
        },
        onSuccess: async (domain) => {
            await queryClient.invalidateQueries({ queryKey: customDomainsQueryKey(uuid) });
            toast.success('SSL certificate issued', { description: domain.domain });
        },
        onError: (error) => {
            void queryClient.invalidateQueries({ queryKey: customDomainsQueryKey(uuid) });
            notifyHttpError(error, 'Unable to issue SSL certificate');
        },
    });
};

export const useRemoveCustomDomainCertificate = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (id: number) => {
            const { data } = await http.delete<{ object: string; attributes: RawDomain }>(
                `${base(uuid)}/${id}/certificate`
            );

            return mapDomain(data.attributes);
        },
        onSuccess: async (domain) => {
            await queryClient.invalidateQueries({ queryKey: customDomainsQueryKey(uuid) });
            toast.success('SSL certificate removed', { description: domain.domain });
        },
        onError: (error) => notifyHttpError(error, 'Unable to remove SSL certificate'),
    });
};

export const customDomainCertificateQueryKey = (uuid: string, id: number) =>
    ['server-custom-domain-certificate', uuid, id] as const;

export const customDomainCertificateQueryOptions = (uuid: string, id: number) =>
    queryOptions({
        queryKey: customDomainCertificateQueryKey(uuid, id),
        queryFn: async (): Promise<CustomDomainCertificateBundle> => {
            const { data } = await http.get<{ object: string; attributes: RawCertificateBundle }>(
                `${base(uuid)}/${id}/certificate`
            );

            return {
                certificate: data.attributes.certificate,
                privateKey: data.attributes.private_key,
            };
        },
        staleTime: 0,
        gcTime: 0,
        retry: false,
    });

export function useCustomDomainCertificate(uuid: string, id: number | null, enabled: boolean) {
    return useQuery({
        ...customDomainCertificateQueryOptions(uuid, id ?? 0),
        enabled: enabled && uuid !== '' && id !== null,
    });
}
