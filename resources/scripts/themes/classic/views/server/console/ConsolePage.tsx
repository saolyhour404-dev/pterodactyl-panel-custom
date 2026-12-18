import { Alert, ServerContentBlock } from '@/sdk';
import { Slot, View, type ServerConsoleModel, type ViewProps } from '@/sdk/theme';
import ServerToolkit from '../toolkit/ServerToolkit';

const notices = {
    maintenance: 'The node of this server is currently under maintenance and all actions are unavailable.',
    installing: 'This server is currently running its installation process and most actions are unavailable.',
    transferring: 'This server is currently being transferred to another node and all actions are unavailable.',
} satisfies Record<NonNullable<ServerConsoleModel['notice']>, string>;

export default function ConsolePage({ model, active, className }: ViewProps<'page.server.console'>) {
    return (
        <ServerContentBlock title={active ? 'Console' : undefined} className={className}>
            {model.notice && (
                <Alert type='warning' className='mb-4'>
                    {notices[model.notice]}
                </Alert>
            )}
            <Slot name='server.console.before' data={model.server} />
            <div className='mb-5 flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between'>
                <div className='min-w-0'>
                    <h1 className='truncate font-header text-2xl font-semibold tracking-tight text-foreground'>
                        {model.name}
                    </h1>
                    <p className='mt-1 line-clamp-2 text-sm leading-relaxed text-muted-foreground'>
                        {model.description || 'Console and live resource usage for this server.'}
                    </p>
                </div>
                <div className='shrink-0'>
                    <View name='server.power' />
                </div>
            </div>

            <View name='server.stats' className='mb-4' />
            <View name='server.terminal' className='mb-4' />
            <View name='server.graphs' />
            <ServerToolkit server={model.server} />
            <Slot name='server.console.after' data={model.server} />
            {model.features.map((name) => (
                <View key={name} name={name} />
            ))}
        </ServerContentBlock>
    );
}
