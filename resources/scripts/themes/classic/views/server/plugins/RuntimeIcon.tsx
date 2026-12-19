import {
    Boxes,
    Braces,
    Code2,
    Coffee,
    Croissant,
    FileCode,
    Gem,
    Hexagon,
    Server,
    Terminal,
    type LucideIcon,
} from 'lucide-react';
import type { DetectedRuntime, RuntimeFamily } from './detect';

const runtimeIcons = {
    minecraft: Boxes,
    java: Coffee,
    nodejs: Terminal,
    bun: Croissant,
    deno: Hexagon,
    python: FileCode,
    php: Braces,
    ruby: Gem,
    go: Code2,
    generic: Server,
} satisfies Record<RuntimeFamily, LucideIcon>;

export function RuntimeIcon({ runtime, className }: { runtime: DetectedRuntime; className?: string }) {
    const Glyph = runtimeIcons[runtime.family];

    return <Glyph aria-hidden className={className} />;
}
