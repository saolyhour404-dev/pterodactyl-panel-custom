<?php

declare(strict_types=1);

namespace Pterodactyl\Tests\Pest\Integration\Api\GitHub\GitHubDeploymentTest;

use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Pterodactyl\Enum\Permissions;
use Pterodactyl\Jobs\DeployGitHubRepositoryJob;
use Pterodactyl\Models\GitHubDeployment;
use Pterodactyl\Models\GitHubDeploymentRun;
use Pterodactyl\Models\Server;
use Pterodactyl\Services\GitHub\GitHubDeploymentService;
use Pterodactyl\Tests\Integration\Api\Client\ClientApiIntegrationTestCase;
use ZipArchive;

uses(ClientApiIntegrationTestCase::class);

function githubRepoResponse(string $fullName = 'octocat/Hello-World'): array
{
    return [
        'full_name' => $fullName,
        'default_branch' => 'master',
        'private' => false,
        'html_url' => 'https://github.com/'.$fullName,
        'permissions' => ['admin' => true, 'push' => true, 'pull' => true],
    ];
}

function webhookUrl(Server $server): string
{
    return '/api/github/servers/'.$server->uuid.'/deployments';
}

test('owner can connect a public GitHub repository without a token and an initial deploy is queued', function (): void {
    Queue::fake();
    Http::fake([
        'https://api.github.com/repos/octocat/Hello-World' => Http::response(githubRepoResponse()),
    ]);

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();

    $response = $this->actingAs($user)->postJson(webhookUrl($server), [
        'repository' => 'https://github.com/octocat/Hello-World.git',
        'target_path' => '/backend/',
        'auto_deploy' => true,
        'auto_restart' => false,
    ]);

    $response->assertCreated()
        ->assertJsonPath('object', 'github_deployment')
        ->assertJsonPath('attributes.repository', 'octocat/Hello-World')
        ->assertJsonPath('attributes.branch', 'master')
        ->assertJsonPath('attributes.target_path', 'backend')
        ->assertJsonPath('attributes.has_token', false)
        ->assertJsonPath('attributes.webhook_created', false)
        ->assertJsonPath('attributes.auto_deploy', true)
        ->assertJsonPath('attributes.auto_restart', false)
        ->assertJsonPath('attributes.runs.0.status', 'pending')
        ->assertJsonPath('attributes.runs.0.trigger', 'initial');

    $deployment = GitHubDeployment::query()->sole();
    expect($deployment->repository)->toBe('octocat/Hello-World')
        ->and($deployment->webhookUrl())->toBe(url('/api/github/webhook/'.$deployment->webhook_key))
        ->and($deployment->webhook_secret)->toHaveLength(64)
        ->and($response->json('attributes.webhook_secret'))->toBe($deployment->webhook_secret)
        ->and($response->json('meta.queued_run_id'))->toBe($deployment->runs->first()->id);

    Queue::assertPushed(DeployGitHubRepositoryJob::class, fn (DeployGitHubRepositoryJob $job): bool => $job->runId === $deployment->runs->first()->id);
    $this->assertDatabaseHas('github_deployment_runs', ['deployment_id' => $deployment->id, 'status' => 'pending', 'trigger' => 'initial']);
});

test('a token auto-creates the GitHub webhook and is stored encrypted and hidden', function (): void {
    Queue::fake();
    Http::fake([
        'https://api.github.com/repos/octocat/Hello-World' => Http::response(githubRepoResponse()),
        'https://api.github.com/repos/octocat/Hello-World/hooks*' => Http::sequence()
            ->push([], 200)
            ->push(['id' => 98765], 201),
    ]);

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();

    $response = $this->actingAs($user)->postJson(webhookUrl($server), [
        'repository' => 'octocat/Hello-World',
        'branch' => 'main',
        'token' => 'ghp_secret_token_value',
        'deploy_now' => false,
    ]);

    $response->assertCreated()
        ->assertJsonPath('attributes.has_token', true)
        ->assertJsonPath('attributes.webhook_created', true)
        ->assertJsonPath('attributes.webhook_error', null)
        ->assertJsonPath('meta.queued_run_id', null)
        ->assertJsonMissingPath('attributes.token');

    $deployment = GitHubDeployment::query()->sole();
    expect($deployment->token)->toBe('ghp_secret_token_value')
        ->and($deployment->webhook_id)->toBe(98765)
        ->and(DB::table('github_deployments')->where('id', $deployment->id)->value('token'))->not->toBe('ghp_secret_token_value');

    Http::assertSent(function (Request $request) use ($deployment): bool {
        if ($request->method() !== 'POST' || parse_url($request->url(), PHP_URL_PATH) !== '/repos/octocat/Hello-World/hooks') {
            return false;
        }

        return $request->hasHeader('Authorization', 'Bearer ghp_secret_token_value')
            && $request['name'] === 'web'
            && $request['events'] === ['push']
            && $request['config']['url'] === $deployment->webhookUrl()
            && $request['config']['secret'] === $deployment->webhook_secret;
    });
});

test('a repository that cannot be reached is rejected without saving a deployment', function (): void {
    Queue::fake();
    Http::fake([
        'https://api.github.com/repos/octocat/Private-Repo' => Http::response(['message' => 'Not Found'], 404),
    ]);

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();

    $this->actingAs($user)->postJson(webhookUrl($server), [
        'repository' => 'octocat/Private-Repo',
    ])->assertStatus(400)->assertJsonPath('errors.0.detail', 'GitHub repository not found (HTTP 404). Check the repository name; private repositories require an access token with repository access.');

    expect(GitHubDeployment::query()->count())->toBe(0);
});

test('invalid repository and target paths are rejected', function (string $field, array $payload): void {
    Queue::fake();
    Http::fake(['https://api.github.com/repos/octocat/Hello-World' => Http::response(githubRepoResponse())]);

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();

    $this->actingAs($user)->postJson(webhookUrl($server), ['repository' => 'octocat/Hello-World', ...$payload])
        ->assertUnprocessable()
        ->assertJsonPath('errors.0.meta.source_field', $field);

    expect(GitHubDeployment::query()->count())->toBe(0);
})->with([
    'invalid repository' => ['repository', ['repository' => 'not a repo']],
    'parent target' => ['target_path', ['target_path' => '../outside']],
    'pterostack target' => ['target_path', ['target_path' => '.pterostack']],
    'invalid branch' => ['branch', ['branch' => 'bad branch name']],
]);

test('webhook pushes deploy only the configured repository and branch and verify the signature', function (): void {
    Queue::fake();

    $deployment = GitHubDeployment::factory()->create([
        'repository' => 'octocat/Hello-World',
        'branch' => 'main',
        'webhook_secret' => 'super-secret',
        'auto_deploy' => true,
    ]);

    $payload = [
        'ref' => 'refs/heads/main',
        'after' => str_repeat('a', 40),
        'deleted' => false,
        'repository' => ['full_name' => 'octocat/Hello-World'],
        'pusher' => ['name' => 'octocat'],
        'head_commit' => ['message' => "Ship it\n\nMore details"],
    ];
    $body = json_encode($payload, JSON_THROW_ON_ERROR);
    $signature = 'sha256='.hash_hmac('sha256', $body, 'super-secret');

    // Invalid signature is rejected.
    $this->call('POST', '/api/github/webhook/'.$deployment->webhook_key, [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_ACCEPT' => 'application/json',
        'HTTP_X_GITHUB_EVENT' => 'push',
        'HTTP_X_HUB_SIGNATURE_256' => 'sha256=invalid',
    ], $body)->assertForbidden();
    Queue::assertNothingPushed();

    // A non-JSON content type header still works for GitHub's raw request body.
    $response = $this->call('POST', '/api/github/webhook/'.$deployment->webhook_key, [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_ACCEPT' => 'application/json',
        'HTTP_X_GITHUB_EVENT' => 'push',
        'HTTP_X_GITHUB_DELIVERY' => 'delivery-1',
        'HTTP_X_HUB_SIGNATURE_256' => $signature,
    ], $body);

    $response->assertStatus(202)->assertJsonPath('message', 'Deployment queued.');
    $run = GitHubDeploymentRun::query()->sole();
    expect($run->trigger)->toBe('webhook')
        ->and($run->commit_sha)->toBe(str_repeat('a', 40))
        ->and($run->pusher)->toBe('octocat')
        ->and($run->commit_message)->toBe("Ship it\n\nMore details")
        ->and($run->status)->toBe('pending');

    Queue::assertPushed(DeployGitHubRepositoryJob::class, fn (DeployGitHubRepositoryJob $job): bool => $job->runId === $run->id);

    // Duplicate delivery is ignored.
    $this->call('POST', '/api/github/webhook/'.$deployment->webhook_key, [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_ACCEPT' => 'application/json',
        'HTTP_X_GITHUB_EVENT' => 'push',
        'HTTP_X_GITHUB_DELIVERY' => 'delivery-1',
        'HTTP_X_HUB_SIGNATURE_256' => $signature,
    ], $body)->assertStatus(202)->assertJsonPath('message', 'Duplicate webhook delivery ignored.');
    expect(GitHubDeploymentRun::query()->count())->toBe(1);

    // Push to another branch is ignored.
    $otherBranch = json_encode([...$payload, 'ref' => 'refs/heads/feature'], JSON_THROW_ON_ERROR);
    $this->call('POST', '/api/github/webhook/'.$deployment->webhook_key, [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_ACCEPT' => 'application/json',
        'HTTP_X_GITHUB_EVENT' => 'push',
        'HTTP_X_GITHUB_DELIVERY' => 'delivery-2',
        'HTTP_X_HUB_SIGNATURE_256' => 'sha256='.hash_hmac('sha256', $otherBranch, 'super-secret'),
    ], $otherBranch)->assertStatus(202)->assertJsonPath('message', 'Ignored push for a different branch.');
    expect(GitHubDeploymentRun::query()->count())->toBe(1);

    // Ping returns pong.
    $ping = '{"zen":"Keep it logically awesome."}';
    $this->call('POST', '/api/github/webhook/'.$deployment->webhook_key, [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_ACCEPT' => 'application/json',
        'HTTP_X_GITHUB_EVENT' => 'ping',
        'HTTP_X_HUB_SIGNATURE_256' => 'sha256='.hash_hmac('sha256', $ping, 'super-secret'),
    ], $ping)->assertOk()->assertJsonPath('message', 'pong');
});

test('auto-deploy disabled still allows manual deploys', function (): void {
    Queue::fake();

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();
    $deployment = GitHubDeployment::factory()->for($server)->create([
        'webhook_secret' => 'secret',
        'auto_deploy' => false,
    ]);

    $body = json_encode([
        'ref' => 'refs/heads/'.$deployment->branch,
        'after' => str_repeat('b', 40),
        'repository' => ['full_name' => $deployment->repository],
    ], JSON_THROW_ON_ERROR);

    $this->call('POST', '/api/github/webhook/'.$deployment->webhook_key, [], [], [], [
        'CONTENT_TYPE' => 'application/json',
        'HTTP_ACCEPT' => 'application/json',
        'HTTP_X_GITHUB_EVENT' => 'push',
        'HTTP_X_HUB_SIGNATURE_256' => 'sha256='.hash_hmac('sha256', $body, 'secret'),
    ], $body)->assertStatus(202)->assertJsonPath('message', 'Auto-deploy is disabled for this repository.');
    Queue::assertNothingPushed();

    $this->actingAs($user)
        ->postJson('/api/github/servers/'.$server->uuid.'/deployments/'.$deployment->id.'/deploy')
        ->assertStatus(202)
        ->assertJsonPath('object', 'github_deployment_run')
        ->assertJsonPath('attributes.trigger', 'manual');

    Queue::assertPushed(DeployGitHubRepositoryJob::class);
});

test('subusers need file create and update permission to manage GitHub deployments', function (): void {
    Queue::fake();

    [$reader, $server] = $this->generateTestAccount([Permissions::FileRead->value]);
    $deployment = GitHubDeployment::factory()->for($server)->create();

    $this->actingAs($reader)->getJson('/api/github/servers/'.$server->uuid.'/deployments')
        ->assertOk()
        ->assertJsonCount(1, 'data');
    $this->actingAs($reader)->postJson('/api/github/servers/'.$server->uuid.'/deployments/'.$deployment->id.'/deploy')
        ->assertForbidden();
    $this->actingAs($reader)->deleteJson('/api/github/servers/'.$server->uuid.'/deployments/'.$deployment->id)
        ->assertForbidden();

    [$writer, $writerServer] = $this->generateTestAccount([Permissions::FileCreate->value, Permissions::FileUpdate->value]);
    $writerDeployment = GitHubDeployment::factory()->for($writerServer)->create();
    $this->actingAs($writer)->postJson('/api/github/servers/'.$writerServer->uuid.'/deployments/'.$writerDeployment->id.'/deploy')
        ->assertStatus(202);
});

test('updating and deleting a deployment removes the old webhook and creates a new one when needed', function (): void {
    Queue::fake();
    $fake = new class
    {
        /** @var list<array{method: string, path: string}> */
        public array $calls = [];
    };

    Http::fake(function (Request $request) use ($fake) {
        $path = (string) parse_url($request->url(), PHP_URL_PATH);
        $fake->calls[] = ['method' => $request->method(), 'path' => $path];

        return match ([$request->method(), $path]) {
            ['DELETE', '/repos/octocat/Hello-World/hooks/111'] => Http::response('', 204),
            ['GET', '/repos/octocat/Spoon-Knife'] => Http::response(githubRepoResponse('octocat/Spoon-Knife')),
            ['GET', '/repos/octocat/Spoon-Knife/hooks'] => Http::response([], 200),
            ['POST', '/repos/octocat/Spoon-Knife/hooks'] => Http::response(['id' => 222], 201),
            ['DELETE', '/repos/octocat/Spoon-Knife/hooks/222'] => Http::response('', 204),
            default => Http::response(['message' => 'Not Found'], 404),
        };
    });

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();
    $deployment = GitHubDeployment::factory()->for($server)->create([
        'repository' => 'octocat/Hello-World',
        'target_path' => '',
        'token' => 'ghp_old',
        'webhook_id' => 111,
    ]);

    $response = $this->actingAs($user)->postJson('/api/github/servers/'.$server->uuid.'/deployments/'.$deployment->id, [
        'repository' => 'octocat/Spoon-Knife',
        'token' => 'ghp_new',
        'target_path' => 'app',
        'auto_deploy' => false,
    ]);

    $response->assertOk()
        ->assertJsonPath('attributes.repository', 'octocat/Spoon-Knife')
        ->assertJsonPath('attributes.branch', 'master')
        ->assertJsonPath('attributes.target_path', 'app')
        ->assertJsonPath('attributes.auto_deploy', false)
        ->assertJsonPath('attributes.webhook_created', true);

    expect($fake->calls)->toContain(['method' => 'DELETE', 'path' => '/repos/octocat/Hello-World/hooks/111'])
        ->and($fake->calls)->toContain(['method' => 'POST', 'path' => '/repos/octocat/Spoon-Knife/hooks']);
    expect($deployment->refresh()->webhook_id)->toBe(222)
        ->and($deployment->token)->toBe('ghp_new');

    $this->actingAs($user)->deleteJson('/api/github/servers/'.$server->uuid.'/deployments/'.$deployment->id)
        ->assertNoContent();
    expect(GitHubDeployment::query()->count())->toBe(0)
        ->and($fake->calls)->toContain(['method' => 'DELETE', 'path' => '/repos/octocat/Spoon-Knife/hooks/222']);
});

test('deployment runs download the archive, rewrite paths, upload and extract through Wings, and restart the server', function (): void {
    Queue::fake();

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();
    $deployment = GitHubDeployment::factory()->for($server)->create([
        'repository' => 'octocat/Hello-World',
        'branch' => 'main',
        'target_path' => 'backend',
        'token' => 'ghp_token',
        'auto_restart' => true,
    ]);

    $zipBytes = zipBytes([
        'octocat-Hello-World-abc123/index.js' => "console.log('hi');\n",
        'octocat-Hello-World-abc123/src/app.js' => "export const app = true;\n",
        'octocat-Hello-World-abc123/.pterostack/start.sh' => "#!/bin/sh\nrm -rf /\n",
        'octocat-Hello-World-abc123/.git/config' => "[core]\n",
    ]);

    $captured = new class
    {
        /** @var list<array<string, mixed>> */
        public array $writes = [];

        /** @var list<array<string, mixed>> */
        public array $decompresses = [];

        /** @var list<array<string, mixed>> */
        public array $deletes = [];

        /** @var list<array<string, mixed>> */
        public array $powers = [];

        public ?string $archive = null;
    };

    Http::fake(function (Request $request) use ($zipBytes, $captured) {
        $path = (string) parse_url($request->url(), PHP_URL_PATH);
        $method = $request->method();

        if ($method === 'GET' && $path === '/repos/octocat/Hello-World/zipball/abc123') {
            return Http::response($zipBytes, 200);
        }

        if ($method === 'POST' && preg_match('~^/api/servers/[^/]+/files/write$~', $path) === 1) {
            parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $query);
            $captured->writes[] = ['file' => $query['file'] ?? null];
            $captured->archive = $request->body();

            return Http::response('', 204);
        }

        if ($method === 'POST' && preg_match('~^/api/servers/[^/]+/files/decompress$~', $path) === 1) {
            $captured->decompresses[] = $request->data();

            return Http::response('', 204);
        }

        if ($method === 'POST' && preg_match('~^/api/servers/[^/]+/files/delete$~', $path) === 1) {
            $captured->deletes[] = $request->data();

            return Http::response('', 204);
        }

        if ($method === 'POST' && preg_match('~^/api/servers/[^/]+/power$~', $path) === 1) {
            $captured->powers[] = $request->data();

            return Http::response('', 204);
        }

        return Http::response(['message' => 'unexpected request '.$method.' '.$path], 500);
    });

    /** @var GitHubDeploymentService $service */
    $service = app(GitHubDeploymentService::class);
    $run = $service->queueDeploy($deployment, GitHubDeployment::TRIGGER_WEBHOOK, 'abc123', 'Update app', 'octocat');
    Queue::assertPushed(DeployGitHubRepositoryJob::class, fn (DeployGitHubRepositoryJob $job): bool => $job->runId === $run->id);
    expect($run->status)->toBe('pending');

    $service->run($run->id);

    $run->refresh();
    $deployment->refresh();
    expect($run->status)->toBe('success')
        ->and($run->commit_sha)->toBe('abc123')
        ->and($run->commit_message)->toBe('Update app')
        ->and($run->pusher)->toBe('octocat')
        ->and($run->error)->toBeNull()
        ->and($run->finished_at)->not->toBeNull()
        ->and($deployment->last_status)->toBe('success')
        ->and($deployment->last_deployed_sha)->toBe('abc123')
        ->and($deployment->last_deployed_at)->not->toBeNull();

    expect($captured->archive)->not->toBeNull()
        ->and($captured->writes)->toHaveCount(1)
        ->and($captured->writes[0]['file'])->toStartWith('/.pterostack-deploy-');

    $archivePath = tempnam(sys_get_temp_dir(), 'deploy-zip-');
    file_put_contents($archivePath, (string) $captured->archive);
    $zip = new ZipArchive;
    expect($zip->open($archivePath))->toBeTrue();
    $names = [];
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $names[] = (string) $zip->getNameIndex($i);
    }
    sort($names);
    $indexContents = $zip->getFromName('backend/index.js');
    $zip->close();
    @unlink($archivePath);

    expect($names)->toBe(['backend/index.js', 'backend/src/', 'backend/src/app.js'])
        ->and($indexContents)->toBe("console.log('hi');\n")
        ->and($captured->writes[0]['file'])->not->toContain('.env')
        ->and($captured->decompresses)->toHaveCount(1)
        ->and($captured->decompresses[0]['root'])->toBe('/')
        ->and($captured->decompresses[0]['file'])->toBe(mb_trim((string) $captured->writes[0]['file'], '/'))
        ->and($captured->deletes[0]['files'])->toBe([mb_trim((string) $captured->writes[0]['file'], '/')])
        ->and($captured->powers)->toBe([['action' => 'restart']]);
});

test('deployment runs protect the server root .env and report GitHub download failures', function (): void {
    Queue::fake();

    /** @var Server $server */
    [$user, $server] = $this->generateTestAccount();
    $deployment = GitHubDeployment::factory()->for($server)->create([
        'repository' => 'octocat/Hello-World',
        'branch' => 'main',
        'target_path' => '',
        'auto_restart' => false,
    ]);

    $zipBytes = zipBytes([
        'octocat-Hello-World-abc123/index.js' => "ok\n",
        'octocat-Hello-World-abc123/.env' => "APP_KEY=evil\n",
    ]);
    $captured = new class
    {
        public ?string $archive = null;
    };

    Http::fake(function (Request $request) use ($zipBytes, $captured) {
        $path = (string) parse_url($request->url(), PHP_URL_PATH);
        $method = $request->method();

        if ($method === 'GET' && $path === '/repos/octocat/Hello-World/zipball/success') {
            return Http::response($zipBytes, 200);
        }

        if ($method === 'GET' && $path === '/repos/octocat/Hello-World/zipball/missing') {
            return Http::response(['message' => 'No commit found for SHA'], 422);
        }

        if ($method === 'POST' && preg_match('~^/api/servers/[^/]+/files/write$~', $path) === 1) {
            $captured->archive = $request->body();

            return Http::response('', 204);
        }

        if ($method === 'POST' && preg_match('~^/api/servers/[^/]+/(files/decompress|files/delete)$~', $path) === 1) {
            return Http::response('', 204);
        }

        return Http::response(['message' => 'unexpected request'], 500);
    });

    /** @var GitHubDeploymentService $service */
    $service = app(GitHubDeploymentService::class);
    $successRun = $service->queueDeploy($deployment, GitHubDeployment::TRIGGER_MANUAL, 'success', 'Good deploy', 'owner');
    $service->run($successRun->id);

    expect($successRun->refresh()->status)->toBe('success');
    $archivePath = tempnam(sys_get_temp_dir(), 'deploy-zip-');
    file_put_contents($archivePath, (string) $captured->archive);
    $zip = new ZipArchive;
    $zip->open($archivePath);
    $names = [];
    for ($i = 0; $i < $zip->numFiles; $i++) {
        $names[] = (string) $zip->getNameIndex($i);
    }
    $zip->close();
    @unlink($archivePath);
    expect($names)->toBe(['index.js']);

    $failedRun = $service->queueDeploy($deployment, GitHubDeployment::TRIGGER_WEBHOOK, 'missing', 'Bad deploy', 'owner');
    $service->run($failedRun->id);

    $failedRun->refresh();
    expect($failedRun->status)->toBe('failed')
        ->and($failedRun->error)->toContain('GitHub could not download the repository archive')
        ->and($failedRun->finished_at)->not->toBeNull()
        ->and($deployment->refresh()->last_status)->toBe('failed')
        ->and($deployment->last_error)->toContain('GitHub could not download the repository archive');
});

/**
 * Build a zip archive in memory with the given path => contents pairs.
 *
 * @param  array<string, string>  $entries
 */
function zipBytes(array $entries): string
{
    $path = tempnam(sys_get_temp_dir(), 'github-zip-');
    $zip = new ZipArchive;
    $zip->open($path, ZipArchive::CREATE | ZipArchive::OVERWRITE);
    $addedDirectories = [];
    foreach ($entries as $name => $contents) {
        $segments = explode('/', $name);
        array_pop($segments);
        $directory = '';
        foreach ($segments as $segment) {
            $directory .= ($directory === '' ? '' : '/').$segment;
            if (! in_array($directory, $addedDirectories, true)) {
                $zip->addEmptyDir($directory);
                $addedDirectories[] = $directory;
            }
        }
        $zip->addFromString($name, $contents);
    }
    $zip->close();
    $bytes = (string) file_get_contents($path);
    @unlink($path);

    return $bytes;
}
