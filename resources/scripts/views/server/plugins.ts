import { useCallback, useMemo } from 'react';
import { useServerFiles } from '@/api/server/files/queries';
import type { Server } from '@/api/server/types';
import { createTestServer, type TestServerOptions } from '../fixtures';
import { implementViews } from '../registry';
import { useLoadedServer } from './loadedServer';

export interface ServerPluginsModel {
    readonly server: Server;
    /** Names in the server's root directory, used to detect its runtime and existing folders. */
    readonly fileNames: readonly string[];
    /** The root directory is being listed. */
    readonly scanning: boolean;
    /** The root directory could not be read, such as without file permission. */
    readonly readError: boolean;
    /** Lists the root directory again after files were installed. */
    readonly refreshFiles: () => void;
}

declare module '../registry' {
    interface ViewModels {
        'page.server.plugins': ServerPluginsModel;
    }
}

function useServerPluginsModel(): ServerPluginsModel {
    const server = useLoadedServer();
    const rootQuery = useServerFiles(server.attributes.uuid, '/');
    const { data, isFetching, isError, refetch } = rootQuery;
    const fileNames = useMemo(() => (data?.data ?? []).map(({ attributes }) => attributes.name), [data]);
    const refreshFiles = useCallback(() => {
        void refetch();
    }, [refetch]);

    return useMemo(
        () => ({
            server,
            fileNames,
            scanning: isFetching,
            readError: isError,
            refreshFiles,
        }),
        [server, fileNames, isFetching, isError, refreshFiles]
    );
}

const noop = () => {};

const fixture = (options: TestServerOptions = {}, additions: Partial<ServerPluginsModel> = {}): ServerPluginsModel => ({
    server: createTestServer(options),
    fileNames: [],
    scanning: false,
    readError: false,
    refreshFiles: noop,
    ...additions,
});

implementViews({
    'page.server.plugins': {
        use: useServerPluginsModel,
        fixtures: {
            default: () => fixture({ name: 'Survival', eggTags: ['minecraft', 'paper'] }),
            node: () => fixture({ name: 'Node app', eggTags: ['nodejs'] }),
            empty: () => fixture({ name: 'Game server' }),
            readOnly: () =>
                fixture({ name: 'Survival', eggTags: ['minecraft', 'paper'], owner: false, permissions: [] }),
        },
    },
});
