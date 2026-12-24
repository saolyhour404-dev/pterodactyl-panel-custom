import { GlobeLock } from 'lucide-react';
import {
    cn,
    Dialog,
    Empty,
    EmptyContent,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
    ListToolbar,
    NewButton,
    type ServerDomainsModel,
} from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import AddDomainDialog from './AddDomainDialog';
import DomainCard from './DomainCard';

export function AddDomainButton({ model }: { model: ServerDomainsModel }) {
    return (
        <Dialog.Trigger trigger={({ onClick }) => <NewButton onClick={onClick}>Add domain</NewButton>}>
            {({ open, onClose }) => open && <AddDomainDialog model={model} open={open} onClose={onClose} />}
        </Dialog.Trigger>
    );
}

function EmptyDomains({ model }: { model: ServerDomainsModel }) {
    return (
        <Empty size='compact'>
            <EmptyHeader>
                <EmptyMedia variant='icon'>
                    <GlobeLock />
                </EmptyMedia>
                <EmptyTitle>No custom domains</EmptyTitle>
                <EmptyDescription>
                    Add your own domain, point its DNS record at this server, and secure it with a Let&apos;s Encrypt or
                    imported SSL certificate.
                </EmptyDescription>
            </EmptyHeader>
            {model.canManage && (
                <EmptyContent>
                    <AddDomainButton model={model} />
                </EmptyContent>
            )}
        </Empty>
    );
}

export default function DomainsManager({ model, className }: ViewProps<'server.domains'>) {
    const summary = model.canManage
        ? "Point your own domain at this server and secure it with a Let's Encrypt or imported SSL certificate."
        : 'You need the settings.domains permission to manage custom domains and SSL certificates.';

    return (
        <div className={cn('space-y-4', className)}>
            <ListToolbar summary={summary}>
                {model.canManage && model.domains.length > 0 && <AddDomainButton model={model} />}
            </ListToolbar>
            {model.domains.length === 0 ? (
                <EmptyDomains model={model} />
            ) : (
                <div className='space-y-4'>
                    {model.domains.map((domain) => (
                        <DomainCard key={domain.id} model={model} domain={domain} />
                    ))}
                </div>
            )}
        </div>
    );
}
