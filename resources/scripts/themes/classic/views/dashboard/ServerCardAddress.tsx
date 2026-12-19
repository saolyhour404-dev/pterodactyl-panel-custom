import { cn } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';

export default function ServerCardAddress({ model, className }: ViewProps<'dashboard.serverCard.address'>) {
    return (
        <div
            data-card-part='address'
            className={cn('min-w-0 text-sm leading-6 text-terminal-foreground/90', className)}
        >
            <p className='wrap-break-word'>
                <span className='font-semibold text-terminal-foreground'>IP: </span>
                <span className='tabular-nums'>{model.address ?? 'Not assigned'}</span>
            </p>
        </div>
    );
}
