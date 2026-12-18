/** @vitest-environment jsdom */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type * as PowerQueries from '@/api/server/power/queries';
import ServerConsoleTab from './ServerConsoleTab';

const uuid = 'a1b2c3d4-0000-4000-8000-000000000001';

const state = vi.hoisted(() => ({
    server: {
        attributes: {
            id: 9,
            uuid: 'a1b2c3d4-0000-4000-8000-000000000001',
            name: 'Survival',
            status: null as string | null,
            suspended: false,
        },
    },
    lines: ['[12:00:00] Starting minecraft server', '[12:00:04] Done (3.512s)!'],
}));
const sendCommand = vi.hoisted(() => vi.fn(async (..._args: unknown[]) => _args.length));

vi.mock('@/components/admin/servers/useServerDetail', () => ({
    useServerDetail: () => ({ server: state.server, reload: vi.fn() }),
}));
vi.mock('@/api/server/logs/queries', () => ({
    serverLogsQueryOptions: (serverUuid: string) => ({
        queryKey: ['admin-console-test-logs', serverUuid],
        queryFn: async () => ({ object: 'server_logs', attributes: { lines: [...state.lines] } }),
    }),
}));
vi.mock('@/api/server/power/queries', async (importOriginal) => ({
    ...(await importOriginal<typeof PowerQueries>()),
    useSendServerCommand: () => ({ mutateAsync: sendCommand, isPending: false, error: null }),
}));

const renderConsole = () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });

    queryClient.setQueryData(['admin-console-test-logs', uuid], {
        object: 'server_logs',
        attributes: { lines: [...state.lines] },
    });

    render(
        <QueryClientProvider client={queryClient}>
            <ServerConsoleTab />
        </QueryClientProvider>
    );
};

afterEach(() => {
    cleanup();
    vi.clearAllMocks();
    state.server.attributes.status = null;
    state.server.attributes.suspended = false;
});

describe('ServerConsoleTab', () => {
    it('shows the latest output and sends the command from the terminal input', async () => {
        const events = userEvent.setup();

        renderConsole();

        expect(await screen.findByText('[12:00:00] Starting minecraft server')).toBeInTheDocument();

        const input = screen.getByLabelText('Send a console command');

        await events.type(input, 'say hello{Enter}');

        await waitFor(() => expect(sendCommand).toHaveBeenCalledTimes(1));
        expect(sendCommand).toHaveBeenCalledWith({
            path: { server_uuid: uuid },
            body: { command: 'say hello' },
        });
        expect(input).toHaveValue('');
    });

    it('recalls previously sent commands with the arrow keys', async () => {
        const events = userEvent.setup();

        renderConsole();

        const input = screen.getByLabelText('Send a console command');

        await events.type(input, 'list{Enter}');
        await waitFor(() => expect(sendCommand).toHaveBeenCalledTimes(1));
        await events.type(input, 'say hi{Enter}');
        await waitFor(() => expect(sendCommand).toHaveBeenCalledTimes(2));

        await events.keyboard('{ArrowUp}');
        expect(input).toHaveValue('say hi');

        await events.keyboard('{ArrowUp}');
        expect(input).toHaveValue('list');

        await events.keyboard('{ArrowDown}');
        expect(input).toHaveValue('say hi');
    });

    it('disables commands and explains why when the server is suspended', async () => {
        state.server.attributes.status = 'suspended';
        state.server.attributes.suspended = true;

        renderConsole();

        expect(await screen.findByText(/Unsuspend it before sending console commands/)).toBeInTheDocument();
        expect(screen.getByLabelText('Send a console command')).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Send' })).toBeDisabled();
        expect(screen.queryByRole('button', { name: 'Refresh console output' })).not.toBeInTheDocument();
    });
});
