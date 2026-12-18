import { Activity, FolderOpen, LifeBuoy, Layers } from 'lucide-react';
import { cn, Icon } from '@/sdk';
import { Main, type ViewProps } from '@/sdk/theme';
import { AuthBrandContext } from '../auth/brand';

const highlights = [
    {
        icon: Activity,
        title: 'Live server insight',
        description: 'Watch console output and resource usage in real time.',
    },
    {
        icon: FolderOpen,
        title: 'Full control of your files',
        description: 'Edit configs, manage backups, and stay in control.',
    },
    { icon: LifeBuoy, title: 'Help when you need it', description: 'Clear tools and guidance without the busywork.' },
] as const;

export default function AuthLayout({ model, className, children }: ViewProps<'layout.auth'>) {
    const { brand } = model;
    const year = new Date().getFullYear();

    return (
        <AuthBrandContext value={brand}>
            <Main className={cn('bg-background', className)}>
                <div className='grid min-h-dvh lg:grid-cols-2'>
                    <aside className='relative hidden overflow-hidden bg-terminal p-10 text-terminal-foreground lg:flex lg:flex-col xl:p-14'>
                        <div
                            aria-hidden
                            className='pointer-events-none absolute -right-28 -top-32 size-96 rounded-full border border-terminal-foreground/10'
                        />
                        <div
                            aria-hidden
                            className='pointer-events-none absolute -right-12 -top-16 size-72 rounded-full border border-terminal-foreground/10'
                        />
                        <div
                            aria-hidden
                            className='pointer-events-none absolute -bottom-32 -left-24 size-96 rounded-full bg-chart-1/10 blur-3xl'
                        />

                        <div className='relative flex items-center gap-3'>
                            {brand.logoUrl ? (
                                <img src={brand.logoUrl} alt={brand.name} className='h-10 max-w-56 object-contain' />
                            ) : (
                                <>
                                    <span className='flex size-10 items-center justify-center rounded-xl bg-chart-1 text-terminal-background'>
                                        <Icon icon={Layers} className='size-5' />
                                    </span>
                                    <span className='text-lg font-semibold tracking-tight text-terminal-foreground'>
                                        {brand.name}
                                    </span>
                                </>
                            )}
                        </div>

                        <div className='relative my-auto max-w-lg py-16'>
                            <p className='text-sm font-medium text-chart-1'>Your servers, in one place.</p>
                            <h1 className='mt-3 text-4xl font-semibold leading-tight tracking-tight text-terminal-foreground xl:text-5xl'>
                                Hosting control, made simple.
                            </h1>
                            <p className='mt-4 max-w-md text-base leading-relaxed text-terminal-foreground/70'>
                                Everything you need to run and manage your game servers, without the noise.
                            </p>

                            <ul className='mt-10 space-y-5'>
                                {highlights.map(({ icon: HighlightIcon, title, description }) => (
                                    <li key={title} className='flex items-start gap-3.5'>
                                        <span className='mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-terminal-foreground/10 text-chart-1'>
                                            <Icon icon={HighlightIcon} className='size-4' />
                                        </span>
                                        <div>
                                            <p className='text-sm font-medium text-terminal-foreground'>{title}</p>
                                            <p className='mt-0.5 text-sm text-terminal-foreground/60'>{description}</p>
                                        </div>
                                    </li>
                                ))}
                            </ul>
                        </div>

                        <p className='relative text-xs text-terminal-foreground/50'>
                            &copy; {year} {brand.name}
                        </p>
                    </aside>

                    <div className='flex min-h-dvh flex-col'>
                        <div className='flex items-center gap-2.5 px-6 pt-6 lg:hidden'>
                            {brand.logoUrl ? (
                                <img src={brand.logoUrl} alt={brand.name} className='h-9 max-w-44 object-contain' />
                            ) : (
                                <>
                                    <span className='flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs'>
                                        <Icon icon={Layers} className='size-4' />
                                    </span>
                                    <span className='text-base font-semibold tracking-tight text-foreground'>
                                        {brand.name}
                                    </span>
                                </>
                            )}
                        </div>
                        <div className='flex flex-1 items-center justify-center px-5 py-10 sm:px-8 lg:py-14'>
                            {children}
                        </div>
                    </div>
                </div>
            </Main>
        </AuthBrandContext>
    );
}
