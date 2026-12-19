import { useState } from 'react';
import { Copy } from 'lucide-react';
import { type NewNodeDeployKey, useGenerateNewNodeDeployKey } from '@/api/admin/nodes/queries';
import { Dialog } from '@/components/elements/dialog';
import Button from '@/components/elements/Button';
import { NewButton } from '@/components/elements/NewButton';
import CopyOnClick from '@/components/elements/CopyOnClick';
import Icon from '@/components/elements/Icon';

export default function GenerateNodeDeployButton() {
    const [result, setResult] = useState<NewNodeDeployKey | null>(null);
    const generateDeployKey = useGenerateNewNodeDeployKey();

    const generate = () => {
        generateDeployKey.mutate(undefined, {
            onSuccess: setResult,
        });
    };

    return (
        <>
            <Dialog open={result !== null} title='Deploy a new node' onClose={() => setResult(null)}>
                <p className='mb-4 text-sm text-muted-foreground'>
                    Run this one command on your new VPS. It creates a new node in this Panel automatically, installs
                    Docker + Wings, configures the node, adds allocations, and starts Wings.
                </p>
                <div className='relative'>
                    <CopyOnClick text={result?.command ?? ''} showInNotification={false}>
                        <Button.Text
                            type='button'
                            size='xsmall'
                            isSecondary
                            aria-label='Copy new node install command'
                            className='absolute top-2 right-2'
                        >
                            <Icon icon={Copy} className='h-3.5 w-3.5' />
                        </Button.Text>
                    </CopyOnClick>
                    <pre className='rounded-sm border border-border bg-sunken p-4 pr-12 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap text-foreground'>
                        {result?.command}
                    </pre>
                </div>
                <p className='mt-4 text-xs text-muted-foreground'>
                    When the command runs on the new VPS it asks for a node domain or IP. Type a node domain (for
                    example <code>node2.example.com</code>, with DNS pointing to that VPS and port 80/443 reachable) for
                    automatic HTTPS, or just press Enter to use the detected public IPv4 over HTTP. If the Panel uses
                    HTTPS, use a node domain so the browser server console works.
                </p>
                <p className='mt-2 text-xs text-muted-foreground'>
                    The command only needs the generated node deploy key — it already contains this Panel&apos;s address
                    (no <code>--panel-url</code> needed) and nodes, allocations, and locations permissions. Keep it
                    secret.
                </p>
                <div className='mt-6 flex justify-end'>
                    <Button type='button' onClick={() => setResult(null)}>
                        Close
                    </Button>
                </div>
            </Dialog>
            <NewButton
                type='button'
                onClick={generate}
                disabled={generateDeployKey.isPending}
                isLoading={generateDeployKey.isPending}
            >
                Deploy new node
            </NewButton>
        </>
    );
}
