import { useCallback, useEffect, useState } from 'react';
import { cn } from '@/sdk';
import {
    isImageBanner,
    isRemoteImageUrl,
    persistServerBanner,
    presetStyle,
    readServerBanner,
    type ServerBannerSetting,
} from './banners';
import type { DetectedRuntime } from '../plugins/detect';
import { RuntimeIcon } from '../plugins/RuntimeIcon';

/** A server's banner, persisted in this browser for each server UUID. */
export function useServerBanner(uuid: string) {
    const [banner, setBanner] = useState<ServerBannerSetting>(() => readServerBanner(uuid));

    useEffect(() => {
        setBanner(readServerBanner(uuid));
    }, [uuid]);

    const saveBanner = useCallback(
        (next: ServerBannerSetting | null): boolean => {
            if (!persistServerBanner(uuid, next)) {
                return false;
            }

            setBanner(readServerBanner(uuid));

            return true;
        },
        [uuid]
    );

    return { banner, saveBanner };
}

/** The gradient or uploaded image behind a server card and in its preview. */
export function BannerBackdrop({
    setting,
    imageUrl,
    className,
}: {
    setting: ServerBannerSetting;
    imageUrl?: string | null;
    className?: string;
}) {
    let image: string | null = null;

    if (isRemoteImageUrl(imageUrl)) {
        image = imageUrl;
    } else if (isImageBanner(setting.image)) {
        image = setting.image;
    }

    return (
        <div
            aria-hidden
            className={cn('absolute inset-0', className)}
            style={{ backgroundImage: presetStyle(setting.preset) }}
        >
            {image ? (
                <img
                    src={image}
                    alt=''
                    className='absolute inset-0 size-full object-cover'
                    draggable={false}
                    onError={(event) => {
                        event.currentTarget.style.display = 'none';
                    }}
                />
            ) : (
                <>
                    <span className='absolute -right-10 -top-16 size-52 rounded-full border border-terminal-foreground/15' />
                    <span className='absolute -right-4 -top-10 size-36 rounded-full border border-terminal-foreground/10' />
                    <span className='absolute -bottom-24 left-1/4 size-52 rounded-full bg-terminal/20 blur-2xl' />
                </>
            )}
            <span className='absolute inset-0 bg-linear-to-t from-terminal/70 via-terminal/10 to-transparent' />
        </div>
    );
}

export default function ServerBanner({
    banner,
    runtime,
    className,
}: {
    banner: ServerBannerSetting;
    runtime: DetectedRuntime;
    className?: string;
}) {
    return (
        <div className={cn('relative h-24 overflow-hidden sm:h-28', className)}>
            <BannerBackdrop setting={banner} />
            <div className='absolute inset-x-5 top-4 flex items-center'>
                <span className='inline-flex min-w-0 items-center gap-1.5 rounded-full border border-terminal-foreground/15 bg-terminal/70 px-2.5 py-1 text-xs font-medium text-terminal-foreground backdrop-blur-sm'>
                    <RuntimeIcon runtime={runtime} className='size-3.5 shrink-0' />
                    <span className='truncate'>{runtime.label}</span>
                </span>
            </div>
        </div>
    );
}
