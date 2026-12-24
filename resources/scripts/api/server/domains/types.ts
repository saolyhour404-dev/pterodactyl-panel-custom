export type DomainSslMode = 'none' | 'letsencrypt' | 'imported';

export type DomainSslStatus = 'none' | 'pending' | 'active' | 'failed';

export type IssueCertificateMethod = 'http' | 'cloudflare';

export interface CustomDomainCertificate {
    readonly issuer: string | null;
    readonly subject: string | null;
    readonly domains: readonly string[];
    readonly fingerprint: string | null;
    readonly issuedAt: string | null;
    readonly expiresAt: string | null;
    readonly expired: boolean;
}

export interface CustomDomainDnsRecord {
    readonly type: 'A' | 'CNAME';
    readonly name: string;
    readonly value: string;
}

export interface CustomDomainTarget {
    readonly allocationId: number | null;
    readonly host: string | null;
    readonly ip: string | null;
    readonly port: number | null;
    readonly scheme: string | null;
    readonly address: string | null;
    readonly dns: CustomDomainDnsRecord | null;
}

export interface CustomDomain {
    readonly id: number;
    readonly domain: string;
    readonly allocationId: number | null;
    readonly sslMode: DomainSslMode;
    readonly sslStatus: DomainSslStatus;
    readonly hasCertificate: boolean;
    readonly certificate: CustomDomainCertificate | null;
    readonly target: CustomDomainTarget | null;
    readonly lastError: string | null;
    readonly createdAt: string | null;
    readonly updatedAt: string | null;
}

export interface CustomDomainCertificateBundle {
    readonly certificate: string;
    readonly privateKey: string;
}

export interface AddDomainValues {
    readonly domain: string;
}

export interface ImportCertificateValues {
    readonly certificate: string;
    readonly privateKey: string;
}

export interface IssueCertificateValues {
    readonly method: IssueCertificateMethod;
    readonly dnsToken: string;
}
