import { useEffect, useState } from 'react';
import {
    CircleUserRound,
    ExternalLink,
    Layers,
    LayoutDashboard,
    LogOut,
    Menu,
    Moon,
    ShieldCheck,
    Sun,
    X,
    type LucideIcon,
} from 'lucide-react';
import {
    Avatar,
    cn,
    DropdownMenu,
    Icon,
    NavigationLabel,
    PanelLink,
    SpinnerOverlay,
    Tooltip,
    usePanelLocation,
} from '@/sdk';
import {
    Main,
    Navigation,
    NavigationLink,
    Slot,
    View,
    type AppLayoutLink,
    type AppLayoutModel,
    type ServerRunState,
    type ViewProps,
} from '@/sdk/theme';
import { AppShellContext } from './AppShellContext';

const utilityButtonClass =
    'inline-flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground';

const primaryItemClass = [
    'flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm font-medium no-underline transition-colors duration-150',
    'text-muted-foreground hover:bg-secondary hover:text-foreground',
    'data-[status=active]:bg-accent data-[status=active]:text-accent-foreground',
].join(' ');

const areaItemClass = [
    'flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium no-underline transition-colors duration-150',
    'text-muted-foreground hover:bg-secondary hover:text-foreground',
    'data-[status=active]:bg-accent data-[status=active]:text-accent-foreground',
].join(' ');

const linkIcons = {
    dashboard: LayoutDashboard,
    admin: ShieldCheck,
    account: CircleUserRound,
} satisfies Record<AppLayoutLink['id'], LucideIcon>;

const areaCopy = {
    account: { label: 'Account', heading: 'Settings' },
    server: { label: 'Server', heading: 'Server tools' },
    admin: { label: 'Administration', heading: 'Administration' },
} as const;

const schemeLabels = { dark: 'Dark', light: 'Light' } as const;

type NonDashboardArea = Exclude<AppLayoutModel['area'], { kind: 'dashboard' }>;

function stateDot(state: ServerRunState): string {
    if (state === 'running') {
        return 'bg-success';
    }

    if (state === 'offline') {
        return 'bg-muted-foreground/60';
    }

    return 'bg-warning';
}

function BrandLink({ brand, onNavigate }: { brand: AppLayoutModel['brand']; onNavigate?: () => void }) {
    return (
        <PanelLink
            destination={{ to: '/' }}
            onClick={onNavigate}
            className='flex min-w-0 items-center gap-2.5 rounded-lg no-underline'
        >
            {brand.logoUrl ? (
                <img src={brand.logoUrl} alt={brand.name} className='h-8 max-w-40 w-auto object-contain' />
            ) : (
                <>
                    <span
                        aria-hidden
                        className='flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs'
                    >
                        <Icon icon={Layers} className='size-4' />
                    </span>
                    <span className='truncate text-base font-semibold tracking-tight text-sidebar-foreground'>
                        {brand.name}
                    </span>
                </>
            )}
        </PanelLink>
    );
}

/** Only rendered when the theme offers more than one scheme. */
function SchemeMenu({
    model,
    setScheme,
}: {
    model: AppLayoutModel;
    setScheme: NonNullable<AppLayoutModel['setScheme']>;
}) {
    return (
        <DropdownMenu
            triggerClassName={utilityButtonClass}
            triggerContent={
                <>
                    <Icon icon={model.scheme === 'light' ? Sun : Moon} aria-hidden className='size-4' />
                    <span className='sr-only'>Color scheme</span>
                </>
            }
        >
            {model.schemes.map((scheme) => (
                <DropdownMenu.Item key={scheme} checked={scheme === model.preference} onClick={() => setScheme(scheme)}>
                    {schemeLabels[scheme]}
                </DropdownMenu.Item>
            ))}
            <DropdownMenu.Item checked={model.preference === 'system'} onClick={() => setScheme('system')}>
                System
            </DropdownMenu.Item>
        </DropdownMenu>
    );
}

function PrimaryNavigation({ links, onNavigate }: { links: readonly AppLayoutLink[]; onNavigate?: () => void }) {
    return (
        <nav aria-label='Primary' className='flex flex-col gap-0.5'>
            <p className='px-3 pb-1.5 text-xs font-medium text-muted-foreground'>Workspace</p>
            <Slot name='nav.items.before' />
            {links.map((link) => {
                const LinkIcon = linkIcons[link.id] ?? Layers;

                return (
                    <PanelLink
                        key={link.id}
                        destination={link.destination}
                        exact={link.exact}
                        className={primaryItemClass}
                        aria-label={link.label}
                        onClick={onNavigate}
                    >
                        <Icon icon={LinkIcon} aria-hidden className='size-4 shrink-0' />
                        <span className='truncate'>{link.label}</span>
                    </PanelLink>
                );
            })}
            <Slot name='nav.items.after' />
        </nav>
    );
}

function ActiveServer({
    name,
    state,
}: {
    name: string;
    state: Extract<AppLayoutModel['area'], { kind: 'server' }>['state'];
}) {
    return (
        <div className='rounded-xl border border-sidebar-border bg-card p-3.5 shadow-xs'>
            <p className='text-xs font-medium text-muted-foreground'>Active server</p>
            <p className='mt-1 truncate text-sm font-semibold text-foreground'>{name}</p>
            {state && (
                <div className='mt-2 flex items-center gap-1.5 text-xs text-muted-foreground'>
                    <span aria-hidden className={cn('size-1.5 rounded-full', stateDot(state))} />
                    <span className='capitalize'>{state}</span>
                </div>
            )}
        </div>
    );
}

function AreaNavSlot({ edge, area }: { edge: 'before' | 'after'; area: NonDashboardArea }) {
    if (area.kind === 'account') {
        return edge === 'before' ? <Slot name='account.navigation.before' /> : <Slot name='account.navigation.after' />;
    }

    if (area.kind === 'server') {
        return edge === 'before' ? (
            <Slot name='server.navigation.before' data={area.server} />
        ) : (
            <Slot name='server.navigation.after' data={area.server} />
        );
    }

    return edge === 'before' ? <Slot name='panel.navigation.before' /> : <Slot name='panel.navigation.after' />;
}

function AreaNavigation({ area, onNavigate }: { area: NonDashboardArea; onNavigate?: () => void }) {
    const copy = areaCopy[area.kind];

    return (
        <nav aria-label={copy.label} className='flex flex-col gap-0.5'>
            <p className='px-3 pb-1.5 text-xs font-medium text-muted-foreground'>{copy.heading}</p>
            <AreaNavSlot edge='before' area={area} />
            <Navigation items={area.nav.items}>
                {(item, state) => (
                    <NavigationLink item={item} className={areaItemClass} onClick={onNavigate}>
                        <NavigationLabel label={item.label} group={item.group} icon={item.icon} badge={state.badge} />
                    </NavigationLink>
                )}
            </Navigation>
            {area.kind === 'server' && area.adminLink && (
                <NavigationLink item={area.adminLink} className={cn(areaItemClass, 'mt-1')} onClick={onNavigate}>
                    <Icon icon={ExternalLink} aria-hidden className='size-4 shrink-0' />
                    <span className='truncate'>{area.adminLink.label}</span>
                </NavigationLink>
            )}
            <AreaNavSlot edge='after' area={area} />
        </nav>
    );
}

function SidebarFooter({ model }: { model: AppLayoutModel }) {
    return (
        <>
            <div className='flex shrink-0 items-center gap-1 border-t border-sidebar-border p-3'>
                <div className='flex min-w-0 flex-1 items-center gap-2.5'>
                    <span className='flex size-8 shrink-0 overflow-hidden rounded-full bg-secondary'>
                        <Avatar name={model.user.uuid} image={model.user.avatar} size={32} />
                    </span>
                    <div className='min-w-0 flex-1'>
                        <p className='truncate text-sm font-medium leading-tight text-foreground'>
                            {model.user.username}
                        </p>
                        <p className='mt-0.5 truncate text-xs leading-tight text-muted-foreground'>
                            {model.user.email}
                        </p>
                    </div>
                </div>
                {model.setScheme && <SchemeMenu model={model} setScheme={model.setScheme} />}
                <Tooltip content='Sign Out' placement='top'>
                    <button type='button' aria-label='Sign Out' onClick={model.signOut} className={utilityButtonClass}>
                        <Icon icon={LogOut} aria-hidden className='size-4' />
                    </button>
                </Tooltip>
            </div>
            <SpinnerOverlay visible={model.signingOut} fixed />
        </>
    );
}

function SidebarContent({
    model,
    onNavigate,
    onClose,
}: {
    model: AppLayoutModel;
    onNavigate?: () => void;
    onClose?: () => void;
}) {
    const { area } = model;

    return (
        <>
            <div className='flex h-16 shrink-0 items-center justify-between gap-2 px-5 lg:h-[72px]'>
                <BrandLink brand={model.brand} onNavigate={onNavigate} />
                {onClose && (
                    <button
                        type='button'
                        aria-label='Close navigation'
                        onClick={onClose}
                        className={utilityButtonClass}
                    >
                        <Icon icon={X} className='size-4' />
                    </button>
                )}
            </div>

            <div className='flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto px-3 pb-4'>
                <View name='app.search' className='w-full' />
                <PrimaryNavigation links={model.links} onNavigate={onNavigate} />
                {area.kind === 'server' && <ActiveServer name={area.name} state={area.state} />}
                {area.kind !== 'dashboard' && <AreaNavigation area={area} onNavigate={onNavigate} />}
            </div>

            <SidebarFooter model={model} />
        </>
    );
}

export default function AppLayout({ model, className, children }: ViewProps<'layout.app'>) {
    const [open, setOpen] = useState(false);
    const { pathname } = usePanelLocation();

    useEffect(() => setOpen(false), [pathname]);

    useEffect(() => {
        if (!open) {
            return;
        }

        const onKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };

        const previousOverflow = document.body.style.overflow;

        document.addEventListener('keydown', onKeyDown);
        document.body.style.overflow = 'hidden';

        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = previousOverflow;
        };
    }, [open]);

    return (
        <div className={cn('flex min-h-dvh w-full bg-background text-foreground', className)}>
            <aside className='sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar lg:flex'>
                <SidebarContent model={model} />
            </aside>

            <div className='flex min-w-0 flex-1 flex-col'>
                <header className='sticky top-0 z-30 flex h-16 shrink-0 items-center gap-2 border-b border-border bg-card/90 px-4 backdrop-blur lg:hidden'>
                    <button
                        type='button'
                        aria-label='Open navigation'
                        aria-expanded={open}
                        aria-controls='app-navigation-drawer'
                        onClick={() => setOpen(true)}
                        className='inline-flex size-9 shrink-0 items-center justify-center rounded-lg text-foreground transition-colors hover:bg-secondary'
                    >
                        <Icon icon={Menu} className='size-5' />
                    </button>
                    <span
                        aria-hidden
                        className='flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-xs'
                    >
                        <Icon icon={Layers} className='size-4' />
                    </span>
                    <span className='min-w-0 flex-1 truncate text-base font-semibold tracking-tight text-foreground'>
                        {model.brand.name}
                    </span>
                    <span className='flex size-8 shrink-0 overflow-hidden rounded-full bg-secondary'>
                        <Avatar name={model.user.uuid} image={model.user.avatar} size={32} />
                    </span>
                </header>

                <Main className='min-w-0 flex-1'>
                    <AppShellContext value={true}>{children}</AppShellContext>
                </Main>
            </div>

            {open && (
                <div className='fixed inset-0 z-50 lg:hidden'>
                    <div
                        aria-hidden
                        onClick={() => setOpen(false)}
                        className='absolute inset-0 bg-foreground/30 backdrop-blur-xs'
                    />
                    <aside
                        id='app-navigation-drawer'
                        aria-label='Navigation'
                        className='absolute inset-y-0 left-0 flex w-72 max-w-[85vw] flex-col border-r border-sidebar-border bg-sidebar shadow-xl'
                    >
                        <SidebarContent
                            model={model}
                            onNavigate={() => setOpen(false)}
                            onClose={() => setOpen(false)}
                        />
                    </aside>
                </div>
            )}
        </div>
    );
}
