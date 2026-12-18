import type { CompleteSkin, UiTone } from '@/sdk/theme';

export const card = {
    root: {
        base: 'bg-card rounded-xl border border-border shadow-xs text-card-foreground',
        variants: {
            titled: { true: '', false: 'relative p-5' },
            loading: { true: 'relative' },
        },
    },
    header: {
        base: 'flex items-center justify-between gap-3 px-5 pt-5',
        variants: { actions: { true: 'flex items-center justify-between gap-3' } },
    },
    title: 'font-header text-sm font-semibold tracking-tight text-foreground',
    icon: 'mr-2 text-muted-foreground',
    actions: 'flex shrink-0 items-center gap-2',
    body: 'p-5',
} satisfies CompleteSkin<'Card'>;

const statusFills = {
    neutral: 'bg-muted-foreground',
    success: 'bg-success',
    warning: 'bg-warning',
    danger: 'bg-destructive',
    info: 'bg-primary',
    accent: 'bg-chart-1',
} satisfies Record<UiTone, string>;

export const listRow = {
    root: {
        base: 'group relative flex w-full items-center bg-card p-5 text-left text-foreground no-underline border border-border rounded-xl shadow-xs overflow-hidden',
        variants: {
            interactive: {
                true: 'transition-[background-color,border-color,color,box-shadow] duration-200 hover:border-primary/25 hover:shadow-md active:bg-secondary/50',
            },
        },
    },
    icon: 'flex size-11 shrink-0 items-center justify-center rounded-xl bg-accent text-accent-foreground',
    title: 'text-base font-semibold tracking-tight text-foreground wrap-break-word',
    description: 'mt-0.5 text-sm text-muted-foreground wrap-break-word line-clamp-2',
    status: ({ status }) =>
        `absolute left-0 top-5 bottom-5 z-20 w-0.5 rounded-r-full opacity-80 ${statusFills[status ?? 'neutral']} transition-opacity duration-150 group-hover:opacity-100`,
} satisfies CompleteSkin<'ListRow'>;

export const pageFooter = {
    root: 'page-width mb-4',
    text: 'text-center text-muted-foreground text-xs',
    link: 'no-underline text-muted-foreground hover:text-foreground transition-colors',
} satisfies CompleteSkin<'PageFooter'>;

export const pageHeading = {
    root: 'mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between',
    text: 'min-w-0',
    title: 'font-header text-2xl font-semibold tracking-tight text-foreground',
    description: 'mt-1 text-sm leading-relaxed text-muted-foreground',
    actions: 'shrink-0',
} satisfies CompleteSkin<'PageHeading'>;
