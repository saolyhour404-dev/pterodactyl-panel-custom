import { useState } from 'react';
import { cn } from '@/lib/cn';

function isValidBannerUrl(value: string): boolean {
    try {
        const url = new URL(value);

        return url.protocol === 'http:' || url.protocol === 'https:';
    } catch {
        return false;
    }
}

/** Shows a live crop of a direct banner image URL while an administrator edits it. */
export default function BannerUrlPreview({ url, className }: { url: string; className?: string }) {
    const [failedUrl, setFailedUrl] = useState<string | null>(null);
    const src = url.trim();

    if (!isValidBannerUrl(src)) {
        return null;
    }

    if (failedUrl === src) {
        return (
            <p className={cn('input-help mt-3', className)}>
                This image could not be loaded. Check that the URL points directly to an image.
            </p>
        );
    }

    return (
        <div className={cn('mt-3 overflow-hidden rounded-lg border border-border bg-sunken', className)}>
            <img
                src={src}
                alt=''
                loading='lazy'
                className='aspect-[16/5] w-full object-cover'
                onError={() => setFailedUrl(src)}
                onLoad={() => setFailedUrl(null)}
            />
        </div>
    );
}
