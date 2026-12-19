import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Image as ImageIcon, RotateCcw, SlidersHorizontal, Upload } from 'lucide-react';
import { Button, cn, Dialog, Select, Switch, toast } from '@/sdk';
import {
    BANNER_PRESETS,
    MAX_BANNER_BYTES,
    defaultBannerFor,
    isDefaultBanner,
    isImageBanner,
    type ServerBannerSetting,
} from './banners';
import {
    CARD_LAYOUT_OPTIONS,
    CARD_SURFACE_OPTIONS,
    DEFAULT_SERVER_CARD_PREFERENCES,
    type ServerCardLayout,
    type ServerCardPreferences,
    type ServerCardSurface,
} from './cardPreferences';
import { BannerBackdrop } from './ServerBanner';

const MAX_BANNER_MB = Math.round(MAX_BANNER_BYTES / 1024 / 1024);
const CARD_LAYOUT_SELECT_OPTIONS = CARD_LAYOUT_OPTIONS.map(({ id, label }) => ({ value: id, label }));
const CARD_SURFACE_SELECT_OPTIONS = CARD_SURFACE_OPTIONS.map(({ id, label }) => ({ value: id, label }));

const CARD_DETAIL_TOGGLES: readonly {
    key: 'showRuntime' | 'showDescription' | 'showAddress' | 'showMetrics';
    label: string;
}[] = [
    { key: 'showRuntime', label: 'Runtime badge' },
    { key: 'showDescription', label: 'Description' },
    { key: 'showAddress', label: 'Server address' },
    { key: 'showMetrics', label: 'Usage metrics' },
];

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
    defaultImageUrl = null,
    bannerLocked = false,
    preferences,
    onClose,
    onChange,
    onPreferencesChange,
}: {
    open: boolean;
    uuid: string;
    serverName: string;
    banner: ServerBannerSetting;
    defaultImageUrl?: string | null;
    bannerLocked?: boolean;
    preferences: ServerCardPreferences;
    onClose: () => void;
    onChange: (next: ServerBannerSetting | null) => boolean;
    onPreferencesChange: (next: ServerCardPreferences) => boolean;
}) {
    const input = useRef<HTMLInputElement>(null);
    const [draft, setDraft] = useState<ServerBannerSetting>(banner);
    const [draftPreferences, setDraftPreferences] = useState<ServerCardPreferences>(preferences);

    useEffect(() => {
        if (open) {
            setDraft(banner);
            setDraftPreferences(preferences);
        }
    }, [open, banner, preferences]);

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

    const toggleDetail = (key: (typeof CARD_DETAIL_TOGGLES)[number]['key'], value: boolean) => {
        setDraftPreferences((current) => ({ ...current, [key]: value }));
    };

    const resetCard = () => {
        if (!bannerLocked) {
            setDraft(defaultBannerFor(uuid));
        }

        setDraftPreferences(DEFAULT_SERVER_CARD_PREFERENCES);
    };

    const isDraftDefault = isDefaultBanner(draft, uuid);
    const previewImageUrl = isDraftDefault ? defaultImageUrl : null;
    let previewLabel = `${BANNER_PRESETS.find(({ id }) => id === draft.preset)?.label ?? 'Preset'} preset`;

    if (draft.image) {
        previewLabel = 'Custom image';
    } else if (isDraftDefault && defaultImageUrl) {
        previewLabel = 'Default banner';
    }

    const save = () => {
        if (!bannerLocked && !onChange(draft)) {
            toast.error('The banner could not be saved. Your browser storage may be full.');

            return;
        }

        if (!onPreferencesChange(draftPreferences)) {
            toast.error('The card could not be saved. Your browser storage may be full.');

            return;
        }

        toast.success('Game card updated');
        onClose();
    };

    return (
        <Dialog
            open={open}
            onClose={onClose}
            title='Customize game card'
            description={`Choose a cover and appearance for ${serverName}. Saved in this browser.`}
        >
            {bannerLocked && (
                <div className='rounded-xl border border-border bg-secondary/40 px-4 py-3 text-sm leading-relaxed text-muted-foreground'>
                    A cover image is managed by your panel administrator for this server. You can still customize the
                    card surface and details below.
                </div>
            )}
            {!bannerLocked && (
                <>
                    <div className='overflow-hidden rounded-xl border border-border'>
                        <div className='relative h-32'>
                            <BannerBackdrop setting={draft} imageUrl={previewImageUrl} />
                            <span className='absolute bottom-3 left-4 inline-flex items-center gap-1.5 rounded-full bg-terminal/70 px-2.5 py-1 text-xs font-medium text-terminal-foreground backdrop-blur-sm'>
                                <ImageIcon aria-hidden className='size-3.5' />
                                {previewLabel}
                            </span>
                        </div>
                    </div>

                    <div className='mt-6'>
                        <div className='mb-2.5 flex items-center justify-between gap-3'>
                            <p className='text-sm font-medium text-foreground'>Banner presets</p>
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
                </>
            )}

            <div className='mt-6'>
                <div className='mb-2.5 flex items-center justify-between gap-3'>
                    <p className='inline-flex items-center gap-1.5 text-sm font-medium text-foreground'>
                        <SlidersHorizontal aria-hidden className='size-4 text-muted-foreground' />
                        Card appearance
                    </p>
                    <button
                        type='button'
                        onClick={resetCard}
                        className='inline-flex cursor-pointer items-center gap-1.5 border-0 bg-transparent p-0 text-xs font-medium text-muted-foreground transition-colors hover:text-foreground'
                    >
                        <RotateCcw aria-hidden className='size-3.5' />
                        Reset card
                    </button>
                </div>

                <div className='space-y-3'>
                    <div className='grid gap-2.5 sm:grid-cols-2'>
                        <div className='rounded-xl border border-border bg-card px-3 py-2.5'>
                            <p className='mb-2 text-xs font-medium text-muted-foreground'>Card layout</p>
                            <Select
                                value={draftPreferences.layout}
                                options={CARD_LAYOUT_SELECT_OPTIONS}
                                onChange={(value) =>
                                    setDraftPreferences((current) => ({
                                        ...current,
                                        layout: String(value) as ServerCardLayout,
                                    }))
                                }
                            />
                        </div>
                        <div className='rounded-xl border border-border bg-card px-3 py-2.5'>
                            <p className='mb-2 text-xs font-medium text-muted-foreground'>Card style</p>
                            <Select
                                value={draftPreferences.surface}
                                options={CARD_SURFACE_SELECT_OPTIONS}
                                onChange={(value) =>
                                    setDraftPreferences((current) => ({
                                        ...current,
                                        surface: String(value) as ServerCardSurface,
                                    }))
                                }
                            />
                        </div>
                    </div>

                    <div className='grid gap-2.5 sm:grid-cols-2'>
                        {CARD_DETAIL_TOGGLES.map(({ key, label }) => (
                            <div
                                key={key}
                                className='flex items-center justify-between gap-3 rounded-xl border border-border bg-card px-3 py-2.5'
                            >
                                <span className='text-sm text-foreground'>{label}</span>
                                <Switch
                                    aria-label={`Show ${label.toLowerCase()}`}
                                    checked={draftPreferences[key]}
                                    onChange={(value) => toggleDetail(key, value)}
                                />
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            <Dialog.Footer>
                <Button.Text type='button' size='small' onClick={onClose}>
                    Cancel
                </Button.Text>
                <Button type='button' size='small' onClick={save}>
                    Save card
                </Button>
            </Dialog.Footer>
        </Dialog>
    );
}
