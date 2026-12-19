import { bytesToString, cn, Spinner } from '@/sdk';
import type { ServerCardState, ServerStatMetric, ViewProps } from '@/sdk/theme';

const limitText = (label: string, limit: number): string => {
    if (limit === 0) {
        return 'Unlimited';
    }

    return label === 'CPU' ? `${limit}%` : bytesToString(limit);
};

function MetricsContent({ state }: { state: ServerCardState }) {
    if (state.kind === 'loading') {
        return (
            <p className='flex items-center gap-2 text-sm leading-6 text-terminal-foreground/75'>
                <Spinner size='small' />
                <span>Loading usage…</span>
            </p>
        );
    }

    if (state.kind === 'unavailable') {
        return <p className='text-sm leading-6 text-terminal-foreground/75'>Usage unavailable</p>;
    }

    const metrics: readonly { label: string; metric: ServerStatMetric; value: string }[] = [
        { label: 'CPU', metric: state.cpu, value: `${state.cpu.value.toFixed(2)}%` },
        { label: 'RAM', metric: state.memory, value: bytesToString(state.memory.value) },
        { label: 'Disk', metric: state.disk, value: bytesToString(state.disk.value) },
    ];

    return (
        <dl className='flex flex-col gap-0.5 text-sm leading-6 text-terminal-foreground/90'>
            {metrics.map(({ label, metric, value }) => (
                <div
                    key={label}
                    data-card-metric={label.toLowerCase()}
                    className='flex flex-wrap items-baseline gap-x-1.5'
                >
                    <dt className='font-semibold text-terminal-foreground'>{label}:</dt>
                    <dd className='tabular-nums'>
                        {value} / {limitText(label, metric.limit)}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

export default function ServerCardMetrics({ model, className }: ViewProps<'dashboard.serverCard.metrics'>) {
    return (
        <div data-card-part='metrics' className={cn('min-w-0 text-terminal-foreground', className)}>
            <MetricsContent state={model.state} />
        </div>
    );
}
