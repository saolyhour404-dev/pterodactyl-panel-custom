/* oxlint-disable rules/generated-api-mutations, no-restricted-properties -- GitHub deployment endpoints are custom routes outside the generated OpenAPI client. */
import { queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import http from '@/api/http';
import { notifyHttpError } from '@/plugins/notifications';
import type { GitHubDeployment, GitHubDeploymentFormValues, GitHubDeploymentRun } from './types';

export type { GitHubDeployment, GitHubDeploymentFormValues, GitHubDeploymentRun } from './types';

interface RawRun {
    id: number;
    status: string;
    trigger: string;
    commit_sha: string | null;
    commit_message: string | null;
    pusher: string | null;
    error: string | null;
    restart_error: string | null;
    started_at: string | null;
    finished_at: string | null;
    created_at: string | null;
}

interface RawDeployment {
    id: number;
    repository: string;
    repository_url: string;
    branch: string;
    target_path: string;
    auto_deploy: boolean;
    auto_restart: boolean;
    has_token: boolean;
    webhook_created: boolean;
    webhook_url: string;
    webhook_secret: string;
    webhook_error: string | null;
    last_status: string | null;
    last_error: string | null;
    last_deployed_sha: string | null;
    last_deployed_at: string | null;
    created_at: string | null;
    updated_at: string | null;
    runs: RawRun[];
}

const base = (uuid: string) => `/api/github/servers/${uuid}/deployments`;

export const githubDeploymentsQueryKey = (uuid: string) => ['server-github-deployments', uuid] as const;

const mapRun = (run: RawRun): GitHubDeploymentRun => ({
    id: run.id,
    status: run.status,
    trigger: run.trigger,
    commitSha: run.commit_sha,
    commitMessage: run.commit_message,
    pusher: run.pusher,
    error: run.error,
    restartError: run.restart_error,
    startedAt: run.started_at,
    finishedAt: run.finished_at,
    createdAt: run.created_at,
});

const mapDeployment = (deployment: RawDeployment): GitHubDeployment => ({
    id: deployment.id,
    repository: deployment.repository,
    repositoryUrl: deployment.repository_url,
    branch: deployment.branch,
    targetPath: deployment.target_path,
    autoDeploy: deployment.auto_deploy,
    autoRestart: deployment.auto_restart,
    hasToken: deployment.has_token,
    webhookCreated: deployment.webhook_created,
    webhookUrl: deployment.webhook_url,
    webhookSecret: deployment.webhook_secret,
    webhookError: deployment.webhook_error,
    lastStatus: deployment.last_status,
    lastError: deployment.last_error,
    lastDeployedSha: deployment.last_deployed_sha,
    lastDeployedAt: deployment.last_deployed_at,
    createdAt: deployment.created_at,
    updatedAt: deployment.updated_at,
    runs: (deployment.runs ?? []).map(mapRun),
});

const fetchDeployments = async (uuid: string): Promise<GitHubDeployment[]> => {
    const { data } = await http.get<{ data: { attributes: RawDeployment }[] }>(base(uuid));

    return data.data.map((item) => mapDeployment(item.attributes));
};

export const githubDeploymentsQueryOptions = (uuid: string) =>
    queryOptions({
        queryKey: githubDeploymentsQueryKey(uuid),
        queryFn: () => fetchDeployments(uuid),
        retry: false,
    });

interface GitHubDeploymentRequestBody {
    repository: string;
    branch: string;
    target_path: string;
    auto_deploy: boolean;
    auto_restart: boolean;
    token?: string;
    remove_token?: boolean;
    deploy_now?: boolean;
}

const bodyFor = (values: GitHubDeploymentFormValues, includeDeployNow: boolean): GitHubDeploymentRequestBody => {
    const token = values.token.trim();
    const body: GitHubDeploymentRequestBody = {
        repository: values.repository.trim(),
        branch: values.branch.trim(),
        target_path: values.targetPath.trim(),
        auto_deploy: values.autoDeploy,
        auto_restart: values.autoRestart,
    };

    if (token !== '') {
        body.token = token;
    }

    if (token === '' && values.removeToken) {
        body.remove_token = true;
    }

    if (includeDeployNow) {
        body.deploy_now = values.deployNow;
    }

    return body;
};

const isActive = (deployment: GitHubDeployment): boolean =>
    deployment.lastStatus === 'pending' ||
    deployment.lastStatus === 'running' ||
    deployment.runs.some((run) => run.status === 'pending' || run.status === 'running');

export function useGitHubDeployments(uuid: string) {
    return useQuery({
        ...githubDeploymentsQueryOptions(uuid),
        enabled: uuid !== '',
        refetchInterval: (query) => (query.state.data?.some(isActive) ? 2500 : false),
    });
}

export const useCreateGitHubDeployment = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (values: GitHubDeploymentFormValues) => {
            const { data } = await http.post<{ object: string; attributes: RawDeployment }>(
                base(uuid),
                bodyFor(values, true)
            );

            return mapDeployment(data.attributes);
        },
        onSuccess: async (deployment) => {
            await queryClient.invalidateQueries({ queryKey: githubDeploymentsQueryKey(uuid) });
            toast.success('GitHub repository connected', {
                description: `${deployment.repository} (${deployment.branch}) to /${deployment.targetPath}`,
            });
        },
        onError: (error) => notifyHttpError(error, 'Unable to connect GitHub repository'),
    });
};

export const useUpdateGitHubDeployment = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async ({ id, values }: { id: number; values: GitHubDeploymentFormValues }) => {
            const { data } = await http.post<{ object: string; attributes: RawDeployment }>(
                `${base(uuid)}/${id}`,
                bodyFor(values, false)
            );

            return mapDeployment(data.attributes);
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: githubDeploymentsQueryKey(uuid) });
            toast.success('GitHub deployment updated');
        },
        onError: (error) => notifyHttpError(error, 'Unable to update GitHub deployment'),
    });
};

export const useDeleteGitHubDeployment = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (id: number) => {
            await http.delete(`${base(uuid)}/${id}`);
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: githubDeploymentsQueryKey(uuid) });
            toast.success('GitHub deployment removed');
        },
        onError: (error) => notifyHttpError(error, 'Unable to remove GitHub deployment'),
    });
};

export const useDeployGitHubDeployment = (uuid: string) => {
    const queryClient = useQueryClient();

    return useMutation({
        mutationFn: async (id: number) => {
            await http.post(`${base(uuid)}/${id}/deploy`);
        },
        onSuccess: async () => {
            await queryClient.invalidateQueries({ queryKey: githubDeploymentsQueryKey(uuid) });
            toast.success('Deployment queued');
        },
        onError: (error) => notifyHttpError(error, 'Unable to queue deployment'),
    });
};
