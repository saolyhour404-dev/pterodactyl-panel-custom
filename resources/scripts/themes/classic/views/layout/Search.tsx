import { Search as SearchIcon, SearchX } from 'lucide-react';
import {
    Alert,
    cn,
    Dialog,
    Empty,
    EmptyDescription,
    EmptyHeader,
    EmptyMedia,
    EmptyTitle,
    Icon,
    InputSpinner,
    PanelLink,
} from '@/sdk';
import type { AppSearchModel, ViewProps } from '@/sdk/theme';
import { TextField } from '../shared/fields';

const resultClass = [
    'flex items-center gap-3 rounded-xl border border-border bg-card p-3.5 text-foreground no-underline transition-[background-color,border-color,color] duration-150',
    'hover:border-primary/30 hover:bg-secondary',
    'not-last-of-type:mb-2',
].join(' ');

function Results({ model }: { model: AppSearchModel }) {
    if (model.error) {
        return (
            <div className='mt-4'>
                <Alert type='danger'>{model.error}</Alert>
            </div>
        );
    }

    if (model.searched && model.results.length === 0) {
        return (
            <Empty size='compact' className='mt-6'>
                <EmptyHeader>
                    <EmptyMedia variant='icon'>
                        <SearchX />
                    </EmptyMedia>
                    <EmptyTitle>No servers found</EmptyTitle>
                    <EmptyDescription>No servers match your search. Try a different name or address.</EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }

    return model.results.length > 0 ? (
        <div className='mt-6'>
            {model.results.map((result) => (
                <PanelLink
                    key={result.uuid}
                    destination={result.destination}
                    className={resultClass}
                    onClick={model.close}
                >
                    <div className='flex-1 mr-4'>
                        <p className='text-sm'>{result.name}</p>
                        <p className='mt-1 text-xs text-muted-foreground'>
                            {result.addresses.map((address) => (
                                <span key={address}>{address}</span>
                            ))}
                        </p>
                    </div>
                    <div className='flex-none text-right'>
                        <span className='rounded-full bg-secondary px-2.5 py-1 text-xs font-medium text-muted-foreground'>
                            {result.node}
                        </span>
                    </div>
                </PanelLink>
            ))}
        </div>
    ) : null;
}

export default function Search({ model, className }: ViewProps<'app.search'>) {
    return (
        <>
            {model.open && (
                <Dialog title='Search servers' open onClose={model.close}>
                    <form noValidate onSubmit={(event) => event.preventDefault()}>
                        <InputSpinner visible={model.loading}>
                            <TextField
                                field={model.field}
                                label='Search term'
                                description='Enter a server name, uuid, or allocation to begin searching.'
                                autoFocus
                            />
                        </InputSpinner>
                    </form>
                    <Results model={model} />
                </Dialog>
            )}
            <button
                type='button'
                aria-label='Search'
                aria-keyshortcuts={model.shortcut.aria}
                className={cn(
                    'flex h-9 w-full items-center gap-2 rounded-lg border border-sidebar-border bg-card px-3 text-sm text-muted-foreground shadow-xs transition-colors hover:border-input-border hover:text-foreground',
                    className
                )}
                onClick={model.show}
            >
                <Icon icon={SearchIcon} className='size-4 shrink-0' />
                <span className='flex-1 text-left'>Search</span>
                <kbd className='rounded-md border border-border bg-secondary px-1.5 py-0.5 font-sans text-xs font-medium text-muted-foreground'>
                    {model.shortcut.label}
                </kbd>
            </button>
        </>
    );
}
