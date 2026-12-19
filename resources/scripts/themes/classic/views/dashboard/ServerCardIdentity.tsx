import { cn } from '@/sdk';
import { Slot, type ViewProps } from '@/sdk/theme';
import { detectRuntime } from '../server/plugins/detect';
import { RuntimeIcon } from '../server/plugins/RuntimeIcon';
import { ServerStatusBadge } from './status';

export default function ServerCardIdentity({ model, server, className }: ViewProps<'dashboard.serverCard.identity'>) {
    const runtime = detectRuntime(server);

    return (
        <div data-card-part='identity' className={cn('flex min-w-0 flex-col text-terminal-foreground', className)}>
            <div className='flex min-h-8 min-w-0 items-center justify-between gap-3 pr-10'>
                <span
                    data-card-part='runtime'
                    className='inline-flex min-w-0 items-center gap-1.5 rounded-full border border-terminal-foreground/15 bg-terminal/55 px-2.5 py-1 text-xs font-medium leading-none text-terminal-foreground shadow-xs backdrop-blur-sm'
                >
                    <RuntimeIcon runtime={runtime} className='size-3.5 shrink-0' />
                    <span className='truncate'>{runtime.label}</span>
                </span>
                <ServerStatusBadge state={model.state} />
            </div>

            <p
                data-card-part='title'
                className='mt-2.5 text-xl font-semibold leading-tight tracking-tight text-terminal-foreground wrap-break-word sm:text-2xl'
            >
                {model.name}
            </p>
            {!!model.description && (
                <p
                    data-card-part='description'
                    className='mt-1 line-clamp-1 text-xs leading-5 text-terminal-foreground/70 wrap-break-word'
                >
                    {model.description}
                </p>
            )}
            <Slot name='dashboard.serverRow.name.after' data={server} />
        </div>
    );
}
