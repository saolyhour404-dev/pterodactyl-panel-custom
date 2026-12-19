import { useEffect, useState } from 'react';
import { Check, ExternalLink, Puzzle, Search, X } from 'lucide-react';
import { Alert, Badge, Button, http, httpErrorToHuman, Icon, toast } from '@/sdk';
import type { DetectedRuntime } from './detect';

type ProjectType = 'plugin' | 'mod';

interface ModrinthProject {
    readonly project_id: string;
    readonly slug: string;
    readonly title: string;
    readonly description: string;
    readonly icon_url: string | null;
    readonly downloads: number;
    readonly categories: readonly string[];
}

interface ModrinthSearchResponse {
    readonly hits: readonly ModrinthProject[];
}

interface ModrinthFile {
    readonly url: string;
    readonly filename: string;
    readonly primary: boolean;
}

interface ModrinthVersion {
    readonly name: string;
    readonly version_number: string;
    readonly game_versions: readonly string[];
    readonly loaders: readonly string[];
    readonly files: readonly ModrinthFile[];
}

const API = 'https://api.modrinth.com/v2';

async function readJson<T>(url: string, signal?: AbortSignal): Promise<T> {
    const response = await fetch(url, { signal, headers: { Accept: 'application/json' } });

    if (!response.ok) {
        throw new Error(`Modrinth could not be reached (HTTP ${response.status}).`);
    }

    return (await response.json()) as T;
}

export async function searchModrinth(
    projectType: ProjectType,
    query: string,
    signal?: AbortSignal
): Promise<readonly ModrinthProject[]> {
    const params = new URLSearchParams({
        limit: '8',
        index: 'downloads',
        facets: JSON.stringify([[`project_type:${projectType}`]]),
    });

    if (query.trim()) {
        params.set('query', query.trim());
    }

    const response = await readJson<ModrinthSearchResponse>(`${API}/search?${params.toString()}`, signal);

    return response.hits;
}

interface InstallProjectOptions {
    readonly uuid: string;
    readonly runtime: DetectedRuntime;
    readonly projectType: ProjectType;
    readonly projectId: string;
    readonly existingNames?: ReadonlySet<string>;
    readonly signal?: AbortSignal;
}

export interface InstalledProjectFile {
    readonly filename: string;
    readonly version: string;
    readonly directory: 'plugins' | 'mods';
}

/**
 * Resolves the newest compatible Modrinth version and asks Wings to pull its primary file
 * straight into the server's plugins/ or mods/ folder. Uses the existing client file API.
 */
export async function installModrinthProject(options: InstallProjectOptions): Promise<InstalledProjectFile> {
    const { uuid, runtime, projectType, projectId, existingNames, signal } = options;
    const directory = projectType === 'plugin' ? 'plugins' : 'mods';
    const params = new URLSearchParams();

    if (runtime.loaders.length > 0) {
        params.set('loaders', JSON.stringify(runtime.loaders));
    }

    if (runtime.version) {
        params.set('game_versions', JSON.stringify([runtime.version]));
    }

    const query = params.size > 0 ? `?${params.toString()}` : '';
    const versions = await readJson<readonly ModrinthVersion[]>(`${API}/project/${projectId}/version${query}`, signal);
    const version = versions.find(({ files }) => files.some(({ primary }) => primary)) ?? versions[0];

    if (!version) {
        throw new Error(`No compatible build was found for ${runtime.label}. The project may not support this server.`);
    }

    const file = version.files.find(({ primary }) => primary) ?? version.files[0];

    if (!file) {
        throw new Error('This Modrinth version has no downloadable file.');
    }

    if (!existingNames?.has(directory)) {
        try {
            await http.post(`/api/client/servers/${encodeURIComponent(uuid)}/files/create-folder`, {
                root: '/',
                name: directory,
            });
        } catch {
            // The folder may already exist (or the listing may not have loaded); pulling to it will tell us.
        }
    }

    await http.post(
        `/api/client/servers/${encodeURIComponent(uuid)}/files/pull`,
        {
            url: file.url,
            directory: `/${directory}`,
            filename: file.filename,
            foreground: true,
        },
        { timeout: 180_000, signal }
    );

    return { filename: file.filename, version: version.version_number, directory };
}

function ProjectIcon({ project }: { project: ModrinthProject }) {
    const [failed, setFailed] = useState(false);

    if (!project.icon_url || failed) {
        return (
            <span className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground'>
                <Puzzle aria-hidden className='size-4.5' />
            </span>
        );
    }

    return (
        <img
            src={project.icon_url}
            alt=''
            loading='lazy'
            onError={() => setFailed(true)}
            className='size-10 shrink-0 rounded-lg bg-secondary object-cover'
        />
    );
}

function ProjectRow({
    project,
    projectType,
    installing,
    busy,
    installed,
    canInstall,
    onInstall,
}: {
    project: ModrinthProject;
    projectType: ProjectType;
    installing: boolean;
    busy: boolean;
    installed: boolean;
    canInstall: boolean;
    onInstall: () => void;
}) {
    const downloads = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(
        project.downloads
    );
    const href = `https://modrinth.com/${projectType}/${project.slug}`;

    return (
        <li className='flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:flex-row sm:items-center'>
            <div className='flex min-w-0 flex-1 items-start gap-3'>
                <ProjectIcon project={project} />
                <div className='min-w-0 flex-1'>
                    <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                        <a
                            href={href}
                            target='_blank'
                            rel='noreferrer'
                            className='inline-flex items-center gap-1 rounded-sm font-medium text-foreground no-underline transition-colors hover:text-primary'
                        >
                            {project.title}
                            <ExternalLink aria-hidden className='size-3.5' />
                        </a>
                        <span className='text-xs tabular-nums text-muted-foreground'>{downloads} downloads</span>
                    </div>
                    <p className='mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground'>
                        {project.description}
                    </p>
                    <div className='mt-2 flex flex-wrap gap-1.5'>
                        {project.categories.slice(0, 3).map((category) => (
                            <Badge key={category} tone='neutral' variant='soft' size='sm'>
                                {category}
                            </Badge>
                        ))}
                    </div>
                </div>
            </div>
            <div className='shrink-0 sm:self-center'>
                <Button
                    type='button'
                    isSecondary
                    size='small'
                    className='h-9 w-full px-3 sm:w-auto'
                    isLoading={installing}
                    disabled={!canInstall || installed || (busy && !installing)}
                    onClick={onInstall}
                >
                    {installed && <Check aria-hidden className='size-4' />}
                    {installed ? 'Installed' : 'Install'}
                </Button>
            </div>
        </li>
    );
}

function SearchField({
    projectType,
    query,
    onQueryChange,
}: {
    projectType: ProjectType;
    query: string;
    onQueryChange: (query: string) => void;
}) {
    const noun = projectType === 'plugin' ? 'plugins' : 'mods';

    return (
        <div className='relative min-w-0 flex-1 sm:max-w-md'>
            <Icon
                icon={Search}
                aria-hidden
                className='pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground'
            />
            <input
                type='search'
                value={query}
                onChange={(event) => onQueryChange(event.currentTarget.value)}
                placeholder={`Search ${noun} on Modrinth…`}
                aria-label={`Search ${noun}`}
                className='h-10 w-full rounded-lg border border-input-border bg-input pl-9 pr-9 text-sm text-foreground shadow-xs outline-hidden transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-primary focus:ring-3 focus:ring-ring/20'
            />
            {query && (
                <button
                    type='button'
                    aria-label='Clear search'
                    onClick={() => onQueryChange('')}
                    className='absolute right-3 top-1/2 inline-flex size-5 -translate-y-1/2 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground'
                >
                    <X aria-hidden className='size-3.5' />
                </button>
            )}
        </div>
    );
}

const skeletonRows = [0, 1, 2];

function CatalogResults({
    loading,
    error,
    projects,
    projectType,
    canInstall,
    installing,
    installed,
    onRetry,
    onInstall,
}: {
    loading: boolean;
    error: string | null;
    projects: readonly ModrinthProject[] | null;
    projectType: ProjectType;
    canInstall: boolean;
    installing: string | null;
    installed: ReadonlySet<string>;
    onRetry: () => void;
    onInstall: (project: ModrinthProject) => void;
}) {
    if (loading) {
        return (
            <div className='space-y-2.5' aria-label='Loading projects'>
                {skeletonRows.map((row) => (
                    <div key={row} className='flex items-center gap-3 rounded-xl border border-border bg-card p-4'>
                        <span className='size-10 shrink-0 animate-pulse rounded-lg bg-secondary' />
                        <div className='flex-1 space-y-2'>
                            <span className='block h-3.5 w-1/3 animate-pulse rounded bg-secondary' />
                            <span className='block h-3 w-4/5 animate-pulse rounded bg-secondary' />
                        </div>
                    </div>
                ))}
            </div>
        );
    }

    if (error) {
        return (
            <div className='rounded-xl border border-destructive/20 bg-destructive/5 p-4'>
                <p className='text-sm font-medium text-foreground'>The catalog could not be loaded</p>
                <p className='mt-1 text-sm text-muted-foreground'>{error}</p>
                <Button.Text type='button' size='xsmall' className='mt-3' onClick={onRetry}>
                    Try again
                </Button.Text>
            </div>
        );
    }

    if (!projects) {
        return null;
    }

    if (projects.length === 0) {
        return (
            <div className='rounded-xl border border-dashed border-border bg-secondary/30 p-8 text-center'>
                <p className='text-sm font-medium text-foreground'>No projects found</p>
                <p className='mt-1 text-sm text-muted-foreground'>Try a shorter name, or check the spelling.</p>
            </div>
        );
    }

    return (
        <ul className='space-y-2.5'>
            {projects.map((project) => (
                <ProjectRow
                    key={project.project_id}
                    project={project}
                    projectType={projectType}
                    installing={installing === project.project_id}
                    busy={installing !== null}
                    installed={installed.has(project.project_id)}
                    canInstall={canInstall}
                    onInstall={() => onInstall(project)}
                />
            ))}
        </ul>
    );
}

export default function ModrinthBrowser({
    runtime,
    uuid,
    projectType,
    canInstall,
    existingNames,
    onInstalled,
}: {
    runtime: DetectedRuntime;
    uuid: string;
    projectType: ProjectType;
    canInstall: boolean;
    existingNames?: ReadonlySet<string>;
    onInstalled?: () => void;
}) {
    const [query, setQuery] = useState('');
    const [debouncedQuery, setDebouncedQuery] = useState('');
    const [projects, setProjects] = useState<readonly ModrinthProject[] | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [reload, setReload] = useState(0);
    const [installing, setInstalling] = useState<string | null>(null);
    const [installed, setInstalled] = useState<ReadonlySet<string>>(new Set());

    useEffect(() => {
        const timeout = window.setTimeout(() => setDebouncedQuery(query.trim()), 350);

        return () => window.clearTimeout(timeout);
    }, [query]);

    useEffect(() => {
        const controller = new AbortController();

        setLoading(true);
        setError(null);

        void searchModrinth(projectType, debouncedQuery, controller.signal)
            .then((hits) => {
                if (!controller.signal.aborted) {
                    setProjects(hits);
                }
            })
            .catch((cause: unknown) => {
                if (!controller.signal.aborted) {
                    setError(cause instanceof Error ? cause.message : 'Modrinth could not be reached.');
                }
            })
            .finally(() => {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            });

        return () => controller.abort();
    }, [projectType, debouncedQuery, reload]);

    const install = async (project: ModrinthProject) => {
        setInstalling(project.project_id);

        try {
            const result = await installModrinthProject({
                uuid,
                runtime,
                projectType,
                projectId: project.project_id,
                existingNames,
            });

            setInstalled((current) => new Set(current).add(project.project_id));
            toast.success(`Installed ${project.title}`, {
                description: `${result.filename} was added to /${result.directory}. Restart the server to load it.`,
            });
            onInstalled?.();
        } catch (cause) {
            toast.error(`Could not install ${project.title}`, { description: httpErrorToHuman(cause) });
        } finally {
            setInstalling(null);
        }
    };

    const target = projectType === 'plugin' ? 'plugins' : 'mods';
    const versionHint = runtime.version ? `for ${runtime.version}` : 'for your server type (game version not detected)';

    return (
        <div>
            <div className='flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between'>
                <SearchField projectType={projectType} query={query} onQueryChange={setQuery} />
                <p className='text-xs text-muted-foreground'>
                    Project data from{' '}
                    <a
                        href='https://modrinth.com'
                        target='_blank'
                        rel='noreferrer'
                        className='font-medium text-foreground no-underline transition-colors hover:text-primary'
                    >
                        Modrinth
                    </a>
                </p>
            </div>

            {!canInstall && (
                <Alert type='warning' className='mt-4'>
                    You need <strong>File Create</strong> and <strong>File Update</strong> permissions to install files.
                    You can still browse the catalog.
                </Alert>
            )}

            <div className='mt-4'>
                <CatalogResults
                    loading={loading}
                    error={error}
                    projects={projects}
                    projectType={projectType}
                    canInstall={canInstall}
                    installing={installing}
                    installed={installed}
                    onRetry={() => setReload((value) => value + 1)}
                    onInstall={(project) => void install(project)}
                />
            </div>

            <p className='mt-4 text-xs leading-relaxed text-muted-foreground'>
                Installing downloads the newest primary file {versionHint} to{' '}
                <code className='rounded bg-secondary px-1.5 py-0.5 font-mono text-foreground'>/{target}</code>. Restart
                the server afterwards. Keep a backup before adding new projects.
            </p>
        </div>
    );
}
