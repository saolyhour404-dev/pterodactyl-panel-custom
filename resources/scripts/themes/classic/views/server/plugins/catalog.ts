import {
    AppWindow,
    Archive,
    Bot,
    Clapperboard,
    Eye,
    FileCode2,
    FileImage,
    FileSearch,
    FileText,
    Film,
    Globe,
    Image,
    QrCode,
    Table2,
    type LucideIcon,
} from 'lucide-react';
import type { RuntimeFamily } from './detect';

export type AddonRuntime = 'nodejs' | 'python' | 'bun' | 'ruby' | 'php';

export interface RuntimeAddon {
    readonly id: string;
    readonly runtime: AddonRuntime;
    readonly name: string;
    readonly summary: string;
    readonly category: string;
    readonly command: string;
    readonly docsUrl: string;
    readonly icon: LucideIcon;
}

const nodeAddons: readonly RuntimeAddon[] = [
    {
        id: 'node-playwright',
        runtime: 'nodejs',
        name: 'Playwright browsers',
        summary: 'Install Playwright with headless Chromium and Firefox for browser automation, testing and scraping.',
        category: 'Firefox + Chromium',
        command: 'npm install playwright && npx playwright install chromium firefox',
        docsUrl: 'https://playwright.dev/docs/intro',
        icon: Globe,
    },
    {
        id: 'node-puppeteer',
        runtime: 'nodejs',
        name: 'Chromium headless',
        summary:
            'Install Puppeteer, which downloads a headless Chromium build for screenshots, PDFs and page automation.',
        category: 'Headless browser',
        command: 'npm install puppeteer',
        docsUrl: 'https://pptr.dev/',
        icon: AppWindow,
    },
    {
        id: 'node-ffmpeg',
        runtime: 'nodejs',
        name: 'FFmpeg',
        summary: 'Install ffmpeg-static, a self-contained FFmpeg binary for converting audio and video from Node.js.',
        category: 'Media',
        command: 'npm install ffmpeg-static',
        docsUrl: 'https://www.npmjs.com/package/ffmpeg-static',
        icon: Clapperboard,
    },
    {
        id: 'node-sharp',
        runtime: 'nodejs',
        name: 'Sharp',
        summary: 'High-performance image resizing, cropping and format conversion for Node.js.',
        category: 'Images',
        command: 'npm install sharp',
        docsUrl: 'https://sharp.pixelplumbing.com/',
        icon: Image,
    },
    {
        id: 'node-pdf-lib',
        runtime: 'nodejs',
        name: 'PDF toolkit',
        summary: 'Create and edit PDF documents from your Node.js app with pdf-lib.',
        category: 'Documents',
        command: 'npm install pdf-lib',
        docsUrl: 'https://pdf-lib.js.org/',
        icon: FileText,
    },
    {
        id: 'node-cheerio',
        runtime: 'nodejs',
        name: 'Cheerio',
        summary: 'Parse and query HTML from Node.js with Cheerio, a fast server-side jQuery-compatible API.',
        category: 'Scraping',
        command: 'npm install cheerio',
        docsUrl: 'https://cheerio.js.org/',
        icon: FileSearch,
    },
    {
        id: 'node-exceljs',
        runtime: 'nodejs',
        name: 'ExcelJS',
        summary: 'Read, create and style Excel spreadsheets from Node.js.',
        category: 'Spreadsheets',
        command: 'npm install exceljs',
        docsUrl: 'https://github.com/exceljs/exceljs',
        icon: Table2,
    },
    {
        id: 'node-archiver',
        runtime: 'nodejs',
        name: 'Archiver',
        summary: 'Create ZIP and other archive streams from Node.js.',
        category: 'Archives',
        command: 'npm install archiver',
        docsUrl: 'https://github.com/archiverjs/node-archiver',
        icon: Archive,
    },
];

const pythonAddons: readonly RuntimeAddon[] = [
    {
        id: 'python-playwright',
        runtime: 'python',
        name: 'Playwright browsers',
        summary: 'Install Playwright with headless Chromium and Firefox for browser automation, testing and scraping.',
        category: 'Firefox + Chromium',
        command: 'python -m pip install playwright && python -m playwright install chromium firefox',
        docsUrl: 'https://playwright.dev/python/docs/intro',
        icon: Globe,
    },
    {
        id: 'python-selenium',
        runtime: 'python',
        name: 'Selenium',
        summary: 'Automate browsers from Python. Pair the package with a browser available inside your container.',
        category: 'Browser automation',
        command: 'python -m pip install selenium',
        docsUrl: 'https://www.selenium.dev/documentation/',
        icon: Bot,
    },
    {
        id: 'python-ffmpeg',
        runtime: 'python',
        name: 'FFmpeg',
        summary:
            'Install imageio-ffmpeg, which bundles a static FFmpeg executable for Python applications and scripts.',
        category: 'Media',
        command: 'python -m pip install imageio-ffmpeg',
        docsUrl: 'https://github.com/imageio/imageio-ffmpeg',
        icon: Clapperboard,
    },
    {
        id: 'python-moviepy',
        runtime: 'python',
        name: 'MoviePy',
        summary: 'Edit and compose videos with Python, including imageio-ffmpeg for encoding.',
        category: 'Video editing',
        command: 'python -m pip install moviepy imageio-ffmpeg',
        docsUrl: 'https://zulko.github.io/moviepy/',
        icon: Film,
    },
    {
        id: 'python-pillow',
        runtime: 'python',
        name: 'Pillow',
        summary: 'Create, crop, convert and optimise images from Python with the Pillow imaging library.',
        category: 'Images',
        command: 'python -m pip install pillow',
        docsUrl: 'https://pillow.readthedocs.io/',
        icon: FileImage,
    },
    {
        id: 'python-opencv',
        runtime: 'python',
        name: 'OpenCV headless',
        summary: 'Analyse images and video frames from Python with OpenCV, without desktop dependencies.',
        category: 'Computer vision',
        command: 'python -m pip install opencv-python-headless',
        docsUrl: 'https://pypi.org/project/opencv-python-headless/',
        icon: Eye,
    },
    {
        id: 'python-pypdf',
        runtime: 'python',
        name: 'pypdf',
        summary: 'Read, merge, split and manage PDF files from Python.',
        category: 'PDF',
        command: 'python -m pip install pypdf',
        docsUrl: 'https://pypdf.readthedocs.io/',
        icon: FileText,
    },
    {
        id: 'python-openpyxl',
        runtime: 'python',
        name: 'openpyxl',
        summary: 'Read and write Excel workbooks from Python.',
        category: 'Spreadsheets',
        command: 'python -m pip install openpyxl',
        docsUrl: 'https://openpyxl.readthedocs.io/',
        icon: Table2,
    },
];

const bunAddons: readonly RuntimeAddon[] = [
    {
        id: 'bun-playwright',
        runtime: 'bun',
        name: 'Playwright browsers',
        summary:
            'Install Playwright with headless Chromium and Firefox for browser automation, testing and scraping in Bun.',
        category: 'Firefox + Chromium',
        command: 'bun add playwright && bunx playwright install chromium firefox',
        docsUrl: 'https://playwright.dev/docs/intro',
        icon: Globe,
    },
    {
        id: 'bun-sharp',
        runtime: 'bun',
        name: 'Sharp',
        summary: 'High-performance image resizing, cropping and format conversion from Bun.',
        category: 'Images',
        command: 'bun add sharp',
        docsUrl: 'https://sharp.pixelplumbing.com/',
        icon: Image,
    },
    {
        id: 'bun-pdf-lib',
        runtime: 'bun',
        name: 'PDF toolkit',
        summary: 'Create and edit PDF documents from your Bun app with pdf-lib.',
        category: 'Documents',
        command: 'bun add pdf-lib',
        docsUrl: 'https://pdf-lib.js.org/',
        icon: FileText,
    },
    {
        id: 'bun-cheerio',
        runtime: 'bun',
        name: 'Cheerio',
        summary: 'Parse and query HTML from Bun with Cheerio, a fast server-side jQuery-compatible API.',
        category: 'Scraping',
        command: 'bun add cheerio',
        docsUrl: 'https://cheerio.js.org/',
        icon: FileSearch,
    },
    {
        id: 'bun-exceljs',
        runtime: 'bun',
        name: 'ExcelJS',
        summary: 'Read, create and style Excel spreadsheets from Bun.',
        category: 'Spreadsheets',
        command: 'bun add exceljs',
        docsUrl: 'https://github.com/exceljs/exceljs',
        icon: Table2,
    },
    {
        id: 'bun-archiver',
        runtime: 'bun',
        name: 'Archiver',
        summary: 'Create ZIP and other archive streams from Bun.',
        category: 'Archives',
        command: 'bun add archiver',
        docsUrl: 'https://github.com/archiverjs/node-archiver',
        icon: Archive,
    },
];

const rubyAddons: readonly RuntimeAddon[] = [
    {
        id: 'ruby-ferrum',
        runtime: 'ruby',
        name: 'Ferrum',
        summary:
            'Drive a headless Chrome or Chromium browser from Ruby. Requires a Chrome/Chromium binary in your server image.',
        category: 'Headless browser',
        command: 'gem install --user-install ferrum',
        docsUrl: 'https://github.com/rubycdp/ferrum',
        icon: AppWindow,
    },
    {
        id: 'ruby-nokogiri',
        runtime: 'ruby',
        name: 'Nokogiri',
        summary: 'Parse and query HTML and XML from Ruby for scraping and data extraction.',
        category: 'Scraping',
        command: 'gem install --user-install nokogiri',
        docsUrl: 'https://www.nokogiri.org/',
        icon: FileSearch,
    },
    {
        id: 'ruby-prawn',
        runtime: 'ruby',
        name: 'Prawn',
        summary: 'Generate PDF documents from Ruby with Prawn.',
        category: 'PDF',
        command: 'gem install --user-install prawn',
        docsUrl: 'https://prawnpdf.org/',
        icon: FileText,
    },
    {
        id: 'ruby-rubyzip',
        runtime: 'ruby',
        name: 'rubyzip',
        summary: 'Read and create ZIP archives from Ruby.',
        category: 'Archives',
        command: 'gem install --user-install rubyzip',
        docsUrl: 'https://github.com/rubyzip/rubyzip',
        icon: Archive,
    },
    {
        id: 'ruby-rqrcode',
        runtime: 'ruby',
        name: 'RQRCode',
        summary: 'Generate QR codes as SVG, PNG or ANSI output from Ruby.',
        category: 'QR codes',
        command: 'gem install --user-install rqrcode',
        docsUrl: 'https://github.com/whomwah/rqrcode',
        icon: QrCode,
    },
];

const phpAddons: readonly RuntimeAddon[] = [
    {
        id: 'php-chrome',
        runtime: 'php',
        name: 'Chrome PHP',
        summary:
            'Control headless Chrome or Chromium from PHP for screenshots, PDFs and scraping. Requires a browser binary in your server image.',
        category: 'Headless browser',
        command: 'composer require chrome-php/chrome',
        docsUrl: 'https://github.com/chrome-php/chrome',
        icon: AppWindow,
    },
    {
        id: 'php-dompdf',
        runtime: 'php',
        name: 'Dompdf',
        summary: 'Generate PDF documents from HTML and CSS in PHP.',
        category: 'PDF',
        command: 'composer require dompdf/dompdf',
        docsUrl: 'https://dompdf.github.io/',
        icon: FileText,
    },
    {
        id: 'php-phpspreadsheet',
        runtime: 'php',
        name: 'PhpSpreadsheet',
        summary: 'Read and write Excel and LibreOffice spreadsheets from PHP.',
        category: 'Spreadsheets',
        command: 'composer require phpoffice/phpspreadsheet',
        docsUrl: 'https://phpspreadsheet.readthedocs.io/',
        icon: Table2,
    },
    {
        id: 'php-phpword',
        runtime: 'php',
        name: 'PhpWord',
        summary: 'Create and edit Word documents from PHP.',
        category: 'Documents',
        command: 'composer require phpoffice/phpword',
        docsUrl: 'https://phpoffice.github.io/PHPWord/',
        icon: FileCode2,
    },
    {
        id: 'php-intervention-image',
        runtime: 'php',
        name: 'Intervention Image',
        summary: 'Resize, crop and convert images from PHP. Requires the GD or Imagick extension.',
        category: 'Images',
        command: 'composer require intervention/image',
        docsUrl: 'https://image.intervention.io/',
        icon: Image,
    },
];

export const RUNTIME_ADDONS: readonly RuntimeAddon[] = [
    ...nodeAddons,
    ...pythonAddons,
    ...bunAddons,
    ...rubyAddons,
    ...phpAddons,
];

export function addonsForFamily(family: RuntimeFamily): readonly RuntimeAddon[] {
    switch (family) {
        case 'nodejs':
            return nodeAddons;
        case 'python':
            return pythonAddons;
        case 'bun':
            return bunAddons;
        case 'ruby':
            return rubyAddons;
        case 'php':
            return phpAddons;
        case 'minecraft':
        case 'java':
        case 'deno':
        case 'go':
        case 'generic':
            return [];
        default:
            return [];
    }
}
