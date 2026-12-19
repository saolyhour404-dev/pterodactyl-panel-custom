import { describe, expect, it } from 'vitest';
import type { SdkServer } from '@/sdk';
import { detectRuntime } from '@/themes/classic/views/server/plugins/detect';
import { createTestServer } from '@/views/fixtures';

type ServerInput = Parameters<typeof createTestServer>[0] & {
    readonly image?: string;
    readonly invocation?: string;
    readonly variables?: Readonly<Record<string, string>>;
};

function server(input: ServerInput = {}): SdkServer {
    const built = createTestServer(input);
    const variableEntries = Object.entries(input.variables ?? {});
    const attributes: SdkServer['attributes'] = {
        ...built.attributes,
        docker_image: input.image ?? built.attributes.docker_image,
        invocation: input.invocation ?? built.attributes.invocation,
        relationships: {
            ...built.attributes.relationships,
            variables:
                variableEntries.length > 0
                    ? {
                          object: 'list',
                          data: variableEntries.map(([envVariable, value]) => ({
                              object: 'egg_variable',
                              attributes: {
                                  name: envVariable,
                                  description: '',
                                  env_variable: envVariable,
                                  default_value: value,
                                  server_value: null,
                                  is_editable: true,
                                  rules: '',
                              },
                          })),
                      }
                    : built.attributes.relationships?.variables,
        },
    };

    return { ...built, attributes };
}

describe('server runtime detection', () => {
    it('detects Paper from egg tags and the Minecraft version from startup variables', () => {
        const runtime = detectRuntime(
            server({ eggTags: ['minecraft', 'paper'], variables: { MINECRAFT_VERSION: '1.21.1' } })
        );

        expect(runtime.family).toBe('minecraft');
        expect(runtime.engine).toBe('paper');
        expect(runtime.version).toBe('1.21.1');
        expect(runtime.label).toBe('Minecraft · Paper 1.21.1');
        expect(runtime.supports).toEqual({ plugins: true, mods: false, modpacks: true, addons: false });
        expect(runtime.loaders).toEqual(['paper', 'spigot', 'bukkit']);
        expect(runtime.evidence).toContain('egg tags');
        expect(runtime.confidence).toBe('high');
    });

    it('detects Fabric mod servers from root files when metadata only names Java', () => {
        const runtime = detectRuntime(server({ image: 'ghcr.io/pterodactyl/yolks:java_21' }), [
            'fabric-server-mc.1.21.4.jar',
            'eula.txt',
            'server.properties',
            'mods',
        ]);

        expect(runtime.family).toBe('minecraft');
        expect(runtime.engine).toBe('fabric');
        expect(runtime.version).toBe('1.21.4');
        expect(runtime.supports).toMatchObject({ plugins: false, mods: true, modpacks: true, addons: false });
        expect(runtime.loaders).toContain('fabric');
        expect(runtime.evidence).toContain('Docker image');
        expect(runtime.evidence).toContain('root files');
    });

    it('detects Node.js with its version from the image and switches to runtime add-ons', () => {
        const runtime = detectRuntime(server({ eggTags: ['nodejs'], image: 'ghcr.io/pterodactyl/yolks:nodejs_22' }));

        expect(runtime.family).toBe('nodejs');
        expect(runtime.runtimeVersion).toBe('22');
        expect(runtime.label).toBe('Node.js 22');
        expect(runtime.supports).toEqual({ plugins: false, mods: false, modpacks: false, addons: true });
        expect(runtime.loaders).toEqual([]);
        expect(runtime.evidence).toEqual(expect.arrayContaining(['egg tags', 'Docker image']));
    });

    it('detects Python from root files and its version from the Docker image', () => {
        const runtime = detectRuntime(server({ image: 'ghcr.io/pterodactyl/yolks:python_3.12' }), [
            'main.py',
            'requirements.txt',
        ]);

        expect(runtime.family).toBe('python');
        expect(runtime.runtimeVersion).toBe('3.12');
        expect(runtime.label).toBe('Python 3.12');
        expect(runtime.supports.addons).toBe(true);
        expect(runtime.supports.plugins).toBe(false);
        expect(runtime.evidence).toContain('Docker image');
        expect(runtime.evidence).toContain('root files');
    });

    it('uses package.json as a Node.js hint for otherwise unknown servers', () => {
        const runtime = detectRuntime(server(), ['package.json', 'index.js']);

        expect(runtime.family).toBe('nodejs');
        expect(runtime.confidence).toBe('medium');
        expect(runtime.evidence).toEqual(['root files']);
    });

    it('does not offer Java installers for Bedrock or proxy servers', () => {
        const bedrock = detectRuntime(server({ eggTags: ['minecraft', 'bedrock'] }));
        const velocity = detectRuntime(server({ eggTags: ['minecraft', 'velocity'] }));

        expect(bedrock.engine).toBe('bedrock');
        expect(bedrock.supports).toEqual({ plugins: false, mods: false, modpacks: false, addons: false });
        expect(velocity.engine).toBe('velocity');
        expect(velocity.supports).toMatchObject({ plugins: true, modpacks: false });
        expect(velocity.loaders).toEqual(['velocity']);
    });

    it('returns a neutral runtime for an unrecognised server', () => {
        const runtime = detectRuntime(server());

        expect(runtime.family).toBe('generic');
        expect(runtime.label).toBe('Server');
        expect(runtime.confidence).toBe('low');
        expect(runtime.supports).toEqual({ plugins: false, mods: false, modpacks: false, addons: false });
        expect(runtime.evidence).toEqual([]);
    });

    it('falls back to the server name with low confidence', () => {
        const runtime = detectRuntime({ ...server(), attributes: { ...server().attributes, name: 'Python jobs' } });

        expect(runtime.family).toBe('python');
        expect(runtime.confidence).toBe('low');
        expect(runtime.evidence).toEqual(['server name']);
    });

    it('treats a Java-tagged application as a JVM runtime, not a Minecraft server', () => {
        const runtime = detectRuntime(
            server({ eggTags: ['java'], image: 'ghcr.io/pterodactyl/yolks:java_21', invocation: 'java -jar app.jar' })
        );

        expect(runtime.family).toBe('java');
        expect(runtime.engine).toBeNull();
        expect(runtime.label).toBe('Java 21');
        expect(runtime.supports).toEqual({ plugins: false, mods: false, modpacks: false, addons: false });
        expect(runtime.loaders).toEqual([]);
        expect(runtime.evidence).toContain('egg tags');
    });

    it('recovers a Minecraft server from a generic Java egg when its root files are scanned', () => {
        const runtime = detectRuntime(
            server({
                eggTags: ['java'],
                image: 'ghcr.io/pterodactyl/yolks:java_21',
                invocation: 'java -jar server.jar',
            }),
            ['eula.txt', 'server.properties', 'server.jar']
        );

        expect(runtime.family).toBe('minecraft');
        expect(runtime.engine).toBe('java');
        expect(runtime.label).toBe('Minecraft · Java');
        expect(runtime.supports).toMatchObject({ plugins: true, mods: false, modpacks: true, addons: false });
        expect(runtime.evidence).toEqual(expect.arrayContaining(['egg tags', 'root files']));
    });

    it('detects Bun from tags and image, and from bun.lock over package.json', () => {
        const tagged = detectRuntime(server({ eggTags: ['bun'], image: 'oven/bun:1.2.3' }));
        const fromFiles = detectRuntime(server(), ['package.json', 'bun.lock']);

        expect(tagged.family).toBe('bun');
        expect(tagged.runtimeVersion).toBe('1.2.3');
        expect(tagged.label).toBe('Bun 1.2.3');
        expect(tagged.supports).toEqual({ plugins: false, mods: false, modpacks: false, addons: true });
        expect(tagged.evidence).toEqual(expect.arrayContaining(['egg tags', 'Docker image']));
        expect(fromFiles.family).toBe('bun');
        expect(fromFiles.confidence).toBe('medium');
        expect(fromFiles.evidence).toEqual(['root files']);
    });

    it('detects Ruby from its Gemfile, Rakefile and image', () => {
        const runtime = detectRuntime(server({ image: 'ghcr.io/pterodactyl/yolks:ruby_3.3' }), [
            'Gemfile',
            'Rakefile',
            'app.rb',
        ]);

        expect(runtime.family).toBe('ruby');
        expect(runtime.runtimeVersion).toBe('3.3');
        expect(runtime.label).toBe('Ruby 3.3');
        expect(runtime.supports.addons).toBe(true);
        expect(runtime.evidence).toEqual(expect.arrayContaining(['Docker image', 'root files']));
    });

    it('detects PHP from composer.json and a PHP image', () => {
        const runtime = detectRuntime(server({ image: 'ghcr.io/pterodactyl/yolks:php_8.3' }), [
            'composer.json',
            'artisan',
            'public/index.php',
        ]);

        expect(runtime.family).toBe('php');
        expect(runtime.runtimeVersion).toBe('8.3');
        expect(runtime.label).toBe('PHP 8.3');
        expect(runtime.supports.addons).toBe(true);
        expect(runtime.evidence).toEqual(expect.arrayContaining(['Docker image', 'root files']));
    });

    it('detects Deno and Go from root files and reports their versions', () => {
        const deno = detectRuntime(server(), ['deno.jsonc', 'main.ts']);
        const go = detectRuntime(server({ image: 'golang:1.23' }), ['go.mod', 'main.go']);

        expect(deno.family).toBe('deno');
        expect(deno.label).toBe('Deno');
        expect(deno.supports.addons).toBe(false);
        expect(deno.evidence).toEqual(['root files']);
        expect(go.family).toBe('go');
        expect(go.runtimeVersion).toBe('1.23');
        expect(go.label).toBe('Go 1.23');
        expect(go.supports).toEqual({ plugins: false, mods: false, modpacks: false, addons: false });
    });

    it('reads a runtime version from a matching startup variable', () => {
        const java = detectRuntime(server({ eggTags: ['java'], variables: { JAVA_VERSION: '21' } }));
        const bun = detectRuntime(server({ eggTags: ['bun'], variables: { BUN_VERSION: '1.1.30' } }));

        expect(java.runtimeVersion).toBe('21');
        expect(java.label).toBe('Java 21');
        expect(bun.runtimeVersion).toBe('1.1.30');
        expect(bun.label).toBe('Bun 1.1.30');
    });
});
