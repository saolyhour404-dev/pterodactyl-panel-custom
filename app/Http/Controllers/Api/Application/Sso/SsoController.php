<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Api\Application\Sso;

use Illuminate\Http\JsonResponse;
use Illuminate\Validation\ValidationException;
use Pterodactyl\Actions\Sso\CreateSsoLoginLink;
use Pterodactyl\Contracts\Servers\CreatesServers;
use Pterodactyl\Contracts\Users\CreatesUsers;
use Pterodactyl\Exceptions\DisplayException;
use Pterodactyl\Http\Controllers\Api\Application\ApplicationApiController;
use Pterodactyl\Http\Requests\Api\Application\Sso\DeliverServerRequest;
use Pterodactyl\Http\Requests\Api\Application\Sso\SsoLoginRequest;
use Pterodactyl\Http\Requests\Api\Application\Sso\SsoReadRequest;
use Pterodactyl\Models\Egg;
use Pterodactyl\Models\Location;
use Pterodactyl\Models\Node;
use Pterodactyl\Models\Objects\DeploymentObject;
use Pterodactyl\Models\Server;
use Pterodactyl\Models\User;

class SsoController extends ApplicationApiController
{
    /**
     * Convenience aliases for the built-in web application eggs, accepted by the `egg`
     * field of the deliver endpoint in addition to an egg ID, UUID, or exact name.
     *
     * @var array<string, string>
     */
    public const array EGG_ALIASES = [
        'mysql' => 'MySQL (MariaDB 11.4)',
        'mariadb' => 'MySQL (MariaDB 11.4)',
        'database' => 'MySQL (MariaDB 11.4)',
        'redis' => 'Redis 7',
        'python' => 'Python Web App',
        'python-web' => 'Python Web App',
        'python-web-app' => 'Python Web App',
        'api' => 'Python Web App',
        'python-api' => 'Python Web App',
        'laravel' => 'Laravel Web App',
        'laravel-web' => 'Laravel Web App',
        'laravel-web-app' => 'Laravel Web App',
        'node' => 'Node.js Web App',
        'nodejs' => 'Node.js Web App',
        'node-web' => 'Node.js Web App',
        'node-web-app' => 'Node.js Web App',
        'nodejs-web-app' => 'Node.js Web App',
        'php' => 'PHP Web App',
        'php-web' => 'PHP Web App',
        'php-web-app' => 'PHP Web App',
        'wordpress' => 'PHP Web App',
        'symfony' => 'PHP Web App',
        'static' => 'Static Web App',
        'static-web' => 'Static Web App',
        'static-web-app' => 'Static Web App',
        'static-site' => 'Static Web App',
        'html' => 'Static Web App',
        'site' => 'Static Web App',
        'spa' => 'Static Web App',
        'go' => 'Go Web App',
        'golang' => 'Go Web App',
        'go-web' => 'Go Web App',
        'go-web-app' => 'Go Web App',
        'golang-web-app' => 'Go Web App',
        'go-api' => 'Go Web App',
        'java' => 'Java Web App',
        'java-web' => 'Java Web App',
        'java-web-app' => 'Java Web App',
        'spring' => 'Java Web App',
        'spring-boot' => 'Java Web App',
        'fullstack' => 'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
        'full-stack' => 'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
        'full-stack-web-app' => 'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
        'fullstack-web-app' => 'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
        'webapp' => 'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
        'web-app' => 'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
        'web' => 'Full-Stack Web App (MySQL + Redis + Python/Laravel)',
    ];

    public function resources(SsoReadRequest $request): JsonResponse
    {
        $nodes = Node::query()
            ->with('location')
            ->withSum('servers as sum_memory', 'memory')
            ->withSum('servers as sum_disk', 'disk')
            ->where('public', true)
            ->orderBy('id')
            ->get();

        $nodeData = $nodes->map(function (Node $node): array {
            $used = $node->allocatedResources();
            $memoryMax = (int) floor($node->memory * (1 + ($node->memory_overallocate / 100)));
            $diskMax = (int) floor($node->disk * (1 + ($node->disk_overallocate / 100)));

            return [
                'id' => $node->id,
                'name' => $node->name,
                'location_id' => $node->location_id,
                'location_short' => $node->location?->short,
                'fqdn' => $node->fqdn,
                'scheme' => $node->scheme,
                'public' => (bool) $node->public,
                'maintenance_mode' => (bool) $node->maintenance_mode,
                'memory_total_mb' => $node->memory,
                'memory_allocated_mb' => $used['memory'],
                'memory_available_mb' => max(0, $memoryMax - $used['memory']),
                'disk_total_mb' => $node->disk,
                'disk_allocated_mb' => $used['disk'],
                'disk_available_mb' => max(0, $diskMax - $used['disk']),
            ];
        })->values()->all();

        $locations = Location::query()
            ->orderBy('id')
            ->get()
            ->map(fn (Location $location): array => [
                'id' => $location->id,
                'short' => $location->short,
                'long' => $location->long,
            ])->values()->all();

        $eggs = Egg::query()
            ->with('tags')
            ->orderBy('name')
            ->get()
            ->map(function (Egg $egg): array {
                $images = is_array($egg->docker_images) ? array_values($egg->docker_images) : [];

                return [
                    'id' => $egg->id,
                    'uuid' => $egg->uuid,
                    'name' => $egg->name,
                    'author' => $egg->author,
                    'description' => $egg->description,
                    'default_image' => $images[0] ?? null,
                    'tags' => $egg->tags->pluck('slug')->values()->all(),
                ];
            })->values()->all();

        return new JsonResponse([
            'object' => 'sso_resources',
            'attributes' => [
                'panel_url' => mb_rtrim(config()->string('app.url'), '/'),
                'cpu_note' => 'CPU is a per-server limit sent in the delivery request (percent; 100 = one full core). Node selection auto-detects a viable public node by available RAM, disk/SSD, location, and egg compatibility.',
                'nodes' => $nodeData,
                'locations' => $locations,
                'eggs' => $eggs,
                'egg_aliases' => self::EGG_ALIASES,
            ],
        ]);
    }

    public function deliver(
        DeliverServerRequest $request,
        CreatesUsers $users,
        CreatesServers $servers,
        CreateSsoLoginLink $loginLinks,
    ): JsonResponse {
        $email = mb_trim($request->string('email')->toString());
        $externalId = $request->filled('external_id') ? $request->string('external_id')->toString() : null;

        if ($externalId !== null) {
            $existing = Server::query()
                ->with(['user', 'egg', 'node', 'allocation'])
                ->where('external_id', $externalId)
                ->first();

            if ($existing) {
                $owner = $existing->user;
                if (! $owner || mb_strtolower($owner->email) !== mb_strtolower($email)) {
                    throw new DisplayException('The provided external_id is already used by another customer.');
                }

                $link = $loginLinks->handle($owner, $this->serverRedirect($request, $existing));

                return new JsonResponse($this->deliveryPayload($existing, $owner, false, $link));
            }
        }

        $egg = $this->resolveEgg($request);

        $user = User::query()->where('email', $email)->first();

        if (! $user) {
            $username = $request->filled('username')
                ? mb_strtolower(mb_trim($request->string('username')->toString()))
                : $this->generateUsername($email);

            $user = $users->create([
                'email' => $email,
                'username' => $username,
                'name_first' => $request->filled('first_name') ? $request->string('first_name')->toString() : 'Server',
                'name_last' => $request->filled('last_name') ? $request->string('last_name')->toString() : 'User',
                'root_admin' => false,
            ]);
        }

        $memory = (int) ($request->filled('ram') ? $request->input('ram') : $request->input('memory'));
        $disk = (int) ($request->filled('ssd') ? $request->input('ssd') : $request->input('disk'));
        $cpu = $request->filled('cpu')
            ? (int) $request->input('cpu')
            : ($request->filled('cpu_limit') ? (int) $request->input('cpu_limit') : 100);

        $locations = [];
        if (is_array($request->input('locations'))) {
            foreach ($request->input('locations') as $locationId) {
                $locations[] = (int) $locationId;
            }
        }
        if ($request->filled('location')) {
            $locations[] = (int) $request->input('location');
        }
        if ($request->filled('location_id')) {
            $locations[] = (int) $request->input('location_id');
        }
        $locations = array_values(array_unique($locations));

        $environment = [];
        foreach ($egg->variables as $variable) {
            $environment[$variable->env_variable] = $variable->default_value;
        }
        $providedEnvironment = $request->input('environment');
        if (is_array($providedEnvironment)) {
            foreach ($providedEnvironment as $key => $value) {
                if (is_string($key) && ($value === null || is_scalar($value))) {
                    $environment[$key] = $value;
                }
            }
        }

        $images = is_array($egg->docker_images) ? array_values($egg->docker_images) : [];
        $image = $request->filled('docker_image')
            ? $request->string('docker_image')->toString()
            : (string) ($images[0] ?? '');

        if ($image === '') {
            throw ValidationException::withMessages(['egg' => ['The selected egg does not have a Docker image configured.']]);
        }

        $startup = $request->filled('startup')
            ? $request->string('startup')->toString()
            : (string) $egg->startup;

        $featureLimits = $request->input('feature_limits');
        $featureLimits = is_array($featureLimits) ? $featureLimits : [];

        $deployment = new DeploymentObject;
        $deployment->setDedicated($request->boolean('dedicated_ip'));
        $deployment->setLocations($locations);
        $deployment->setPorts(is_array($request->input('port_range')) ? array_values($request->input('port_range')) : []);
        $deployment->setTags([]);

        $server = $servers->create([
            'external_id' => $externalId,
            'name' => $request->filled('name') ? $request->string('name')->toString() : $egg->name.' Server',
            'description' => $request->filled('description') ? $request->string('description')->toString() : '',
            'owner_id' => $user->id,
            'egg_id' => $egg->id,
            'image' => $image,
            'startup' => $startup,
            'environment' => $environment,
            'skip_scripts' => $request->boolean('skip_scripts'),
            'oom_disabled' => true,
            'memory' => max(1, $memory),
            'swap' => 0,
            'disk' => max(1, $disk),
            'io' => 500,
            'cpu' => max(0, $cpu),
            'threads' => null,
            'database_limit' => max(0, (int) ($featureLimits['databases'] ?? 0)),
            'allocation_limit' => max(0, (int) ($featureLimits['allocations'] ?? 0)),
            'backup_limit' => max(0, (int) ($featureLimits['backups'] ?? 0)),
            'start_on_completion' => $request->boolean('start_on_completion'),
        ], $deployment);

        $link = $loginLinks->handle($user, $this->serverRedirect($request, $server));

        return new JsonResponse($this->deliveryPayload($server, $user, true, $link), 201);
    }

    public function login(SsoLoginRequest $request, CreateSsoLoginLink $loginLinks): JsonResponse
    {
        $email = mb_trim($request->string('email')->toString());
        $user = User::query()->where('email', $email)->first();

        if (! $user) {
            throw ValidationException::withMessages(['email' => ['No Panel user exists with that email address.']]);
        }

        $redirect = $request->filled('redirect') ? $request->string('redirect')->toString() : '/';

        if ($request->filled('server')) {
            $value = mb_trim($request->string('server')->toString());
            $server = Server::query()->where(function ($query) use ($value): void {
                if (ctype_digit($value)) {
                    $query->where('id', (int) $value);
                } else {
                    $query->where('uuid', $value)->orWhere('uuidShort', $value);
                }
            })->first();

            if (! $server) {
                throw ValidationException::withMessages(['server' => ['The requested server was not found.']]);
            }

            $canAccess = $user->root_admin || $user->accessibleServers()->where('servers.id', $server->id)->exists();
            if (! $canAccess) {
                throw new DisplayException('The Panel user does not have access to the requested server.');
            }

            if (! $request->filled('redirect')) {
                $redirect = '/server/'.$server->uuidShort;
            }
        }

        $link = $loginLinks->handle($user, $redirect);

        return new JsonResponse([
            'object' => 'sso_login',
            'attributes' => [
                'url' => $link['url'],
                'expires_at' => $link['expires_at'],
            ],
        ]);
    }

    private function resolveEgg(DeliverServerRequest $request): Egg
    {
        $eggId = $request->input('egg_id');
        $egg = null;

        if ($eggId !== null && $eggId !== '') {
            $egg = Egg::query()->with(['variables', 'tags'])->find((int) $eggId);
        } else {
            $value = mb_trim((string) $request->input('egg'));
            if ($value !== '') {
                if (ctype_digit($value)) {
                    $egg = Egg::query()->with(['variables', 'tags'])->find((int) $value);
                }

                if (! $egg) {
                    $egg = Egg::query()
                        ->with(['variables', 'tags'])
                        ->where(function ($query) use ($value): void {
                            $query->where('uuid', $value)
                                ->orWhereRaw('LOWER(name) = ?', [mb_strtolower($value)]);
                        })
                        ->first();
                }

                if (! $egg) {
                    $alias = self::EGG_ALIASES[mb_strtolower($value)] ?? null;
                    if ($alias !== null) {
                        $egg = Egg::query()
                            ->with(['variables', 'tags'])
                            ->whereRaw('LOWER(name) = ?', [mb_strtolower($alias)])
                            ->first();
                    }
                }
            }
        }

        if (! $egg) {
            $reference = $eggId !== null && $eggId !== '' ? (string) $eggId : (string) $request->input('egg');
            throw ValidationException::withMessages([
                'egg' => ["No egg was found matching '{$reference}'. Use an egg ID, UUID, exact egg name, or alias (mysql, redis, python, api, laravel, node, php, static, go, java, fullstack, web)."],
            ]);
        }

        return $egg;
    }

    private function generateUsername(string $email): string
    {
        $local = mb_strtolower(mb_substr($email, 0, mb_strpos($email, '@') ?: 191));
        $base = preg_replace('/[^a-z0-9._-]+/', '', $local) ?? '';
        $base = mb_trim($base, '._-');

        if (mb_strlen($base) < 3) {
            $base = 'user'.($base === '' ? 'account' : $base);
        }

        $base = mb_substr($base, 0, 24);
        $base = mb_trim($base, '._-');
        if (mb_strlen($base) < 3) {
            $base = 'useraccount';
        }

        $candidate = $base;
        $attempts = 0;

        while (User::query()->where('username', $candidate)->exists()) {
            $attempts++;
            $suffix = (string) random_int(1000, 9999);
            $candidate = mb_substr($base, 0, max(3, 24 - mb_strlen($suffix))).$suffix;

            if ($attempts > 50) {
                $candidate = 'user'.bin2hex(random_bytes(4));
                break;
            }
        }

        return $candidate;
    }

    private function serverRedirect(DeliverServerRequest $request, Server $server): string
    {
        if ($request->filled('redirect')) {
            return $request->string('redirect')->toString();
        }

        return '/server/'.$server->uuidShort;
    }

    /**
     * @param  array{url: string, token: string, expires_at: string}  $sso
     * @return array<string, mixed>
     */
    private function deliveryPayload(Server $server, User $user, bool $created, array $sso): array
    {
        $server->loadMissing(['egg', 'node', 'allocation']);
        $allocation = $server->allocation;
        $egg = $server->egg;
        $node = $server->node;

        return [
            'object' => 'sso_delivery',
            'attributes' => [
                'created' => $created,
                'panel_url' => mb_rtrim(config()->string('app.url'), '/'),
                'sso_url' => $sso['url'],
                'sso_expires_at' => $sso['expires_at'],
                'user' => [
                    'id' => $user->id,
                    'uuid' => $user->uuid,
                    'email' => $user->email,
                    'username' => $user->username,
                ],
                'server' => [
                    'id' => $server->id,
                    'uuid' => $server->uuid,
                    'identifier' => $server->uuidShort,
                    'name' => $server->name,
                    'status' => $server->status,
                    'external_id' => $server->external_id,
                    'node' => [
                        'id' => $node?->id,
                        'name' => $node?->name,
                        'location_id' => $node?->location_id,
                        'fqdn' => $node?->fqdn,
                    ],
                    'allocation' => $allocation ? [
                        'ip' => $allocation->ip,
                        'alias' => $allocation->ip_alias,
                        'port' => $allocation->port,
                        'address' => $allocation->ip.':'.$allocation->port,
                    ] : null,
                    'egg' => [
                        'id' => $egg?->id,
                        'name' => $egg?->name,
                    ],
                    'limits' => [
                        'memory' => $server->memory,
                        'cpu' => $server->cpu,
                        'disk' => $server->disk,
                        'swap' => $server->swap,
                        'io' => $server->io,
                    ],
                    'feature_limits' => [
                        'databases' => $server->database_limit,
                        'allocations' => $server->allocation_limit,
                        'backups' => $server->backup_limit,
                    ],
                    'created_at' => $server->created_at?->toAtomString(),
                ],
            ],
        ];
    }
}
