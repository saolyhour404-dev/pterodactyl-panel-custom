import { useCallback, useMemo } from 'react';
import {
    useCreateGitHubDeployment,
    useDeleteGitHubDeployment,
    useDeployGitHubDeployment,
    useGitHubDeployments,
    useUpdateGitHubDeployment,
} from '@/api/server/github/queries';
import type { GitHubDeployment, GitHubDeploymentFormValues, GitHubDeploymentRun } from '@/api/server/github/types';
import { useCurrentServerUuid } from '@/api/server/queries';
import { usePermissions } from '@/plugins/usePermissions';
import { pageStatus, pageStatusFixtures, type PageStatusModel } from '../pageStatus';
import { implementViews } from '../registry';
import { attempt } from './attempt';

export type { GitHubDeployment, GitHubDeploymentFormValues, GitHubDeploymentRun };

export interface ServerGitHubModel {
    readonly deployments: readonly GitHubDeployment[];
    readonly canManage: boolean;
    readonly creating: boolean;
    readonly updating: boolean;
    readonly removing: boolean;
    readonly deployingId: number | null;
    /** The values a create or edit form starts from. */
    readonly values: (deployment?: GitHubDeployment) => GitHubDeploymentFormValues;
    readonly validate: {
        readonly repository: (value: string) => string | undefined;
        readonly branch: (value: string) => string | undefined;
        readonly targetPath: (value: string) => string | undefined;
    };
    /** Core reports mutation failures with a toast; these resolve whether the action succeeded. */
    readonly actions: {
        readonly create: (values: GitHubDeploymentFormValues) => Promise<boolean>;
        readonly update: (id: number, values: GitHubDeploymentFormValues) => Promise<boolean>;
        readonly remove: (id: number) => Promise<boolean>;
        readonly deploy: (id: number) => Promise<boolean>;
    };
}

declare module '../registry' {
    interface ViewModels {
        'page.server.github': PageStatusModel;
        'server.github': ServerGitHubModel;
    }
}

const repositoryPatterns = [
    /^https?:\/\/(?:www\.)?github\.com\/([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?\/?$/i,
    /^git@github\.com:([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/i,
    /^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+?)(?:\.git)?$/,
];

const validateRepository = (value: string): string | undefined => {
    const repository = value.trim().replace(/\/+$/, '');

    if (repository === '') {
        return 'A GitHub repository is required.';
    }

    for (const pattern of repositoryPatterns) {
        const match = repository.match(pattern);

        if (match && !match[1].startsWith('.') && !match[2].startsWith('.') && match[1] !== '' && match[2] !== '') {
            return undefined;
        }
    }

    return 'Enter a GitHub repository as owner/repo or a https://github.com/owner/repo URL.';
};

const validateBranch = (value: string): string | undefined => {
    const branch = value.trim();

    if (branch === '') {
        return undefined;
    }

    if (
        branch.length > 191 ||
        !/^[A-Za-z0-9._/-]+$/.test(branch) ||
        branch.startsWith('/') ||
        branch.endsWith('/') ||
        branch.includes('..') ||
        branch.includes('//')
    ) {
        return 'Enter a valid Git branch name (letters, digits, ., _, - and / only).';
    }

    return undefined;
};

const validateTargetPath = (value: string): string | undefined => {
    const trimmed = value.trim();

    if (trimmed === '' || trimmed === '.' || trimmed === '/') {
        return undefined;
    }

    if (trimmed.includes('\\')) {
        return 'The target folder must use forward slashes.';
    }

    const path = trimmed.replace(/^\/+/, '').replace(/\/+$/, '');

    if (path === '') {
        return undefined;
    }

    for (const segment of path.split('/')) {
        if (segment === '' || segment === '.' || segment === '..') {
            return 'The target folder cannot contain empty, "." or ".." segments.';
        }

        if (segment === '.pterostack' || segment === '.git') {
            return 'The target folder cannot be inside .pterostack or .git.';
        }

        if (!/^[A-Za-z0-9._@+-]+$/.test(segment)) {
            return 'The target folder may only contain letters, digits, dots, underscores, @, + and hyphens.';
        }
    }

    if (path.length > 191) {
        return 'The target folder may not be longer than 191 characters.';
    }

    return undefined;
};

const formValues = (deployment?: GitHubDeployment): GitHubDeploymentFormValues => ({
    repository: deployment?.repository ?? '',
    branch: deployment?.branch ?? '',
    targetPath: deployment?.targetPath ?? '',
    token: '',
    removeToken: false,
    autoDeploy: deployment?.autoDeploy ?? true,
    autoRestart: deployment?.autoRestart ?? true,
    deployNow: deployment === undefined,
});

const validation = {
    repository: validateRepository,
    branch: validateBranch,
    targetPath: validateTargetPath,
};

function useGitHubPageModel(): PageStatusModel {
    const uuid = useCurrentServerUuid() ?? '';

    return pageStatus(useGitHubDeployments(uuid));
}

function useGitHubModel(): ServerGitHubModel {
    const uuid = useCurrentServerUuid() ?? '';
    const query = useGitHubDeployments(uuid);
    const [canCreate, canUpdate] = usePermissions(['file.create', 'file.update']);
    const createMutation = useCreateGitHubDeployment(uuid);
    const updateMutation = useUpdateGitHubDeployment(uuid);
    const deleteMutation = useDeleteGitHubDeployment(uuid);
    const deployMutation = useDeployGitHubDeployment(uuid);

    const create = useCallback(
        (values: GitHubDeploymentFormValues) => attempt(() => createMutation.mutateAsync(values)),
        [createMutation]
    );
    const update = useCallback(
        (id: number, values: GitHubDeploymentFormValues) => attempt(() => updateMutation.mutateAsync({ id, values })),
        [updateMutation]
    );
    const remove = useCallback((id: number) => attempt(() => deleteMutation.mutateAsync(id)), [deleteMutation]);
    const deploy = useCallback((id: number) => attempt(() => deployMutation.mutateAsync(id)), [deployMutation]);

    return useMemo(
        () => ({
            deployments: query.data ?? [],
            canManage: canCreate && canUpdate,
            creating: createMutation.isPending,
            updating: updateMutation.isPending,
            removing: deleteMutation.isPending,
            deployingId: deployMutation.isPending ? (deployMutation.variables ?? null) : null,
            values: formValues,
            validate: validation,
            actions: { create, update, remove, deploy },
        }),
        [
            query.data,
            canCreate,
            canUpdate,
            createMutation.isPending,
            updateMutation.isPending,
            deleteMutation.isPending,
            deployMutation.isPending,
            deployMutation.variables,
            create,
            update,
            remove,
            deploy,
        ]
    );
}

const resolved = async () => true;

const sampleRuns: GitHubDeploymentRun[] = [
    {
        id: 2,
        status: 'success',
        trigger: 'webhook',
        commitSha: '4fcb1f440f904a1aa8bf7cc8a14d0f264fcb1f44',
        commitMessage: 'Update homepage hero',
        pusher: 'octocat',
        error: null,
        restartError: null,
        startedAt: '2026-12-19T10:00:00+00:00',
        finishedAt: '2026-12-19T10:00:12+00:00',
        createdAt: '2026-12-19T10:00:00+00:00',
    },
];

const sampleDeployment = (options: Partial<GitHubDeployment> = {}): GitHubDeployment => ({
    id: 1,
    repository: 'octocat/Hello-World',
    repositoryUrl: 'https://github.com/octocat/Hello-World',
    branch: 'main',
    targetPath: '',
    autoDeploy: true,
    autoRestart: true,
    hasToken: true,
    webhookCreated: true,
    webhookUrl: 'https://panel.example.test/api/github/webhook/examplekey',
    webhookSecret: 'example-secret',
    webhookError: null,
    lastStatus: 'success',
    lastError: null,
    lastDeployedSha: '4fcb1f440f904a1aa8bf7cc8a14d0f264fcb1f44',
    lastDeployedAt: '2026-12-19T10:00:12+00:00',
    createdAt: '2026-12-19T09:00:00+00:00',
    updatedAt: '2026-12-19T10:00:12+00:00',
    runs: sampleRuns,
    ...options,
});

const fixture = (options: Partial<ServerGitHubModel> = {}): ServerGitHubModel => ({
    deployments: [sampleDeployment()],
    canManage: true,
    creating: false,
    updating: false,
    removing: false,
    deployingId: null,
    values: formValues,
    validate: validation,
    actions: { create: resolved, update: resolved, remove: resolved, deploy: resolved },
    ...options,
});

implementViews({
    'page.server.github': {
        use: useGitHubPageModel,
        fixtures: pageStatusFixtures,
    },
    'server.github': {
        use: useGitHubModel,
        fixtures: {
            default: () => fixture(),
            multiple: () =>
                fixture({
                    deployments: [
                        sampleDeployment(),
                        sampleDeployment({
                            id: 2,
                            repository: 'octocat/Spoon-Knife',
                            repositoryUrl: 'https://github.com/octocat/Spoon-Knife',
                            branch: 'develop',
                            targetPath: 'site',
                            hasToken: false,
                            webhookCreated: false,
                            lastStatus: null,
                            lastError: null,
                            lastDeployedSha: null,
                            lastDeployedAt: null,
                            runs: [],
                        }),
                    ],
                }),
            empty: () => fixture({ deployments: [] }),
            readOnly: () => fixture({ canManage: false }),
            manualWebhook: () =>
                fixture({
                    deployments: [
                        sampleDeployment({
                            hasToken: false,
                            webhookCreated: false,
                            webhookError: null,
                            lastStatus: null,
                            lastDeployedSha: null,
                            lastDeployedAt: null,
                            runs: [],
                        }),
                    ],
                }),
            webhookError: () =>
                fixture({
                    deployments: [
                        sampleDeployment({
                            webhookCreated: false,
                            webhookError:
                                'GitHub could not create the webhook automatically (HTTP 403: Resource not accessible by personal access token).',
                            lastStatus: null,
                            lastDeployedSha: null,
                            lastDeployedAt: null,
                            runs: [],
                        }),
                    ],
                }),
            failed: () =>
                fixture({
                    deployments: [
                        sampleDeployment({
                            lastStatus: 'failed',
                            lastError: 'The repository archive did not contain any deployable files.',
                            lastDeployedSha: null,
                            lastDeployedAt: null,
                            runs: [
                                {
                                    ...sampleRuns[0],
                                    id: 3,
                                    status: 'failed',
                                    trigger: 'manual',
                                    error: 'The repository archive did not contain any deployable files.',
                                    startedAt: '2026-12-19T10:05:00+00:00',
                                    finishedAt: '2026-12-19T10:05:01+00:00',
                                    createdAt: '2026-12-19T10:05:00+00:00',
                                },
                            ],
                        }),
                    ],
                }),
            deploying: () =>
                fixture({
                    deployments: [
                        sampleDeployment({
                            lastStatus: 'running',
                            lastError: null,
                            runs: [
                                {
                                    ...sampleRuns[0],
                                    id: 4,
                                    status: 'running',
                                    trigger: 'webhook',
                                    commitMessage: 'Deploy latest changes',
                                    startedAt: '2026-12-19T10:10:00+00:00',
                                    finishedAt: null,
                                    createdAt: '2026-12-19T10:10:00+00:00',
                                },
                            ],
                        }),
                    ],
                    deployingId: 1,
                }),
        },
    },
});
