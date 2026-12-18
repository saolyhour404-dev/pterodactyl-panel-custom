import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ChevronsRight, RefreshCw, SquareTerminal } from 'lucide-react';
import { httpErrorToHuman } from '@/api/http';
import type { AdminServer } from '@/api/admin/servers/queries';
import { serverLogsQueryOptions } from '@/api/server/logs/queries';
import { sendServerCommandInput, useSendServerCommand } from '@/api/server/power/queries';
import { useServerDetail } from '@/components/admin/servers/useServerDetail';
import Alert from '@/components/elements/alert/Alert';
import Button from '@/components/elements/Button';
import Spinner from '@/components/elements/Spinner';
import TitledGreyBox from '@/components/elements/TitledGreyBox';

const HISTORY_LENGTH = 32;
const REFRESH_INTERVAL = 3000;

function consoleBlockReason(server: AdminServer): string | null {
    const { attributes } = server;

    if (attributes.suspended || attributes.status === 'suspended') {
        return 'This server is suspended. Unsuspend it before sending console commands.';
    }

    if (attributes.status !== null) {
        return `This server is currently marked as ${attributes.status.replaceAll('_', ' ')}. Console commands are unavailable until that finishes.`;
    }

    return null;
}

function ConsoleOutput({
    lines,
    isPending,
    isError,
    error,
    blockedReason,
    onRetry,
}: {
    lines: readonly string[];
    isPending: boolean;
    isError: boolean;
    error: unknown;
    blockedReason: string | null;
    onRetry: () => void;
}): ReactNode {
    if (blockedReason) {
        return (
            <div className='flex h-full items-center justify-center px-6 text-center text-terminal-foreground/70'>
                Commands and console output are unavailable while this server is not active.
            </div>
        );
    }

    if (isPending) {
        return (
            <div className='flex h-full items-center justify-center gap-2 text-terminal-foreground/70'>
                <Spinner size='small' />
                Loading console output…
            </div>
        );
    }

    if (isError) {
        return (
            <div className='flex h-full flex-col items-center justify-center gap-3 px-6 text-center'>
                <p className='font-medium text-terminal-foreground'>Console output could not be loaded.</p>
                <p className='text-terminal-foreground/70'>{httpErrorToHuman(error)}</p>
                <Button type='button' size='small' isSecondary onClick={onRetry}>
                    Try again
                </Button>
            </div>
        );
    }

    if (lines.length === 0) {
        return (
            <div className='flex h-full items-center justify-center px-6 text-center text-terminal-foreground/70'>
                No console output yet. Start the server or send a command to see it here.
            </div>
        );
    }

    return lines.map((line, index) => (
        <p key={`${lines.length - index}-${line.slice(0, 32)}`} className='whitespace-pre-wrap break-words'>
            {line || '\u00a0'}
        </p>
    ));
}

function ServerConsole({ server }: { server: AdminServer }) {
    const uuid = server.attributes.uuid;
    const blockedReason = consoleBlockReason(server);
    const sendCommand = useSendServerCommand();
    const [command, setCommand] = useState('');
    const [history, setHistory] = useState<string[]>([]);
    const historyIndex = useRef(-1);
    const scrollerRef = useRef<HTMLDivElement | null>(null);
    const stickToBottom = useRef(true);

    const logs = useQuery({
        ...serverLogsQueryOptions(uuid),
        enabled: uuid.length > 0 && blockedReason === null,
        refetchInterval: (query) => (query.state.status === 'error' ? false : REFRESH_INTERVAL),
        retry: false,
    });

    const lines = logs.data?.attributes.lines ?? [];
    const sendError = sendCommand.error ? httpErrorToHuman(sendCommand.error) : null;
    const commandUnavailable = blockedReason !== null || sendCommand.isPending;

    useEffect(() => {
        if (!stickToBottom.current || logs.dataUpdatedAt === 0) {
            return;
        }

        const scroller = scrollerRef.current;

        if (scroller) {
            scroller.scrollTop = scroller.scrollHeight;
        }
    }, [logs.dataUpdatedAt]);

    const recallHistory = (direction: 1 | -1) => {
        if (history.length === 0) {
            return;
        }

        const next = Math.min(Math.max(historyIndex.current + direction, -1), history.length - 1);

        historyIndex.current = next;
        setCommand(next === -1 ? '' : (history[next] ?? ''));
    };

    const handleCommandKey = (event: KeyboardEvent<HTMLInputElement>) => {
        if (event.key === 'ArrowUp') {
            event.preventDefault();
            recallHistory(1);
        }

        if (event.key === 'ArrowDown') {
            event.preventDefault();
            recallHistory(-1);
        }
    };

    const submitCommand = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();

        const value = command.trim();

        if (value.length === 0 || commandUnavailable) {
            return;
        }

        try {
            await sendCommand.mutateAsync(sendServerCommandInput(uuid, value));
            setHistory((previous) => [value, ...previous.filter((entry) => entry !== value)].slice(0, HISTORY_LENGTH));
            historyIndex.current = -1;
            setCommand('');
            void logs.refetch();
        } catch {
            // The mutation hook reports the error and leaves the command in the input.
        }
    };

    return (
        <TitledGreyBox
            title='Server Console'
            icon={SquareTerminal}
            actions={
                !blockedReason && (
                    <Button
                        type='button'
                        size='small'
                        isSecondary
                        isLoading={logs.isFetching && !logs.isPending}
                        onClick={() => void logs.refetch()}
                        aria-label='Refresh console output'
                    >
                        <RefreshCw aria-hidden className='mr-2 size-3.5' />
                        Refresh
                    </Button>
                )
            }
        >
            <p className='mb-4 text-sm text-muted-foreground'>
                View the server’s latest console output and send commands straight to the running server.
            </p>
            {blockedReason && (
                <Alert type='warning' className='mb-4'>
                    {blockedReason}
                </Alert>
            )}
            {sendError && (
                <Alert type='danger' className='mb-4' title='The command was not sent'>
                    {sendError}
                </Alert>
            )}
            <div className='flex h-[30rem] flex-col overflow-hidden rounded-xl border border-border bg-terminal shadow-xs'>
                <div className='flex shrink-0 items-center justify-between gap-3 border-b border-terminal-foreground/10 px-4 py-2.5 text-xs text-terminal-foreground/65'>
                    <span className='inline-flex items-center gap-2 font-medium text-terminal-foreground/80'>
                        <span aria-hidden className='size-1.5 shrink-0 rounded-full bg-success' />
                        Console output
                    </span>
                    <span>Refreshes every {REFRESH_INTERVAL / 1000} seconds</span>
                </div>
                <div
                    ref={scrollerRef}
                    role='log'
                    aria-live='polite'
                    aria-label='Server console output'
                    onScroll={() => {
                        const scroller = scrollerRef.current;

                        if (scroller) {
                            stickToBottom.current =
                                scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight < 24;
                        }
                    }}
                    className='min-h-0 flex-1 overflow-y-auto px-4 py-3 font-mono text-sm leading-6 text-terminal-foreground/85'
                >
                    <ConsoleOutput
                        lines={lines}
                        isPending={logs.isPending}
                        isError={logs.isError}
                        error={logs.error}
                        blockedReason={blockedReason}
                        onRetry={() => void logs.refetch()}
                    />
                </div>
                <form
                    className='flex shrink-0 flex-wrap items-center gap-2 border-t border-terminal-foreground/10 bg-terminal px-4 py-3'
                    onSubmit={submitCommand}
                >
                    <ChevronsRight aria-hidden className='size-4 shrink-0 text-chart-1' />
                    <label htmlFor='admin-console-command' className='sr-only'>
                        Send a console command
                    </label>
                    <input
                        id='admin-console-command'
                        name='command'
                        type='text'
                        autoComplete='off'
                        autoCorrect='off'
                        autoCapitalize='none'
                        spellCheck={false}
                        placeholder={
                            blockedReason
                                ? 'Commands are unavailable for this server.'
                                : 'Type a command and press Enter…'
                        }
                        className='min-w-0 flex-1 border-0 bg-transparent p-0 font-mono text-sm text-terminal-foreground outline-hidden placeholder:text-terminal-foreground/40 focus:ring-0 focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-50'
                        value={command}
                        disabled={commandUnavailable}
                        onChange={(event) => {
                            setCommand(event.currentTarget.value);
                            historyIndex.current = -1;
                        }}
                        onKeyDown={handleCommandKey}
                    />
                    <Button
                        type='submit'
                        size='small'
                        isLoading={sendCommand.isPending}
                        disabled={commandUnavailable || command.trim().length === 0}
                    >
                        Send
                    </Button>
                </form>
            </div>
        </TitledGreyBox>
    );
}

export default function ServerConsoleTab() {
    const { server } = useServerDetail();

    return <ServerConsole server={server} />;
}
