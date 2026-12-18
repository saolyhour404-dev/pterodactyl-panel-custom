import type { CompleteSkin } from '@/sdk/theme';

export const alert = {
    root: {
        base: 'flex items-start rounded-xl border px-4 py-3 text-foreground text-sm shadow-xs',
        variants: {
            type: {
                success: 'border-success/20 bg-success/10',
                info: 'border-primary/20 bg-accent/60',
                warning: 'border-warning/25 bg-warning/10',
                danger: 'border-destructive/25 bg-destructive/10',
            },
        },
    },
    icon: {
        base: 'mr-3 mt-0.5 h-5 w-5 shrink-0',
        variants: {
            type: {
                success: 'text-success',
                info: 'text-primary',
                warning: 'text-warning',
                danger: 'text-destructive',
            },
        },
    },
    body: 'min-w-0 flex-1 text-sm leading-relaxed',
    title: 'mb-1 font-semibold text-foreground',
    content: 'text-muted-foreground [&_code]:text-foreground [&_a]:font-medium [&_a]:text-primary',
} satisfies CompleteSkin<'Alert'>;

export const badge = {
    root: {
        base: 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-full text-xs font-medium leading-none',
        variants: {
            size: { sm: 'px-2 py-1 text-xs', md: 'px-2.5 py-1 text-xs' },
            variant: { soft: 'border' },
        },
        compoundVariants: [
            { variant: 'solid', tone: 'neutral', class: 'bg-secondary text-secondary-foreground' },
            { variant: 'solid', tone: 'success', class: 'bg-success text-success-foreground' },
            { variant: 'solid', tone: 'warning', class: 'bg-warning text-warning-foreground' },
            { variant: 'solid', tone: 'danger', class: 'bg-destructive text-destructive-foreground' },
            { variant: 'solid', tone: 'info', class: 'bg-primary text-primary-foreground' },
            { variant: 'solid', tone: 'accent', class: 'bg-accent text-accent-foreground' },
            { variant: 'soft', tone: 'neutral', class: 'border-border bg-secondary text-secondary-foreground' },
            { variant: 'soft', tone: 'success', class: 'border-success/20 bg-success/10 text-success' },
            { variant: 'soft', tone: 'warning', class: 'border-warning/20 bg-warning/10 text-warning' },
            { variant: 'soft', tone: 'danger', class: 'border-destructive/20 bg-destructive/10 text-destructive' },
            { variant: 'soft', tone: 'info', class: 'border-primary/20 bg-primary/10 text-primary' },
            { variant: 'soft', tone: 'accent', class: 'border-accent bg-accent text-accent-foreground' },
        ],
    },
} satisfies CompleteSkin<'Badge'>;

export const empty = {
    root: {
        base: 'flex min-w-0 flex-1 flex-col items-center justify-center gap-6 rounded-xl border border-dashed border-border bg-secondary/30 p-6 text-center text-balance md:p-12',
        variants: { size: { compact: 'gap-4 md:p-8' } },
    },
    header: 'flex max-w-sm flex-col items-center gap-2 text-center',
    media: {
        base: 'mb-2 flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0',
        variants: {
            variant: {
                default: 'bg-transparent',
                icon: "flex size-12 shrink-0 items-center justify-center rounded-2xl bg-secondary text-primary [&_svg:not([class*='size-'])]:size-5",
            },
        },
    },
    title: 'font-header text-lg font-semibold tracking-tight text-foreground',
    description:
        'text-sm/relaxed text-muted-foreground [&>a]:text-primary [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-foreground',
    content: 'flex w-full max-w-sm min-w-0 flex-col items-center gap-4 text-sm text-balance',
} satisfies CompleteSkin<'Empty'>;

export const progressBar = {
    root: {
        variants: {
            variant: {
                meter: 'h-1.5 w-full overflow-hidden rounded-full bg-sunken',
                page: 'fixed h-0.5 w-full',
            },
        },
    },
    indicator: {
        variants: {
            variant: {
                meter: 'h-full rounded-full transition-[width,background-color] duration-200',
                page: 'h-full shadow-progress transition-[width] duration-300 ease-in-out',
            },
            tone: {
                neutral: 'bg-primary',
                success: 'bg-success',
                warning: 'bg-warning',
                danger: 'bg-destructive',
                info: 'bg-primary',
                accent: 'bg-chart-1',
            },
        },
    },
} satisfies CompleteSkin<'ProgressBar'>;

export const spinner = {
    root: {
        base: 'block rounded-full animate-[spin_1s_cubic-bezier(0.55,0.25,0.25,0.7)_infinite] border-border border-t-primary',
        variants: {
            blue: { true: 'border-ring border-t-primary' },
            size: {
                small: 'size-4 border-2',
                base: 'size-7 border-[3px]',
                large: 'size-12 border-4',
            },
        },
    },
    container: {
        base: 'flex justify-center items-center',
        variants: { size: { small: 'm-6', base: 'm-6', large: 'm-20' } },
    },
} satisfies CompleteSkin<'Spinner'>;

export const spinnerOverlay = {
    root: {
        base: 'top-0 left-0 z-40 flex h-full w-full flex-col items-center justify-center rounded-xl bg-background/(--spinner-overlay-opacity) backdrop-blur-xs',
        variants: { fixed: { true: 'fixed', false: 'absolute' } },
    },
    text: 'mt-4 text-sm text-muted-foreground',
} satisfies CompleteSkin<'SpinnerOverlay'>;
