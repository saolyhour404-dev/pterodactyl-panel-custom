import { FileArchive, FileInput, FileText, Folder } from 'lucide-react';
import { bytesToString, cn, formatDate, fromNow, Icon } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';

const icons = { file: FileText, directory: Folder, archive: FileArchive, symlink: FileInput };

const HOUR = 60 * 60 * 1000;

export default function FileDetails({ className, model }: ViewProps<'server.files.details'>) {
    const hours = Math.trunc((Date.parse(model.modifiedAt) - Date.now()) / HOUR);

    return (
        <div className={cn('flex flex-1 items-center min-w-0', className)}>
            <div className='ml-1 mr-3 flex-none text-base text-muted-foreground'>
                <Icon icon={icons[model.kind]} />
            </div>
            <div className='flex-1 truncate font-medium text-foreground'>{model.name}</div>
            {model.kind !== 'directory' && (
                <div className='mr-4 hidden w-1/6 text-right text-xs text-muted-foreground sm:block'>
                    {bytesToString(model.size)}
                </div>
            )}
            <div
                className='mr-4 hidden w-1/5 text-right text-xs text-muted-foreground md:block'
                title={model.modifiedAt}
            >
                {Math.abs(hours) > 48 ? formatDate(model.modifiedAt, 'MMM Do, YYYY h:mmA') : fromNow(model.modifiedAt)}
            </div>
        </div>
    );
}
