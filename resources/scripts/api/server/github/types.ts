export interface GitHubDeploymentRun {
    readonly id: number;
    readonly status: string;
    readonly trigger: string;
    readonly commitSha: string | null;
    readonly commitMessage: string | null;
    readonly pusher: string | null;
    readonly error: string | null;
    readonly restartError: string | null;
    readonly startedAt: string | null;
    readonly finishedAt: string | null;
    readonly createdAt: string | null;
}

export interface GitHubDeployment {
    readonly id: number;
    readonly repository: string;
    readonly repositoryUrl: string;
    readonly branch: string;
    readonly targetPath: string;
    readonly autoDeploy: boolean;
    readonly autoRestart: boolean;
    readonly hasToken: boolean;
    readonly webhookCreated: boolean;
    readonly webhookUrl: string;
    readonly webhookSecret: string;
    readonly webhookError: string | null;
    readonly lastStatus: string | null;
    readonly lastError: string | null;
    readonly lastDeployedSha: string | null;
    readonly lastDeployedAt: string | null;
    readonly createdAt: string | null;
    readonly updatedAt: string | null;
    readonly runs: readonly GitHubDeploymentRun[];
}

export interface GitHubDeploymentFormValues {
    readonly repository: string;
    readonly branch: string;
    readonly targetPath: string;
    readonly token: string;
    readonly removeToken: boolean;
    readonly autoDeploy: boolean;
    readonly autoRestart: boolean;
    readonly deployNow: boolean;
}
