import { useState } from 'react';
import { Check, Copy, ExternalLink, Play } from 'lucide-react';
import { Alert, Badge, Button, http, httpErrorToHuman, toast } from '@/sdk';
import type { RuntimeAddon } from './catalog';
import type { DetectedRuntime } from './detect';

export default function RuntimeAddons({
    runtime,
    uuid,
    addons,
    canUseConsole,
}: {
    runtime: DetectedRuntime;
    uuid: string;
    addons: readonly RuntimeAddon[];
    canUseConsole: boolean;
}) {
    const [sent, setSent] = useState<ReadonlySet<string>>(new Set());
    const [sending, setSending] = useState<string | null>(null);

    const copy = async (addon: RuntimeAddon) => {
        try {
            await navigator.clipboard.writeText(addon.command);
            toast.success('Command copied');
        } catch {
            toast.error('Could not copy the command. Select it and copy it manually.');
        }
    };

    const send = async (addon: RuntimeAddon) => {
        setSending(addon.id);

        try {
            await http.post(`/api/client/servers/${encodeURIComponent(uuid)}/command`, { command: addon.command });
            setSent((current) => new Set(current).add(addon.id));
            toast.success('Install command sent', { description: 'Watch the console for progress.' });
        } catch (cause) {
            toast.error('Could not send the install command', { description: httpErrorToHuman(cause) });
        } finally {
            setSending(null);
        }
    };

    return (
        <div>
            <Alert type='info'>
                <strong>{runtime.label} add-ons</strong> install through the package manager shown in each command. Your
                server must be online and its console must accept shell commands. Review the command and keep a backup
                before running it.
            </Alert>

            {!canUseConsole && (
                <p className='mt-3 text-xs text-muted-foreground'>
                    You need console permission to run commands. You can still copy a command and run it from your
                    server&apos;s shell.
                </p>
            )}

            <ul className='mt-4 grid grid-cols-1 gap-3 xl:grid-cols-2'>
                {addons.map((addon) => {
                    const Glyph = addon.icon;
                    const wasSent = sent.has(addon.id);

                    return (
                        <li
                            key={addon.id}
                            className='flex min-w-0 flex-col rounded-xl border border-border bg-card p-4'
                        >
                            <div className='flex items-start gap-3'>
                                <span className='flex size-10 shrink-0 items-center justify-center rounded-lg bg-accent text-accent-foreground'>
                                    <Glyph aria-hidden className='size-4.5' />
                                </span>
                                <div className='min-w-0 flex-1'>
                                    <div className='flex flex-wrap items-center gap-x-2 gap-y-1'>
                                        <h4 className='font-header text-sm font-semibold tracking-tight text-foreground'>
                                            {addon.name}
                                        </h4>
                                        <Badge tone='neutral' variant='soft' size='sm'>
                                            {addon.category}
                                        </Badge>
                                    </div>
                                    <p className='mt-1 text-sm leading-relaxed text-muted-foreground'>
                                        {addon.summary}
                                    </p>
                                </div>
                            </div>

                            <code className='mt-3 block overflow-x-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-secondary/60 px-3 py-2 font-mono text-xs leading-relaxed text-foreground'>
                                {addon.command}
                            </code>

                            <div className='mt-3 flex flex-wrap items-center gap-2'>
                                <Button.Text type='button' size='xsmall' onClick={() => void copy(addon)}>
                                    <Copy aria-hidden className='size-3.5' />
                                    Copy command
                                </Button.Text>
                                <Button
                                    type='button'
                                    size='xsmall'
                                    disabled={!canUseConsole || wasSent}
                                    isLoading={sending === addon.id}
                                    onClick={() => void send(addon)}
                                >
                                    {wasSent ? (
                                        <Check aria-hidden className='size-3.5' />
                                    ) : (
                                        <Play aria-hidden className='size-3.5' />
                                    )}
                                    {wasSent ? 'Sent' : 'Send to console'}
                                </Button>
                                <a
                                    href={addon.docsUrl}
                                    target='_blank'
                                    rel='noreferrer'
                                    className='ml-auto inline-flex items-center gap-1 rounded-sm text-xs font-medium text-muted-foreground no-underline transition-colors hover:text-foreground'
                                >
                                    Docs
                                    <ExternalLink aria-hidden className='size-3' />
                                </a>
                            </div>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}
