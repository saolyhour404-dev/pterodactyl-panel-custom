import { cn } from '@/sdk';
import type { ServerCardState, ServerUnavailableReason, UiTone } from '@/sdk/theme';

const unavailableLabels = {
    suspended: 'Suspended',
    'connection-error': 'Connection Error',
    maintenance: 'Under Maintenance',
    transferring: 'Transferring',
    installing: 'Installing',
    'restoring-backup': 'Restoring Backup',
    unavailable: 'Unavailable',
} as const satisfies Record<ServerUnavailableReason, string>;

const unavailableTones = {
    suspended: 'danger',
    'connection-error': 'danger',
    maintenance: 'warning',
    transferring: 'neutral',
    installing: 'neutral',
    'restoring-backup': 'neutral',
    unavailable: 'neutral',
} as const satisfies Record<ServerUnavailableReason, UiTone>;

const powerLabels = {
    running: 'Running',
    offline: 'Offline',
    starting: 'Starting',
    stopping: 'Stopping',
} as const;

const powerTones = {
    running: 'success',
    offline: 'danger',
    starting: 'warning',
    stopping: 'warning',
} as const satisfies Record<keyof typeof powerLabels, UiTone>;

const statusDots = {
    neutral: 'bg-muted-foreground',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-destructive',
    info: 'bg-primary',
    accent: 'bg-chart-1',
} as const satisfies Record<UiTone, string>;

/** The status pill text sits on the banner, so its colour comes from the dark terminal palette. */
const statusText = {
    neutral: 'text-terminal-foreground/85',
    success: '',
    warning: '',
    danger: '',
    info: 'text-terminal-foreground',
    accent: 'text-terminal-foreground',
} as const satisfies Record<UiTone, string>;

const statusTextColours = {
    neutral: undefined,
    success: 'var(--terminal-ansi-green)',
    warning: 'var(--terminal-ansi-yellow)',
    danger: 'var(--terminal-ansi-red)',
    info: undefined,
    accent: undefined,
} as const satisfies Record<UiTone, string | undefined>;

/** The row's accent and status pill share one tone. */
export function serverTone(state: ServerCardState): UiTone {
    if (state.kind === 'loading') {
        return 'neutral';
    }

    if (state.kind === 'unavailable') {
        return unavailableTones[state.reason];
    }

    return powerTones[state.power];
}

function statusLabel(state: ServerCardState): string {
    if (state.kind === 'loading') {
        return 'Loading';
    }

    if (state.kind === 'unavailable') {
        return unavailableLabels[state.reason];
    }

    return powerLabels[state.power];
}

/** A compact, human-readable state for the dashboard card. */
export function ServerStatusBadge({ state }: { state: ServerCardState }) {
    const tone = serverTone(state);

    return (
        <span
            data-card-part='status'
            className={cn(
                'inline-flex shrink-0 items-center gap-1.5 rounded-full border border-terminal-foreground/20 bg-terminal/55 px-2.5 py-1 text-xs font-medium leading-none shadow-xs backdrop-blur-sm',
                statusText[tone]
            )}
            style={{ color: statusTextColours[tone] }}
        >
            <span aria-hidden data-part='status' className={cn('size-1.5 shrink-0 rounded-full', statusDots[tone])} />
            {statusLabel(state)}
        </span>
    );
}
