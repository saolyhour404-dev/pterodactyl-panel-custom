import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Image as ImageIcon, RotateCcw, Upload } from 'lucide-react';
import { Button, cn, Dialog, toast } from '@/sdk';
import { BANNER_PRESETS, MAX_BANNER_BYTES, defaultBannerFor, isImageBanner, type ServerBannerSetting } from './banners';
import { BannerBackdrop } from './ServerBanner';

const MAX_BANNER_MB = Math.round(MAX_BANNER_BYTES / 1024 / 1024);

function readImage(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();

        reader.addEventListener('load', () => resolve(String(reader.result)));
        reader.addEventListener('error', () => reject(new Error('The image could not be read.')));
        reader.readAsDataURL(file);
    });
}

export default function BannerCustomizer({
    open,
    uuid,
    serverName,
    banner,
    onClose,
    onChange,
}: {
    open: boolean;
    uuid: string;
    serverName: string;
    banner: ServerBannerSetting;
    onClose: () => void;
    onChange: (next: ServerBannerSetting | null) => boolean;
}) {
    const input = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState<ServerBannerSetting>(banner);

    useEffect(() => {
        if (open) {
            setDraft(banner);
        }
    }, [open, banner]);

    const chooseImage = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.currentTarget.files?.[0];

        event.currentTarget.value = '';

        if (!file) {
            return;
        }

        if (!/^image\/(?:png|jpe?g|webp|gif|avif)$/i.test(file.type)) {
            toast.error('Choose a PNG, JPG, WebP, GIF or AVIF image.');

            return;
        }

        if (file.size > MAX_BANNER_BYTES) {
            toast.error(`Choose an image smaller than ${MAX_BANNER_MB} MB.`);

            return;
        }

        try {
            const dataUrl = await readImage(file);

            if (!isImageBanner(dataUrl)) {
                toast.error('That image format is not supported.');

                return;
            }

            setDraft((current) => ({ ...current, image: dataUrl }));
        } catch (error) {
            toast.error(error instanceof Error ? error.message : 'The image could not be read.');
        }
    };

    const save = () => {
        if (!onChange(draft)) {
            toast.error('The banner could not be saved. Your browser storage may be full.');

            return;
        }

        toast.success('Server banner updated');
        onClose();
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title='Customize banner'
            description={`Choose a cover for ${serverName}. Banners are saved in this browser.`}
        >
            <div className='overflow-hidden rounded-xl border border-border'>
                <div className='relative h-32'>
                    <BannerBackdrop setting={draft} />
                    <span className='absolute bottom-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-terminal/70 px-2.5 py-1 text-xs font-medium text-terminal-foreground backdrop-blur-sm'>
                        <ImageIcon aria-hidden className='size-3.5' />
                        {draft.image
                            ? 'Custom image'
                            : `${BANNER_PRESETS.find(({ id }) => id === draft.preset)?.label ?? 'Preset'} preset`}
                    </span>
                </div>
            </div>

            <div className='mt-6'>
                <div className='mb-2.5 flex items-center justify-between gap-3'>
                    <p className='text-sm font-medium text-foreground'>Presets</p>
                    <button
                        type='button'
                        onClick={() => setDraft(defaultBannerFor(uuid))}
                        className='inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground'
                    >
                        <RotateCcw aria-hidden className='size-3.5' />
                        Reset to default
                    </button>
                </div>
                <div className='grid grid-cols-3 gap-2.5 sm:grid-cols-6'>
                    {BANNER_PRESETS.map((preset) => {
                        const selected = draft.preset === preset.id && !draft.image;

                        return (
                            <button
                                key={preset.id}
                                type='button'
                                aria-label={`${preset.label} preset`}
                                aria-pressed={selected}
                                onClick={() => setDraft({ preset: preset.id, image: null })}
                                className='group flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border-0 bg-transparent p-0 text-center'
                            >
                                <span
                                    className={cn(
                                        'block h-11 w-full rounded-lg border border-border ring-offset-2 ring-offset-card transition-shadow',
                                        selected && 'ring-2 ring-primary'
                                    )}
                                    style={{ backgroundImage: preset.style }}
                                />
                                <span
                                    className={cn(
                                        'text-xs text-muted-foreground transition-colors group-hover:text-foreground',
                                        selected && 'font-medium text-foreground'
                                    )}
                                >
                                    {preset.label}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            <div className='mt-6 rounded-xl border border-dashed border-border bg-secondary/40 p-4'>
                <p className='text-sm font-medium text-foreground'>Use your own image</p>
                <p className='mt-1 text-xs leading-relaxed text-muted-foreground'>
                    PNG, JPG, WebP, GIF or AVIF, up to {MAX_BANNER_MB} MB. Wide images look best.
                </p>
                <div className='mt-3 flex flex-wrap items-center gap-2'>
                    <input
                        ref={input}
                        type='file'
                        accept='image/png,image/jpeg,image/webp,image/gif,image/avif'
                        className='hidden'
                        aria-label='Banner image file'
                        onChange={(event) => void chooseImage(event)}
                    />
                    <Button type='button' isSecondary size='small' onClick={() => input.current?.click()}>
                        <Upload aria-hidden className='size-4' />
                        Upload image
                    </Button>
                    {draft.image && (
                        <Button.Text
                            type='button'
                            size='small'
                            onClick={() => setDraft((current) => ({ ...current, image: null }))}
                        >
                            Remove image
                        </Button.Text>
                    )}
                </div>
            </div>

            <Dialog.Footer>
                <Button.Text type='button' size='small' onClick={onClose}>
                    Cancel
                </Button.Text>
                <Button type='button' size='small' onClick={save}>
                    Save banner
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}
