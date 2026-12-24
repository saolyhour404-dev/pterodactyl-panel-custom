import { useEffect, useState, type ReactNode } from 'react';
import {
    Alert,
    Button,
    CopyOnClick,
    Dialog,
    Label,
    Spinner,
    TextArea,
    type CustomDomainCertificateBundle,
    type ServerDomainsModel,
} from '@/sdk';

interface Props {
    model: ServerDomainsModel;
    domainId: number;
    domain: string;
    open: boolean;
    onClose: () => void;
}

export default function CertificateDialog({ model, domainId, domain, open, onClose }: Props) {
    const { loadCertificate } = model;
    const [bundle, setBundle] = useState<CustomDomainCertificateBundle | null>(null);
    const [loading, setLoading] = useState(true);
    const [failed, setFailed] = useState(false);

    useEffect(() => {
        let active = true;

        setLoading(true);
        setFailed(false);
        setBundle(null);

        void loadCertificate(domainId).then((result) => {
            if (!active) {
                return;
            }

            setBundle(result);
            setFailed(result === null);
            setLoading(false);
        });

        return () => {
            active = false;
        };
    }, [domainId, loadCertificate]);

    let content: ReactNode;

    if (loading) {
        content = (
            <div className='flex justify-center py-6'>
                <Spinner size='large' centered />
            </div>
        );
    } else if (failed || bundle === null) {
        content = (
            <Alert type='danger' title='Certificate unavailable'>
                The certificate for this domain could not be loaded.
            </Alert>
        );
    } else {
        content = (
            <>
                <p className='text-sm text-muted-foreground'>
                    Click a field to copy it into your web server or reverse proxy configuration.
                </p>
                <div className='mt-4'>
                    <Label>Certificate chain (fullchain.pem)</Label>
                    <CopyOnClick text={bundle.certificate}>
                        <TextArea
                            readOnly
                            value={bundle.certificate}
                            rows={6}
                            className='mt-1 font-mono text-xs'
                            aria-label='Certificate chain PEM'
                        />
                    </CopyOnClick>
                </div>
                <div className='mt-4'>
                    <Label>Private key (privkey.pem)</Label>
                    <CopyOnClick text={bundle.privateKey}>
                        <TextArea
                            readOnly
                            value={bundle.privateKey}
                            rows={6}
                            className='mt-1 font-mono text-xs'
                            aria-label='Private key PEM'
                        />
                    </CopyOnClick>
                </div>
                <div className='mt-6 flex justify-end'>
                    <Button type='button' isSecondary onClick={onClose}>
                        Close
                    </Button>
                </div>
            </>
        );
    }

    return (
        <Dialog open={open} title={`SSL certificate for ${domain}`} onClose={onClose}>
            {content}
        </Dialog>
    );
}
