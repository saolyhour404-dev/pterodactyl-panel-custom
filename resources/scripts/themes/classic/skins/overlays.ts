import type { CompleteSkin } from '@/sdk/theme';

export const dialog = {
    backdrop: [
        'fixed inset-0 z-40 bg-foreground/30 backdrop-blur-xs transition-opacity duration-150 ease-out',
        'data-starting-style:opacity-0 data-ending-style:opacity-0 data-ending-style:ease-in',
    ].join(' '),
    viewport: 'fixed inset-0 z-50 overflow-y-auto',
    container: 'flex min-h-full items-center justify-center p-4 text-center',
    root: [
        'relative mx-auto flex w-full max-w-lg flex-col overflow-hidden rounded-2xl bg-card text-left text-card-foreground shadow-xl ring-1 ring-border',
        'max-h-[calc(100dvh-2rem)] transition duration-150 ease-out',
        'data-starting-style:opacity-0 data-starting-style:scale-95',
        'data-ending-style:opacity-0 data-ending-style:scale-95 data-ending-style:ease-in',
    ].join(' '),
    body: 'flex min-h-0 flex-1 overflow-y-auto p-6 pb-0',
    content: 'flex-1 min-w-0',
    header: 'flex items-center',
    heading: '',
    title: {
        base: 'pr-4 font-header text-lg font-semibold tracking-tight text-foreground',
        variants: { described: { true: 'mb-2', false: 'mb-5' } },
    },
    description: 'mb-5 text-sm leading-relaxed text-muted-foreground',
    spacer: 'invisible h-6',
    footer: 'flex items-center justify-end gap-2 bg-card px-6 py-4',
    close: 'absolute right-3 top-3',
    closeButton: 'inline-flex size-8 items-center justify-center rounded-lg',
    closeIcon:
        'size-4 text-muted-foreground transition-transform duration-100 group-hover:rotate-90 group-hover:text-foreground',
    icon: {
        base: 'mr-4 flex size-10 shrink-0 items-center justify-center rounded-xl',
        variants: {
            type: {
                danger: 'bg-destructive/10 text-destructive',
                warning: 'bg-warning/10 text-warning',
                success: 'bg-success/10 text-success',
                info: 'bg-accent text-primary',
            },
        },
    },
    iconGlyph: 'size-5',
} satisfies CompleteSkin<'Dialog'>;

export const tooltip = {
    root: 'pointer-events-none z-9999 max-w-[24rem] rounded-lg bg-foreground px-2.5 py-1.5 text-xs font-medium text-background shadow-md',
    arrow: {
        base: 'absolute size-2.5 rotate-45 bg-foreground',
        variants: {
            side: {
                top: 'bottom-[-4px] left-0',
                bottom: 'top-[-4px] left-0',
                right: 'top-0 left-[-4px]',
                left: 'top-0 right-[-4px]',
            },
        },
    },
} satisfies CompleteSkin<'Tooltip'>;

export const dropdownMenu = {
    trigger: '',
    positioner: 'z-9999 outline-hidden',
    root: [
        'min-w-56 rounded-xl border border-border bg-popover p-1.5 text-sm text-popover-foreground shadow-lg outline-hidden',
        'origin-(--transform-origin) transition duration-100',
        'data-starting-style:opacity-0 data-starting-style:scale-95',
        'data-ending-style:opacity-0 data-ending-style:scale-95',
    ].join(' '),
} satisfies CompleteSkin<'DropdownMenu'>;

export const dropdownMenuItem = {
    root: {
        base: [
            'group flex w-full cursor-pointer select-none items-center gap-2.5 rounded-lg px-2.5 py-2 text-foreground outline-hidden',
            'text-sm transition-colors data-highlighted:bg-secondary data-highlighted:text-foreground',
        ].join(' '),
        variants: {
            described: { true: 'items-start', false: 'items-center' },
            danger: { true: 'text-destructive data-highlighted:bg-destructive/10 data-highlighted:text-destructive' },
            checked: { true: 'bg-secondary' },
        },
    },
    icon: {
        base: [
            'flex size-7 shrink-0 items-center justify-center rounded-md border border-border/70 bg-card text-muted-foreground transition-colors',
            'group-data-highlighted:border-border group-data-highlighted:text-foreground',
        ].join(' '),
        variants: {
            described: { true: 'mt-0.5' },
            danger: {
                true: 'border-destructive/20 bg-destructive/10 text-destructive group-data-highlighted:border-destructive/30 group-data-highlighted:bg-destructive/15 group-data-highlighted:text-destructive',
            },
        },
    },
    glyph: 'size-4',
    text: 'flex min-w-0 flex-1 flex-col',
    label: 'truncate text-sm font-medium leading-5',
    description: {
        base: 'mt-0.5 text-xs leading-4 text-muted-foreground group-data-highlighted:text-muted-foreground',
        variants: { danger: { true: 'group-data-highlighted:text-destructive/80' } },
    },
} satisfies CompleteSkin<'DropdownMenuItem'>;
