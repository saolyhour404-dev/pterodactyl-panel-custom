#!/usr/bin/env node
/**
 * Packages the compiled Panel and scripts/install-ubuntu.sh into one self-extracting installer.
 *
 * Usage: npm run build && node scripts/build-ubuntu-installer.mjs
 *
 * The source archive is appended after the shell script. The installer unpacks it to a temporary
 * directory, so the user only has to copy one file to the Ubuntu server.
 */
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
    appendFileSync,
    chmodSync,
    mkdtempSync,
    mkdirSync,
    readFileSync,
    rmSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const scriptFile = join(root, 'scripts', 'install-ubuntu.sh');
const outputDir = join(root, 'dist');
const outputFile = join(outputDir, 'pterodactyl-installer-ubuntu.sh');
const marker = '__PANEL_SOURCE_ARCHIVE_v1__';

// Only runtime files are packaged. Development dependencies, tests, docs, and local secrets never
// enter the archive; the compiled frontend under public/assets is included so Ubuntu needs no Node.
const sourceEntries = [
    'app',
    'bootstrap',
    'config',
    'database',
    'packages',
    'public',
    'resources',
    'routes',
    'storage',
    'artisan',
    'composer.json',
    'composer.lock',
    '.env.example',
    'update-panel.sh',
    'LICENSE.md',
];

const excludes = [
    'bootstrap/cache/*.php',
    'storage/logs/*.log',
    'storage/framework/cache/data/*',
    'storage/framework/sessions/*',
    'storage/framework/views/*',
    'storage/clockwork/*',
    'public/hot',
    '*.DS_Store',
    '.env',
];

const stageDir = mkdtempSync(join(tmpdir(), 'pterodactyl-ubuntu-release-'));

try {
    const archiveFile = join(stageDir, 'panel-source.tar.gz');
    const tarArgs = [
        '-czf',
        archiveFile,
        '-C',
        root,
        ...excludes.map((pattern) => `--exclude=${pattern}`),
        ...sourceEntries,
    ];
    const tar = spawnSync('tar', tarArgs, { stdio: 'inherit' });

    if (tar.error) {
        throw tar.error;
    }

    if (tar.status !== 0) {
        throw new Error(`Creating the source archive failed with exit code ${tar.status}.`);
    }

    const listing = spawnSync('tar', ['-tzf', archiveFile], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });

    if (listing.error) {
        throw listing.error;
    }

    if (listing.status !== 0) {
        throw new Error(`Listing the source archive failed with exit code ${listing.status}.`);
    }

    const entries = new Set(
        listing.stdout
            .split(/\r?\n/)
            .map((entry) => entry.replace(/^\.\//, '').replace(/\/$/, ''))
            .filter(Boolean)
    );

    const required = [
        'artisan',
        'composer.json',
        'composer.lock',
        '.env.example',
        'public/assets/manifest.json',
        'public/index.php',
        'app/Models/Egg.php',
        'resources/views',
        'database/migrations/2026_12_18_000000_add_banner_url_to_servers_and_eggs_table.php',
        'storage/logs',
        'bootstrap/cache',
    ];

    const missing = required.filter((entry) => !entries.has(entry));

    if (missing.length > 0) {
        throw new Error(`The release archive is missing required entries:\n${missing.map((entry) => `  - ${entry}`).join('\n')}`);
    }

    const forbidden = [...entries].filter(
        (entry) =>
            entry === '.env' ||
            entry === '.git' ||
            entry.startsWith('.git/') ||
            entry === 'node_modules' ||
            entry.startsWith('node_modules/') ||
            entry === 'vendor' ||
            entry.startsWith('vendor/') ||
            entry === 'tests' ||
            entry.startsWith('tests/')
    );

    if (forbidden.length > 0) {
        throw new Error(`The release archive unexpectedly contains development files:\n${forbidden.slice(0, 20).join('\n')}`);
    }

    mkdirSync(outputDir, { recursive: true });
    writeFileSync(outputFile, readFileSync(scriptFile));
    appendFileSync(outputFile, `\n${marker}\n`);
    appendFileSync(outputFile, readFileSync(archiveFile));
    chmodSync(outputFile, 0o755);

    const digest = createHash('sha256').update(readFileSync(outputFile)).digest('hex');
    writeFileSync(`${outputFile}.sha256`, `${digest}  ${basename(outputFile)}\n`);

    console.log(`Built ${outputFile}`);
    console.log(`Source archive: ${entries.size} entries, ${(readFileSync(archiveFile).length / 1024 / 1024).toFixed(1)} MiB compressed`);
    console.log(`SHA256: ${digest}`);
} finally {
    rmSync(stageDir, { recursive: true, force: true });
}
