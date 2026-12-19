<?php

declare(strict_types=1);

namespace Pterodactyl\Http\Controllers\Base;

use Illuminate\Http\Response;
use Illuminate\Support\Facades\File;
use Pterodactyl\Http\Controllers\Controller;
use Pterodactyl\Services\Themes\BuiltinThemes;

class ThemeStylesheetController extends Controller
{
    /**
     * Serves a built-in theme's stylesheet straight from its package directory, so it needs
     * no publish step. Installed themes keep using their published extension assets.
     */
    public function __invoke(BuiltinThemes $themes, string $theme): Response
    {
        $manifest = $themes->get($theme);
        $stylesheet = $manifest?->theme?->stylesheet;
        abort_if($manifest === null || $stylesheet === null, Response::HTTP_NOT_FOUND);

        $path = $manifest->path(...explode('/', $stylesheet));
        abort_unless(is_file($path), Response::HTTP_NOT_FOUND);

        $css = File::get($path);
        $shared = dirname($manifest->directory).DIRECTORY_SEPARATOR.'cards.css';
        if (is_file($shared)) {
            $css .= "\n\n".File::get($shared);
        }

        return new Response($css, Response::HTTP_OK, [
            'Content-Type' => 'text/css; charset=UTF-8',
            'Cache-Control' => 'public, max-age=3600',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
