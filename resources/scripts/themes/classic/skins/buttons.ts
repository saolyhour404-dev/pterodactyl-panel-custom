import type { CompleteSkin } from '@/sdk/theme';

export const button = {
    root: {
        base: [
            'relative inline-flex cursor-pointer items-center justify-center gap-2 rounded-lg border px-4 text-sm font-medium tracking-normal whitespace-nowrap shadow-xs',
            'transition-[background-color,border-color,color,box-shadow,transform] duration-150 active:translate-y-px',
            'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none disabled:active:translate-y-0',
        ].join(' '),
        variants: {
            color: {
                primary:
                    'border-primary bg-primary text-primary-foreground hover:not-disabled:border-primary/90 hover:not-disabled:bg-primary/90',
                grey: 'border-border bg-card text-foreground hover:not-disabled:border-input-border hover:not-disabled:bg-secondary',
                green: 'border-success bg-success text-success-foreground hover:not-disabled:bg-success/90 hover:not-disabled:border-success/90',
                red: 'border-destructive bg-destructive text-destructive-foreground hover:not-disabled:bg-destructive/90 hover:not-disabled:border-destructive/90',
                orange: 'border-caution bg-caution text-caution-foreground hover:not-disabled:bg-caution/90 hover:not-disabled:border-caution/90',
            },
            size: {
                xsmall: 'h-8 px-3 text-xs',
                small: 'h-10 px-4',
                large: 'h-11 px-5',
                xlarge: 'h-11 w-full px-5',
            },
            secondary: {
                true: 'border-border bg-card text-foreground shadow-none hover:not-disabled:border-input-border hover:not-disabled:bg-secondary hover:not-disabled:text-foreground',
            },
        },
        compoundVariants: [
            {
                secondary: true,
                color: 'primary',
                class: 'border-primary/25 bg-transparent text-primary hover:not-disabled:border-primary hover:not-disabled:bg-primary hover:not-disabled:text-primary-foreground',
            },
            {
                secondary: true,
                color: 'red',
                class: 'border-destructive/25 bg-transparent text-destructive hover:not-disabled:border-destructive hover:not-disabled:bg-destructive hover:not-disabled:text-destructive-foreground',
            },
            {
                secondary: true,
                color: 'green',
                class: 'border-success/25 bg-transparent text-success hover:not-disabled:border-success hover:not-disabled:bg-success hover:not-disabled:text-success-foreground',
            },
            {
                secondary: true,
                color: 'orange',
                class: 'border-caution/25 bg-transparent text-caution hover:not-disabled:border-caution hover:not-disabled:bg-caution hover:not-disabled:text-caution-foreground',
            },
            {
                secondary: false,
                color: 'primary',
                class: 'active:not-disabled:bg-primary/80 active:not-disabled:border-primary/80',
            },
            {
                secondary: false,
                color: 'green',
                class: 'active:not-disabled:bg-success/80 active:not-disabled:border-success/80',
            },
            {
                secondary: false,
                color: 'red',
                class: 'active:not-disabled:bg-destructive/80 active:not-disabled:border-destructive/80',
            },
            {
                secondary: false,
                color: 'orange',
                class: 'active:not-disabled:bg-caution/80 active:not-disabled:border-caution/80',
            },
        ],
    },
    spinner: 'absolute inset-0 flex items-center justify-center',
    label: { base: 'inline-flex items-center gap-2', variants: { loading: { true: 'text-transparent' } } },
} satisfies CompleteSkin<'Button'>;

export const newButton = {
    root: 'inline-flex h-10 shrink-0 items-center justify-center gap-2 px-4 font-medium tracking-normal',
    content: 'inline-flex items-center gap-2',
    icon: 'h-4 w-4',
} satisfies CompleteSkin<'NewButton'>;
