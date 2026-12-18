import { use, type ReactNode } from 'react';
import { Layers } from 'lucide-react';
import { cn, Form, Icon } from '@/sdk';
import { AuthBrandContext } from './brand';

interface Props {
    title: string;
    description?: ReactNode;
    submit: () => void;
    className?: string;
    children: ReactNode;
}

/** The sign-in card: the form, under a title and above the copyright. */
export default function AuthCard({ title, description, submit, className, children }: Props) {
    const brand = use(AuthBrandContext);
    const inSplitLayout = brand !== null;

    return (
        <div className={cn('mx-auto w-full max-w-auth', className)}>
            {!inSplitLayout && (
                <div className='mb-8 flex items-center justify-center gap-2.5'>
                    <span className='flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs'>
                        <Icon icon={Layers} className='size-4' />
                    </span>
                    <span className='text-lg font-semibold tracking-tight text-foreground'>Pterodactyl</span>
                </div>
            )}

            <div className='rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-sm sm:p-8'>
                <div className='mb-6'>
                    <h1 className='text-2xl font-semibold tracking-tight text-foreground'>{title}</h1>
                    {description && (
                        <p className='mt-1.5 text-sm leading-relaxed text-muted-foreground'>{description}</p>
                    )}
                </div>
                <Form form={{ handleSubmit: submit }} className='w-full'>
                    {children}
                </Form>
            </div>

            <p className='mt-6 text-center text-xs text-muted-foreground'>
                &copy; 2015 - <span suppressHydrationWarning>{new Date().getFullYear()}</span>
                &nbsp;
                <a
                    rel='noopener nofollow noreferrer'
                    href='https://pterodactyl.io'
                    target='_blank'
                    className='font-medium text-muted-foreground no-underline transition-colors hover:text-foreground'
                >
                    Pterodactyl Software
                </a>
            </p>
        </div>
    );
}

export const authLinkClass =
    'inline-flex items-center gap-1.5 text-sm font-medium text-primary no-underline transition-colors hover:text-foreground';
