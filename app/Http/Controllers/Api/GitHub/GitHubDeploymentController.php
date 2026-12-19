<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\GitHub;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Response;
use Pterodactyl\Http\Controllers\Api\Client\ClientApiController;
use Pterodactyl\Http\Requests\Api\GitHub\ManageGitHubDeploymentRequest;
use Pterodactyl\Http\Requests\Api\GitHub\StoreGitHubDeploymentRequest;
use Pterodactyl\Http\Requests\Api\GitHub\UpdateGitHubDeploymentRequest;
use Pterodactyl\Http\Requests\Api\GitHub\ViewGitHubDeploymentRequest;
use Pterodactyl\Models\GitHubDeployment;
use Pterodactyl\Models\GitHubDeploymentRun;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\GitHub\GitHubDeploymentService;
use Symfony\Component\HttpKernel\Exception\NotFoundHttpException;

class GitHubDeploymentController extends ClientApiController
{
    public function index(ViewGitHubDeploymentRequest $request, Server $server): JsonResponse
    {
        $deployments = $server->githubDeployments()
            ->with('runs')
            ->orderBy('id')
            ->get();

        return new JsonResponse([
            'object' => 'list',
            'data' => $deployments->map(fn (GitHubDeployment $deployment): array => $this->deploymentPayload($deployment))->values()->all(),
        ]);
    }

    public function store(StoreGitHubDeploymentRequest $request, GitHubDeploymentService $service, Server $server): JsonResponse
    {
        $result = $service->create($server, $request->user(), $request->validated());

        return new JsonResponse([
            ...$this->deploymentPayload($result['deployment']),
            'meta' => [
                'queued_run_id' => $result['run']?->id,
            ],
        ], Response::HTTP_CREATED);
    }

    public function update(
        UpdateGitHubDeploymentRequest $request,
        GitHubDeploymentService $service,
        Server $server,
        GitHubDeployment $githubDeployment,
    ): JsonResponse {
        $this->ensureBelongsToServer($server, $githubDeployment);

        $updated = $service->update($githubDeployment, $request->validated());

        return new JsonResponse($this->deploymentPayload($updated));
    }

    public function delete(
        ManageGitHubDeploymentRequest $request,
        GitHubDeploymentService $service,
        Server $server,
        GitHubDeployment $githubDeployment,
    ): JsonResponse {
        $this->ensureBelongsToServer($server, $githubDeployment);

        $service->delete($githubDeployment);

        return new JsonResponse([], Response::HTTP_NO_CONTENT);
    }

    public function deploy(
        ManageGitHubDeploymentRequest $request,
        GitHubDeploymentService $service,
        Server $server,
        GitHubDeployment $githubDeployment,
    ): JsonResponse {
        $this->ensureBelongsToServer($server, $githubDeployment);

        $run = $service->queueDeploy($githubDeployment, GitHubDeployment::TRIGGER_MANUAL);

        return new JsonResponse([
            'object' => GitHubDeploymentRun::RESOURCE_NAME,
            'attributes' => $this->runAttributes($run),
        ], Response::HTTP_ACCEPTED);
    }

    private function ensureBelongsToServer(Server $server, GitHubDeployment $deployment): void
    {
        throw_if($deployment->server_id !== $server->id, NotFoundHttpException::class, 'The requested resource was not found for this server.');
    }

    /**
     * @return array<string, mixed>
     */
    private function deploymentPayload(GitHubDeployment $deployment): array
    {
        $deployment->loadMissing('runs');

        return [
            'object' => GitHubDeployment::RESOURCE_NAME,
            'attributes' => [
                'id' => $deployment->id,
                'repository' => $deployment->repository,
                'repository_url' => 'https://github.com/'.$deployment->repository,
                'branch' => $deployment->branch,
                'target_path' => $deployment->target_path,
                'auto_deploy' => $deployment->auto_deploy,
                'auto_restart' => $deployment->auto_restart,
                'has_token' => $deployment->token !== null && $deployment->token !== '',
                'webhook_created' => $deployment->webhook_id !== null,
                'webhook_url' => $deployment->webhookUrl(),
                'webhook_secret' => $deployment->webhook_secret,
                'webhook_error' => $deployment->webhook_error,
                'last_status' => $deployment->last_status,
                'last_error' => $deployment->last_error,
                'last_deployed_sha' => $deployment->last_deployed_sha,
                'last_deployed_at' => $deployment->last_deployed_at?->toAtomString(),
                'created_at' => $deployment->created_at?->toAtomString(),
                'updated_at' => $deployment->updated_at?->toAtomString(),
                'runs' => $deployment->runs->take(10)->map(fn (GitHubDeploymentRun $run): array => $this->runAttributes($run))->values()->all(),
            ],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function runAttributes(GitHubDeploymentRun $run): array
    {
        return [
            'id' => $run->id,
            'status' => $run->status,
            'trigger' => $run->trigger,
            'commit_sha' => $run->commit_sha,
            'commit_message' => $run->commit_message,
            'pusher' => $run->pusher,
            'error' => $run->error,
            'restart_error' => $run->restart_error,
            'started_at' => $run->started_at?->toAtomString(),
            'finished_at' => $run->finished_at?->toAtomString(),
            'created_at' => $run->created_at?->toAtomString(),
        ];
    }
}
