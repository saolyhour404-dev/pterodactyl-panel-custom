import { useEffect, useState, type FormEvent } from 'react';
import { Archive, ExternalLink, Link as LinkIcon, PackageOpen } from 'lucide-react';
import { Alert, Button, Dialog, http, httpErrorToHuman, toast } from '@/sdk';

const fieldClass =
    'h-10 w-full rounded-lg border border-input-border bg-input px-3 text-sm text-foreground shadow-xs outline-hidden transition-[border-color,box-shadow] placeholder:text-muted-foreground focus:border-primary focus:ring-3 focus:ring-ring/20';

const archivePattern = /\.(?:zip|tar\.gz|tgz|tar\.xz|txz|tar\.bz2|tbz2|tar)$/i;

function archiveNameFrom(url: string): string {
    try {
        const match = new URL(url).pathname.match(/\/([^/]+)\/?$/);
        const base = decodeURIComponent(match?.[1] ?? '');

        return archivePattern.test(base) ? base : 'server-pack.zip';
    } catch {
        return 'server-pack.zip';
    }
}

function validPackUrl(value: string): boolean {
    try {
        return new URL(value).protocol === 'https:';
    } catch {
        return false;
    }
}

export default function ModpackInstaller({
    uuid,
    canInstall,
    onInstalled,
}: {
    uuid: string;
    canInstall: boolean;
    onInstalled?: () => void;
}) {
    const [url, setUrl] = useState('');
    const [filename, setFilename] = useState('server-pack.zip');
    const [error, setError] = useState<string | null>(null);
    const [installing, setInstalling] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);

    useEffect(() => {
        setFilename(archiveNameFrom(url));
    }, [url]);

    const install = async () => {
        setInstalling(true);

        try {
            await http.post(
                `/api/client/servers/${encodeURIComponent(uuid)}/files/pull`,
                { url: url.trim(), directory: '/', filename, foreground: true },
                { timeout: 300_000 }
            );

            try {
                await http.post(
                    `/api/client/servers/${encodeURIComponent(uuid)}/files/decompress`,
                    { root: '/', file: filename },
                    { timeout: 300_000 }
                );
            } catch (cause) {
                toast.error('The pack was downloaded but could not be extracted', {
                    description: `${httpErrorToHuman(cause)} The archive is in /${filename}.`,
                });

                return;
            }

            toast.success('Server pack extracted', {
                description: 'Check its config files, then restart the server to load the pack.',
            });
            setConfirmOpen(false);
            setUrl('');
            onInstalled?.();
        } catch (cause) {
            toast.error('Could not download the server pack', { description: httpErrorToHuman(cause) });
        } finally {
            setInstalling(false);
        }
    };

    const submit = (event: FormEvent) => {
        event.preventDefault();

        if (!validPackUrl(url.trim())) {
            setError('Enter a direct https:// link to a server pack archive.');

            return;
        }

        if (!filename.trim()) {
            setError('Enter the archive file name, such as server-pack.zip.');

            return;
        }

        setError(null);
        setConfirmOpen(true);
    };

    return (
        <div>
            <Alert type='warning'>
                <strong>Start with a fresh server or a backup.</strong> Extracting a pack replaces matching files in
                your server folder. Use a server-ready archive, not a client-only pack.
            </Alert>

            <form onSubmit={submit} className='mt-4 rounded-xl border border-border bg-card p-4'>
                <div className='flex items-start gap-3'>
                    <span className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground'>
                        <Archive aria-hidden className='size-4.5' />
                    </span>
                    <div className='min-w-0'>
                        <h4 className='font-header text-sm font-semibold tracking-tight text-foreground'>
                            Install a server pack
                        </h4>
                        <p className='mt-1 text-sm leading-relaxed text-muted-foreground'>
                            Paste a direct download link to a{' '}
                            <code className='font-mono text-xs text-foreground'>.zip</code> server pack. The panel
                            downloads it to your server and extracts it into the root folder.
                        </p>
                    </div>
                </div>

                <div className='mt-4 grid grid-cols-1 gap-3 md:grid-cols-[minmax(0,1fr)_14rem]'>
                    <div className='min-w-0'>
                        <label htmlFor='server-pack-url' className='mb-1.5 block text-sm font-medium text-foreground'>
                            Direct download URL
                        </label>
                        <div className='relative'>
                            <LinkIcon
                                aria-hidden
                                className='pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground'
                            />
                            <input
                                id='server-pack-url'
                                type='url'
                                value={url}
                                onChange={(event) => setUrl(event.currentTarget.value)}
                                placeholder='https://example.com/packs/my-pack-server.zip'
                                autoComplete='off'
                                aria-invalid={error ? true : undefined}
                                className={`${fieldClass} pl-9`}
                            />
                        </div>
                    </div>
                    <div className='min-w-0'>
                        <label
                            htmlFor='server-pack-filename'
                            className='mb-1.5 block text-sm font-medium text-foreground'
                        >
                            Archive file name
                        </label>
                        <input
                            id='server-pack-filename'
                            type='text'
                            value={filename}
                            onChange={(event) => setFilename(event.currentTarget.value)}
                            autoComplete='off'
                            className={fieldClass}
                        />
                    </div>
                </div>

                {error && <p className='mt-2 text-xs font-medium text-destructive'>{error}</p>}

                <div className='mt-4 flex flex-wrap items-center gap-3'>
                    <Button type='submit' size='small' disabled={!canInstall || installing} isLoading={installing}>
                        <PackageOpen aria-hidden className='size-4' />
                        Install server pack
                    </Button>
                    {!canInstall && (
                        <p className='text-xs text-muted-foreground'>
                            You need File Create and File Update permissions to install a pack.
                        </p>
                    )}
                </div>
            </form>

            <div className='mt-4 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground'>
                <p>Looking for a pack? Download a server pack, then paste its direct link above.</p>
                <a
                    href='https://modrinth.com/modpacks'
                    target='_blank'
                    rel='noreferrer'
                    className='inline-flex items-center gap-1 font-medium text-foreground no-underline transition-colors hover:text-primary'
                >
                    Browse Modrinth modpacks
                    <ExternalLink aria-hidden className='size-3.5' />
                </a>
            </div>

            <Dialog
                open={confirmOpen}
                onClose={() => setConfirmOpen(false)}
                title='Install this server pack?'
                description={`${filename} will be downloaded and extracted into your server root.`}
            >
                <p className='text-sm leading-relaxed text-muted-foreground'>
                    Existing files with the same names may be replaced. Make sure the server is stopped and you have a
                    backup before continuing.
                </p>
                <Dialog.Footer>
                    <Button.Text type='button' size='small' onClick={() => setConfirmOpen(false)}>
                        Cancel
                    </Button.Text>
                    <Button
                        type='button'
                        size='small'
                        disabled={!canInstall || installing}
                        isLoading={installing}
                        onClick={() => void install()}
                    >
                        Install server pack
                    </Button>
                </Dialog.Footer>
            </Dialog>
        </div>
    );
}
