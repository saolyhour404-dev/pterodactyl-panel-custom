<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\GitHub;

use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Models\GitHubDeployment;
use Pterodactyl\Services\GitHub\GitHubDeploymentService;

class GitHubWebhookController extends Controller
{
    public function __invoke(Request $request, string $key, GitHubDeploymentService $service): JsonResponse
    {
        $deployment = GitHubDeployment::query()->where('webhook_key', $key)->first();
        if (! $deployment instanceof GitHubDeployment) {
            return new JsonResponse(['message' => 'Unknown webhook.'], JsonResponse::HTTP_NOT_FOUND);
        }

        $body = $request->getContent();
        $signature = $request->header('X-Hub-Signature-256');
        $expected = 'sha256='.hash_hmac('sha256', $body, $deployment->webhook_secret);
        if (! is_string($signature) || ! hash_equals($expected, $signature)) {
            return new JsonResponse(['message' => 'Invalid webhook signature.'], JsonResponse::HTTP_FORBIDDEN);
        }

        $event = $request->header('X-GitHub-Event');
        if ($event === 'ping') {
            return new JsonResponse(['message' => 'pong']);
        }

        if ($event !== 'push') {
            return new JsonResponse(['message' => 'Ignored event: only push events deploy.'], JsonResponse::HTTP_ACCEPTED);
        }

        $payload = json_decode($body, true);
        if (! is_array($payload)) {
            return new JsonResponse(['message' => 'Invalid JSON payload.'], JsonResponse::HTTP_BAD_REQUEST);
        }

        $repository = $payload['repository']['full_name'] ?? null;
        if (! is_string($repository) || mb_strtolower($repository) !== mb_strtolower($deployment->repository)) {
            return new JsonResponse(['message' => 'Ignored push for a different repository.'], JsonResponse::HTTP_ACCEPTED);
        }

        $ref = $payload['ref'] ?? null;
        if (! is_string($ref) || $ref !== 'refs/heads/'.$deployment->branch) {
            return new JsonResponse(['message' => 'Ignored push for a different branch.'], JsonResponse::HTTP_ACCEPTED);
        }

        $sha = is_string($payload['after'] ?? null) ? $payload['after'] : null;
        if (($payload['deleted'] ?? false) === true || $sha === str_repeat('0', 40)) {
            return new JsonResponse(['message' => 'Ignored branch deletion.'], JsonResponse::HTTP_ACCEPTED);
        }

        if (! $deployment->auto_deploy) {
            return new JsonResponse(['message' => 'Auto-deploy is disabled for this repository.'], JsonResponse::HTTP_ACCEPTED);
        }

        $delivery = $request->header('X-GitHub-Delivery');
        if (is_string($delivery) && $delivery !== '' && ! Cache::add('github:webhook:'.sha1($delivery), true, 600)) {
            return new JsonResponse(['message' => 'Duplicate webhook delivery ignored.'], JsonResponse::HTTP_ACCEPTED);
        }

        $headCommit = is_array($payload['head_commit'] ?? null) ? $payload['head_commit'] : [];
        $message = is_string($headCommit['message'] ?? null) ? mb_substr($headCommit['message'], 0, 5000) : null;
        $pusher = null;
        if (is_array($payload['pusher'] ?? null) && is_string($payload['pusher']['name'] ?? null)) {
            $pusher = $payload['pusher']['name'];
        } elseif (is_array($payload['sender'] ?? null) && is_string($payload['sender']['login'] ?? null)) {
            $pusher = $payload['sender']['login'];
        }

        $run = $service->queueDeploy(
            $deployment,
            GitHubDeployment::TRIGGER_WEBHOOK,
            $sha,
            $message,
            $pusher,
        );

        return new JsonResponse([
            'message' => 'Deployment queued.',
            'run_id' => $run->id,
        ], JsonResponse::HTTP_ACCEPTED);
    }
}
