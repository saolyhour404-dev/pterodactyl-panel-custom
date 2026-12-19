import { GitBranch } from 'lucide-react';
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
    type ServerGitHubModel,
} from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import GitHubDeploymentCard from './GitHubDeploymentCard';
import GitHubDeploymentDialog from './GitHubDeploymentDialog';

function ConnectRepositoryButton({ model }: { model: ServerGitHubModel }) {
    return (
        <Dialog.Trigger trigger={({ onClick }) => <NewButton onClick={onClick}>Connect repository</NewButton>}>
            {({ open, onClose }) => open && <GitHubDeploymentDialog model={model} open={open} onClose={onClose} />}
        </Dialog.Trigger>
    );
}

function EmptyGitHub({ model }: { model: ServerGitHubModel }) {
    return (
        <Empty size='compact'>
            <EmptyHeader>
                <EmptyMedia variant='icon'>
                    <GitBranch />
                </EmptyMedia>
                <EmptyTitle>No GitHub repositories connected</EmptyTitle>
                <EmptyDescription>
                    Connect a repository to copy its files into this server whenever commits are pushed.
                </EmptyDescription>
            </EmptyHeader>
            {model.canManage && (
                <EmptyContent>
                    <ConnectRepositoryButton model={model} />
                </EmptyContent>
            )}
        </Empty>
    );
}

export default function GitHubManager({ model, className }: ViewProps<'server.github'>) {
    const summary = model.canManage
        ? 'Connect a GitHub repository to deploy its files to this server on every push.'
        : 'You need file create and file update permissions to manage GitHub deployments.';

    return (
        <div className={cn('space-y-4', className)}>
            <ListToolbar summary={summary}>
                {model.canManage && model.deployments.length > 0 && <ConnectRepositoryButton model={model} />}
            </ListToolbar>
            {model.deployments.length === 0 ? (
                <EmptyGitHub model={model} />
            ) : (
                <div className='space-y-4'>
                    {model.deployments.map((deployment) => (
                        <GitHubDeploymentCard key={deployment.id} model={model} deployment={deployment} />
                    ))}
                </div>
            )}
        </div>
    );
}
