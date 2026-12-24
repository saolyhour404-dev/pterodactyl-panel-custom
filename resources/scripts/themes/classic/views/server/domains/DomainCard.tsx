import { GlobeLock } from 'lucide-react';
import {
    Alert,
    Badge,
    Button,
    Card,
    CopyOnClick,
    DeleteAction,
    Dialog,
    formatDate,
    fromNow,
    Input,
    Label,
    type BadgeProps,
    type CustomDomain,
    type ServerDomainsModel,
} from '@/sdk';
import CertificateDialog from './CertificateDialog';
import ImportCertificateDialog from './ImportCertificateDialog';
import IssueCertificateDialog from './IssueCertificateDialog';

type Tone = NonNullable<BadgeProps['tone']>;

interface Props {
    model: ServerDomainsModel;
    domain: CustomDomain;
}

const statusLabel = (domain: CustomDomain): string => {
    if (domain.sslStatus === 'pending') {
        return 'Issuing SSL';
    }

    if (domain.sslStatus === 'failed') {
        return 'SSL failed';
    }

    if (domain.certificate?.expired) {
        return 'SSL expired';
    }

    if (domain.hasCertificate) {
        return domain.sslMode === 'imported' ? 'Imported SSL' : "Let's Encrypt";
    }

    return 'No SSL';
};

const statusTone = (domain: CustomDomain): Tone => {
    if (domain.sslStatus === 'pending') {
        return 'info';
    }

    if (domain.sslStatus === 'failed' || domain.certificate?.expired) {
        return 'danger';
    }

    return domain.hasCertificate ? 'success' : 'neutral';
};

function DnsSection({ domain }: { domain: CustomDomain }) {
    const dns = domain.target?.dns ?? null;
    const address = domain.target?.address ?? null;

    return (
        <div>
            <h3 className='text-sm font-medium'>DNS target</h3>
            {dns === null ? (
                <p className='mt-1 text-sm text-muted-foreground'>
                    This server has no allocation to route traffic to yet. Assign an allocation under Network first.
                </p>
            ) : (
                <>
                    <p className='mt-1 text-sm text-muted-foreground'>
                        Create a <span className='font-mono'>{dns.type}</span> record for{' '}
                        <span className='font-mono'>{dns.name}</span> pointing to{' '}
                        <span className='font-mono'>{dns.value}</span>.
                    </p>
                    <div className='mt-3 grid gap-3 sm:grid-cols-3'>
                        <div>
                            <Label>Record type</Label>
                            <Input readOnly value={dns.type} className='font-mono text-xs' />
                        </div>
                        <div>
                            <Label>Name</Label>
                            <CopyOnClick text={dns.name}>
                                <Input readOnly value={dns.name} className='font-mono text-xs' />
                            </CopyOnClick>
                        </div>
                        <div>
                            <Label>Value</Label>
                            <CopyOnClick text={dns.value}>
                                <Input readOnly value={dns.value} className='font-mono text-xs' />
                            </CopyOnClick>
                        </div>
                    </div>
                </>
            )}
            {address !== null && (
                <p className='mt-3 text-xs text-muted-foreground'>
                    Server address: <span className='font-mono'>{address}</span>
                </p>
            )}
        </div>
    );
}

function CertificateSection({ model, domain }: Props) {
    const certificate = domain.certificate;

    if (certificate === null) {
        return (
            <div className='mt-6'>
                <h3 className='text-sm font-medium'>SSL certificate</h3>
                <p className='mt-1 text-sm text-muted-foreground'>
                    No certificate is stored. Issue a free Let&apos;s Encrypt certificate or import your own certificate
                    and private key.
                </p>
            </div>
        );
    }

    return (
        <div className='mt-6'>
            <h3 className='text-sm font-medium'>SSL certificate</h3>
            <dl className='mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
                <div>
                    <dt className='text-xs uppercase tracking-wide text-muted-foreground'>Issued by</dt>
                    <dd className='mt-1 break-words text-sm'>{certificate.issuer ?? 'Unknown'}</dd>
                </div>
                <div>
                    <dt className='text-xs uppercase tracking-wide text-muted-foreground'>Valid until</dt>
                    <dd className='mt-1 text-sm'>
                        {certificate.expiresAt ? (
                            <span title={formatDate(certificate.expiresAt, 'ddd, MMMM D, YYYY HH:mm:ss')}>
                                {formatDate(certificate.expiresAt, 'MMM D, YYYY')}{' '}
                                <span className='text-muted-foreground'>({fromNow(certificate.expiresAt)})</span>
                            </span>
                        ) : (
                            'Unknown'
                        )}
                    </dd>
                </div>
                <div>
                    <dt className='text-xs uppercase tracking-wide text-muted-foreground'>Covers</dt>
                    <dd className='mt-1 break-words text-sm'>
                        {certificate.domains.length > 0 ? certificate.domains.join(', ') : domain.domain}
                    </dd>
                </div>
                <div>
                    <dt className='text-xs uppercase tracking-wide text-muted-foreground'>Fingerprint</dt>
                    <dd
                        className='mt-1 break-all font-mono text-xs text-muted-foreground'
                        title={certificate.fingerprint ?? undefined}
                    >
                        {certificate.fingerprint ?? 'Unknown'}
                    </dd>
                </div>
            </dl>
            {certificate.expired && (
                <Alert type='warning' title='Certificate expired' className='mt-4'>
                    This certificate has expired. Issue a new certificate or import a renewed one.
                </Alert>
            )}
            {model.canManage && (
                <div className='mt-4'>
                    <Dialog.ConfirmTrigger
                        title={`Remove SSL certificate for ${domain.domain}`}
                        confirm='Remove certificate'
                        pending={model.removingCertificateId === domain.id}
                        onConfirmed={async (_event, close) => {
                            if (await model.actions.removeCertificate(domain.id)) {
                                close();
                            }
                        }}
                        trigger={({ onClick }) => (
                            <Button.Text
                                type='button'
                                size='small'
                                isLoading={model.removingCertificateId === domain.id}
                                onClick={onClick}
                            >
                                Remove certificate
                            </Button.Text>
                        )}
                    >
                        This removes the stored certificate and private key. The domain itself stays configured.
                    </Dialog.ConfirmTrigger>
                </div>
            )}
        </div>
    );
}

function DomainActions({ model, domain }: Props) {
    const busyCertificate =
        model.issuingId === domain.id || model.importingId === domain.id || model.removingCertificateId === domain.id;

    return (
        <div className='flex flex-wrap items-center justify-end gap-2'>
            <Dialog.Trigger
                trigger={({ onClick }) => (
                    <Button
                        type='button'
                        size='small'
                        isSecondary
                        isLoading={model.issuingId === domain.id}
                        disabled={busyCertificate && model.issuingId !== domain.id}
                        onClick={onClick}
                    >
                        Issue SSL
                    </Button>
                )}
            >
                {({ open, onClose }) =>
                    open && (
                        <IssueCertificateDialog
                            model={model}
                            domainId={domain.id}
                            domain={domain.domain}
                            open={open}
                            onClose={onClose}
                        />
                    )
                }
            </Dialog.Trigger>
            <Dialog.Trigger
                trigger={({ onClick }) => (
                    <Button.Text
                        type='button'
                        size='small'
                        isLoading={model.importingId === domain.id}
                        disabled={busyCertificate && model.importingId !== domain.id}
                        onClick={onClick}
                    >
                        Import certificate
                    </Button.Text>
                )}
            >
                {({ open, onClose }) =>
                    open && (
                        <ImportCertificateDialog
                            model={model}
                            domainId={domain.id}
                            domain={domain.domain}
                            open={open}
                            onClose={onClose}
                        />
                    )
                }
            </Dialog.Trigger>
            {domain.hasCertificate && (
                <Dialog.Trigger
                    trigger={({ onClick }) => (
                        <Button.Text type='button' size='small' onClick={onClick}>
                            View certificate
                        </Button.Text>
                    )}
                >
                    {({ open, onClose }) =>
                        open && (
                            <CertificateDialog
                                model={model}
                                domainId={domain.id}
                                domain={domain.domain}
                                open={open}
                                onClose={onClose}
                            />
                        )
                    }
                </Dialog.Trigger>
            )}
            <Dialog.ConfirmTrigger
                title={`Delete ${domain.domain}`}
                confirm='Delete'
                pending={model.removingId === domain.id}
                onConfirmed={async (_event, close) => {
                    if (await model.actions.remove(domain.id)) {
                        close();
                    }
                }}
                trigger={({ onClick }) => <DeleteAction aria-label={`Delete ${domain.domain}`} onClick={onClick} />}
            >
                This removes the domain and its stored SSL certificate from the panel.
            </Dialog.ConfirmTrigger>
        </div>
    );
}

export default function DomainCard({ model, domain }: Props) {
    return (
        <Card
            title={
                <div className='flex min-w-0 flex-wrap items-center gap-2'>
                    <GlobeLock className='h-4 w-4 shrink-0 text-muted-foreground' aria-hidden />
                    <span className='truncate font-semibold'>{domain.domain}</span>
                    <Badge tone={statusTone(domain)} variant='soft' size='sm'>
                        {statusLabel(domain)}
                    </Badge>
                </div>
            }
            actions={model.canManage ? <DomainActions model={model} domain={domain} /> : null}
        >
            <DnsSection domain={domain} />
            <CertificateSection model={model} domain={domain} />

            {domain.sslStatus === 'pending' && (
                <Alert type='info' title='Issuing SSL certificate' className='mt-4'>
                    Waiting for the certificate authority to validate this domain.
                </Alert>
            )}

            {domain.lastError && (
                <Alert type='danger' title='SSL certificate failed' className='mt-4'>
                    {domain.lastError}
                </Alert>
            )}
        </Card>
    );
}
