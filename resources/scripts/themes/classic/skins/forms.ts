import type { CompleteSkin } from '@/sdk/theme';

const control = {
    base: [
        'resize-none appearance-none outline-hidden w-full min-w-0',
        'p-3 border rounded-lg text-sm text-foreground shadow-xs transition-[background-color,border-color,color,box-shadow] duration-150',
        'bg-input border-input-border hover:border-input-border placeholder:text-muted-foreground',
        'focus:border-primary focus:outline-hidden focus:ring-3 focus:ring-ring/20',
        'disabled:cursor-not-allowed disabled:opacity-60 disabled:bg-muted read-only:cursor-text read-only:bg-secondary/60',
        'required:shadow-xs invalid:shadow-xs',
    ].join(' '),
    variants: {
        light: {
            true: 'bg-input border-input-border text-foreground focus:border-primary disabled:bg-muted disabled:border-border',
        },
        error: {
            true: 'text-destructive border-destructive hover:border-destructive focus:border-destructive focus:ring-destructive/20',
        },
    },
} satisfies CompleteSkin<'Input'>['root'];

export const input = { root: control } satisfies CompleteSkin<'Input'>;
export const textArea = { root: control } satisfies CompleteSkin<'TextArea'>;
export const numberInput = { root: '', input: control } satisfies CompleteSkin<'NumberInput'>;

export const fileInput = {
    root: [
        'block w-full min-w-0 rounded-lg text-sm text-foreground',
        'file:mr-3 file:rounded-lg file:border file:border-border file:bg-card file:px-3 file:py-2 file:text-sm file:font-medium file:text-foreground file:shadow-xs',
        'enabled:cursor-pointer enabled:file:cursor-pointer enabled:hover:file:bg-secondary',
        'focus-visible:outline-hidden focus-visible:ring-3 focus-visible:ring-ring/20',
        'disabled:cursor-not-allowed disabled:opacity-60',
    ].join(' '),
} satisfies CompleteSkin<'FileInput'>;

export const select = {
    root: {
        base: [
            'relative flex items-center w-full rounded-lg border text-sm shadow-xs transition-[border-color,box-shadow,background-color] duration-150',
            'bg-input border-input-border text-foreground hover:border-input-border data-popup-open:border-primary',
            'focus-within:border-primary focus-within:ring-3 focus-within:ring-ring/20',
            'data-disabled:cursor-not-allowed data-disabled:opacity-60',
        ].join(' '),
        variants: {
            error: {
                true: 'border-destructive text-destructive focus-within:border-destructive focus-within:ring-destructive/20',
            },
        },
    },
    input: {
        base: [
            'w-full min-w-0 appearance-none border-0 bg-transparent p-2.5 pr-10 text-sm text-foreground outline-hidden',
            'placeholder:text-muted-foreground focus:ring-0 focus:outline-hidden disabled:cursor-not-allowed',
        ].join(' '),
        compoundVariants: [
            { multiple: true, selected: true, class: 'pl-0' },
            { richLabel: true, class: 'absolute inset-0 h-full' },
            { richLabel: true, searching: false, class: 'text-transparent' },
        ],
    },
    trigger:
        'absolute right-0 top-0 flex h-full w-10 items-center justify-center border-0 bg-transparent p-0 text-muted-foreground [&_svg]:h-4 [&_svg]:w-4 [&_svg]:shrink-0',
    positioner: 'z-99999 min-w-(--anchor-width) outline-none',
    popup: [
        'bg-popover border border-border rounded-xl shadow-lg p-1.5 text-sm text-popover-foreground',
        'w-(--anchor-width) max-w-(--available-width) max-h-[min(18rem,var(--available-height))]',
    ].join(' '),
    list: 'max-h-72 overflow-y-auto overscroll-contain outline-none',
    item: 'flex items-center justify-between gap-2 rounded-lg px-3 py-2 cursor-pointer select-none outline-hidden data-highlighted:bg-secondary data-highlighted:text-foreground data-selected:text-primary data-disabled:opacity-50 data-disabled:cursor-default',
    itemLabel: 'min-w-0',
    indicator: 'text-primary',
    empty: 'px-3 py-2 text-sm text-muted-foreground empty:p-0',
    group: '',
    groupLabel: 'px-3 pt-2 pb-1 text-xs font-medium text-muted-foreground empty:hidden',
    summary: 'pointer-events-none whitespace-nowrap px-3 py-2.5 text-sm text-foreground',
    preview: {
        base: 'pointer-events-none flex min-w-0 flex-1 items-center px-3 py-2 pr-10 text-sm',
        variants: { searching: { true: 'invisible' } },
    },
} satisfies CompleteSkin<'Select'>;

export const checkbox = {
    root: [
        'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded',
        'bg-input border border-input-border text-primary-foreground shadow-xs transition-[background-color,border-color] duration-100 hover:border-primary',
        'data-checked:bg-primary data-checked:border-primary',
        'data-indeterminate:bg-primary data-indeterminate:border-primary',
        'data-disabled:opacity-60 data-disabled:cursor-not-allowed',
        '[&_svg]:size-3.5',
    ].join(' '),
    indicator: '',
} satisfies CompleteSkin<'Checkbox'>;

export const switchSkin = {
    root: { base: 'flex gap-3', variants: { described: { true: 'items-start', false: 'items-center' } } },
    control: [
        'group relative inline-block h-5 w-9 shrink-0 cursor-pointer select-none rounded-full border border-transparent p-0',
        'bg-input-border transition-colors duration-150',
        'hover:bg-muted-foreground/50 active:bg-muted-foreground',
        'data-checked:bg-primary data-checked:hover:bg-primary/90',
        'data-disabled:opacity-50 data-disabled:cursor-not-allowed',
    ].join(' '),
    thumb: [
        'block absolute top-1/2 left-0.5 size-4 -translate-y-1/2 rounded-full bg-card shadow-sm ring-1 ring-foreground/5',
        'transition-[left] duration-150 ease-out',
        'group-data-checked:left-[calc(100%_-_1.125rem)]',
    ].join(' '),
    text: 'min-w-0 flex-1',
    label: 'cursor-pointer mb-0 text-sm font-medium normal-case text-foreground',
    description: 'input-help',
} satisfies CompleteSkin<'Switch'>;

export const label = {
    root: {
        base: 'mb-1.5 block text-sm font-medium text-foreground',
        variants: { light: { true: 'text-foreground' } },
    },
} satisfies CompleteSkin<'Label'>;
