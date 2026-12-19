import { PageHeading, ServerContentBlock } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import PluginsPanel from './PluginsPanel';

export default function PluginsPage({ model, className }: ViewProps<'page.server.plugins'>) {
    return (
        <ServerContentBlock title='Plugins' className={className}>
            <PageHeading
                title='Plugins'
                description='Install and manage plugins, mods, modpacks and add-ons for this server.'
            />
            <PluginsPanel model={model} />
        </ServerContentBlock>
    );
}
