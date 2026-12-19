import { GitBranch } from 'lucide-react';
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
    SecretInput,
    type BadgeProps,
    type GitHubDeployment,
    type GitHubDeploymentRun,
    type ServerGitHubModel,
} from '@/sdk';
import GitHubDeploymentDialog from './GitHubDeploymentDialog';

type Tone = NonNullable<BadgeProps['tone']>;

interface Props {
    model: ServerGitHubModel;
    deployment: GitHubDeployment;
}

const statusLabel = (status: string | null): string => {
    switch (status) {
        case null:
            return 'Not deployed';
        case 'pending':
            return 'Queued';
        case 'running':
            return 'Deploying';
        case 'success':
            return 'Deployed';
        case 'failed':
            return 'Failed';
        default:
            return status;
    }
};

const statusTone = (status: string | null): Tone => {
    switch (status) {
        case null:
            return 'neutral';
        case 'pending':
            return 'neutral';
        case 'running':
            return 'info';
        case 'success':
            return 'success';
        case 'failed':
            return 'danger';
        default:
            return 'neutral';
    }
};

const triggerLabel = (trigger: string): string => {
    switch (trigger) {
        case 'webhook':
            return 'GitHub push';
        case 'manual':
            return 'Manual deploy';
        case 'initial':
            return 'Initial deploy';
        default:
            return trigger;
    }
};

const webhookDescription = (deployment: GitHubDeployment): string => {
    if (!deployment.autoDeploy) {
        return 'Push auto-deploy is disabled';
    }

    if (deployment.webhookCreated) {
        return 'Webhook active';
    }

    return 'Webhook not connected';
};

function RunRow({ run }: { run: GitHubDeploymentRun }) {
    const message = run.commitMessage?.split('\n')[0] ?? null;

    return (
        <li className='flex flex-col gap-1 px-3 py-2 sm:flex-row sm:items-start sm:justify-between sm:gap-4'>
            <div className='min-w-0'>
                <div className='flex flex-wrap items-center gap-2'>
                    <Badge tone={statusTone(run.status)} variant='soft' size='sm'>
                        {statusLabel(run.status)}
                    </Badge>
                    <span className='text-xs text-muted-foreground'>{triggerLabel(run.trigger)}</span>
                    {run.commitSha && (
                        <code className='text-xs text-muted-foreground'>{run.commitSha.slice(0, 7)}</code>
                    )}
                    {run.pusher && <span className='text-xs text-muted-foreground'>by {run.pusher}</span>}
                </div>
                {message && <p className='mt-1 truncate text-sm'>{message}</p>}
                {run.error && (
                    <p className='mt-1 whitespace-pre-wrap break-words text-xs text-destructive'>{run.error}</p>
                )}
                {run.restartError && (
                    <p className='mt-1 whitespace-pre-wrap break-words text-xs text-warning'>
                        Restart failed: {run.restartError}
                    </p>
                )}
            </div>
            {run.createdAt && (
                <time
                    dateTime={run.createdAt}
                    title={formatDate(run.createdAt, 'ddd, MMMM D, YYYY HH:mm:ss')}
                    className='shrink-0 whitespace-nowrap text-xs text-muted-foreground'
                >
                    {fromNow(run.createdAt)}
                </time>
            )}
        </li>
    );
}

function WebhookDetails({ deployment }: { deployment: GitHubDeployment }) {
    const manualText = deployment.hasToken
        ? 'The GitHub webhook could not be created yet. Add a webhook in the repository settings using the details below.'
        : 'No GitHub token is connected, so add a webhook in the repository settings using the details below.';

    return (
        <div className='mt-4'>
            {deployment.webhookError ? (
                <Alert type='warning' title='Automatic webhook setup failed'>
                    {deployment.webhookError}
                </Alert>
            ) : (
                <Alert type='info' title='Add the GitHub webhook manually'>
                    {manualText} Use content type application/json and select push events.
                </Alert>
            )}
            <div className='mt-4 grid gap-4 md:grid-cols-2'>
                <div>
                    <Label>Payload URL</Label>
                    <CopyOnClick text={deployment.webhookUrl} showInNotification={false}>
                        <Input type='text' readOnly value={deployment.webhookUrl} className='font-mono text-xs' />
                    </CopyOnClick>
                </div>
                <div>
                    <Label>Webhook secret</Label>
                    <SecretInput value={deployment.webhookSecret} label='webhook secret' />
                </div>
            </div>
        </div>
    );
}

function PausedNotice({ autoDeploy }: { autoDeploy: boolean }) {
    if (autoDeploy) {
        return null;
    }

    return (
        <p className='mt-4 text-sm text-muted-foreground'>
            Push deployments are paused. Use Deploy now or enable Deploy on push when editing.
        </p>
    );
}

export default function GitHubDeploymentCard({ model, deployment }: Props) {
    const target = deployment.targetPath === '' ? '/' : `/${deployment.targetPath}`;
    const runs = deployment.runs.slice(0, 5);

    return (
        <Card
            title={
                <div className='flex min-w-0 flex-wrap items-center gap-2'>
                    <GitBranch className='h-4 w-4 shrink-0 text-muted-foreground' aria-hidden />
                    <a
                        href={deployment.repositoryUrl}
                        target='_blank'
                        rel='noreferrer'
                        className='truncate font-semibold hover:text-primary'
                    >
                        {deployment.repository}
                    </a>
                    <Badge tone='neutral' variant='soft' size='sm'>
                        {deployment.branch}
                    </Badge>
                    <Badge tone={statusTone(deployment.lastStatus)} size='sm'>
                        {statusLabel(deployment.lastStatus)}
                    </Badge>
                </div>
            }
            actions={
                model.canManage ? (
                    <div className='flex flex-wrap items-center justify-end gap-2'>
                        <Button
                            type='button'
                            size='small'
                            isSecondary
                            isLoading={model.deployingId === deployment.id}
                            onClick={() => void model.actions.deploy(deployment.id)}
                        >
                            Deploy now
                        </Button>
                        <Dialog.Trigger
                            trigger={({ onClick }) => (
                                <Button.Text type='button' size='small' isSecondary onClick={onClick}>
                                    Edit
                                </Button.Text>
                            )}
                        >
                            {({ open, onClose }) =>
                                open && (
                                    <GitHubDeploymentDialog
                                        model={model}
                                        deployment={deployment}
                                        open={open}
                                        onClose={onClose}
                                    />
                                )
                            }
                        </Dialog.Trigger>
                        <Dialog.ConfirmTrigger
                            title={`Disconnect ${deployment.repository}`}
                            confirm='Disconnect'
                            onConfirmed={async (_event, close) => {
                                if (await model.actions.remove(deployment.id)) {
                                    close();
                                }
                            }}
                            trigger={({ onClick }) => (
                                <DeleteAction aria-label={`Disconnect ${deployment.repository}`} onClick={onClick} />
                            )}
                        >
                            This removes the GitHub connection and its stored token. Files already deployed to the
                            server are not deleted.
                        </Dialog.ConfirmTrigger>
                    </div>
                ) : null
            }
        >
            <dl className='grid gap-4 sm:grid-cols-2 lg:grid-cols-4'>
                <div>
                    <dt className='text-xs uppercase tracking-wide text-muted-foreground'>Branch</dt>
                    <dd className='mt-1 font-mono text-sm'>{deployment.branch}</dd>
                </div>
                <div>
                    <dt className='text-xs uppercase tracking-wide text-muted-foreground'>Target folder</dt>
                    <dd className='mt-1 font-mono text-sm'>{target}</dd>
                </div>
                <div>
                    <dt className='text-xs uppercase tracking-wide text-muted-foreground'>Last deployed</dt>
                    <dd className='mt-1 text-sm'>
                        {deployment.lastDeployedAt ? (
                            <span title={formatDate(deployment.lastDeployedAt, 'ddd, MMMM D, YYYY HH:mm:ss')}>
                                {fromNow(deployment.lastDeployedAt)}
                                {deployment.lastDeployedSha && (
                                    <code className='ml-1.5 text-xs text-muted-foreground'>
                                        {deployment.lastDeployedSha.slice(0, 7)}
                                    </code>
                                )}
                            </span>
                        ) : (
                            <span className='text-muted-foreground'>Never</span>
                        )}
                    </dd>
                </div>
                <div>
                    <dt className='text-xs uppercase tracking-wide text-muted-foreground'>Push deploy</dt>
                    <dd className='mt-1 text-sm'>{webhookDescription(deployment)}</dd>
                </div>
            </dl>

            {deployment.lastError && (
                <Alert type='danger' title='Last deployment failed' className='mt-4'>
                    {deployment.lastError}
                </Alert>
            )}

            {deployment.webhookCreated ? (
                <PausedNotice autoDeploy={deployment.autoDeploy} />
            ) : (
                <WebhookDetails deployment={deployment} />
            )}

            <div className='mt-6'>
                <h3 className='text-sm font-medium'>Recent deployments</h3>
                {runs.length === 0 ? (
                    <p className='mt-1 text-sm text-muted-foreground'>No deployments have run yet.</p>
                ) : (
                    <ul className='mt-2 divide-y divide-border rounded-sm border border-border'>
                        {runs.map((run) => (
                            <RunRow key={run.id} run={run} />
                        ))}
                    </ul>
                )}
            </div>
        </Card>
    );
}
