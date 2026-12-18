import type { CompleteSkin, UiTone } from '@/sdk/theme';

const fading = { fetching: { true: 'opacity-55' } };

export const table = {
    root: '@container relative overflow-hidden rounded-xl border border-border bg-card shadow-xs',
    empty: { base: 'flex transition-opacity', variants: fading },
    scroller: 'overflow-x-auto scrollbar-thin scrollbar-thumb-(--scrollbar-thumb)',
    table: 'w-full border-collapse text-left text-sm',
    head: 'border-b border-border bg-secondary/50',
    headerRow: '',
    headerCell: 'h-11 whitespace-nowrap px-4 text-xs font-medium tracking-normal text-muted-foreground',
    body: { base: 'divide-y divide-border/70 transition-opacity', variants: fading },
    row: 'transition-colors hover:bg-secondary/40',
    cell: 'px-4 py-3 align-middle text-foreground',
} satisfies CompleteSkin<'Table'>;

export const pagination = {
    root: 'mt-5 flex justify-center',
    page: 'p-0 w-9 h-9 not-last-of-type:mr-1.5',
} satisfies CompleteSkin<'Pagination'>;

export const code = {
    root: {
        base: 'font-mono px-1.5 py-0.5 inline-block rounded-md text-xs',
        variants: { dark: { true: 'bg-muted text-foreground', false: 'bg-sunken text-foreground' } },
    },
} satisfies CompleteSkin<'Code'>;

export const copyOnClick = {
    root: 'fixed z-50 bottom-0 right-0 m-4',
    status: 'rounded-xl border border-border bg-popover/95 px-4 py-3 text-sm text-popover-foreground shadow-md backdrop-blur-sm',
    message: '',
    target: 'cursor-pointer',
} satisfies CompleteSkin<'CopyOnClick'>;

export const avatar = { root: '' } satisfies CompleteSkin<'Avatar'>;

/** An inline stat colours its icon and value. */
const inlineInk = {
    neutral: 'text-muted-foreground',
    success: 'text-success',
    warning: 'text-warning',
    danger: 'text-destructive',
    info: 'text-primary',
    accent: 'text-accent',
} satisfies Record<UiTone, string>;

export const stat = {
    root: {
        variants: {
            variant: {
                tile: 'relative flex min-w-0 items-center rounded-xl border border-border bg-card p-4 shadow-xs transition-colors duration-150 hover:border-input-border',
                // The icon and value share a centred line, and the limit takes the next.
                inline: 'flex flex-wrap justify-center',
            },
        },
    },
    indicator: () => 'hidden',
    icon: ({ variant }) =>
        variant === 'tile'
            ? 'hidden size-9 shrink-0 items-center justify-center rounded-lg bg-secondary text-primary sm:mr-3 sm:flex'
            : 'flex',
    glyph: ({ variant, tone }) => (variant === 'tile' ? 'm-auto size-4.5' : `size-[1em] shrink-0 ${inlineInk[tone]}`),
    body: {
        variants: {
            variant: {
                tile: 'flex min-w-0 flex-1 flex-wrap content-center items-baseline gap-x-1 overflow-hidden',
                // Its parts join the root's lines.
                inline: 'contents',
            },
        },
    },
    label: {
        variants: {
            variant: {
                tile: 'basis-full text-xs font-medium leading-tight text-muted-foreground',
                inline: 'sr-only',
            },
        },
    },
    value: ({ variant, tone, unavailable }) =>
        variant === 'tile'
            ? `h-7 min-w-0 truncate text-lg font-semibold leading-7 tracking-tight ${unavailable ? 'text-muted-foreground' : 'text-foreground'}`
            : `ml-2 text-sm ${unavailable ? 'text-muted-foreground' : inlineInk[tone]}`,
    limit: {
        variants: {
            variant: {
                tile: 'ml-1 shrink-0 select-none text-xs text-muted-foreground',
                inline: 'mt-1 basis-full text-center text-xs text-muted-foreground',
            },
        },
    },
} satisfies CompleteSkin<'Stat'>;

export const chartCard = {
    root: 'group relative rounded-xl border border-border bg-card pt-1 shadow-xs',
    header: 'flex items-center justify-between px-5 py-3',
    title: 'font-header text-sm font-medium text-foreground',
    legend: 'text-muted-foreground flex items-center gap-1 text-sm',
    body: 'z-10 mx-1',
} satisfies CompleteSkin<'ChartCard'>;
