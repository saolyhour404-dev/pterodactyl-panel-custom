import { useState } from 'react';
import { Copy } from 'lucide-react';
import {
    type DeployToken,
    generateAdminNodeDeployTokenInput,
    useAdminNodeConfiguration,
    useGenerateAdminNodeDeployToken,
} from '@/api/admin/nodes/queries';
import { useNodeDetail } from '@/components/admin/nodes/useNodeDetail';
import TitledGreyBox from '@/components/elements/TitledGreyBox';
import Button from '@/components/elements/Button';
import { Dialog } from '@/components/elements/dialog';
import Spinner from '@/components/elements/Spinner';
import CopyOnClick from '@/components/elements/CopyOnClick';
import Icon from '@/components/elements/Icon';
import { Alert } from '@/components/elements/alert';
import { httpErrorToHuman } from '@/api/http';
import { toYaml } from '@/components/admin/nodes/nodeConfigurationYaml';

type NodeConfigurationQuery = ReturnType<typeof useAdminNodeConfiguration>;

const ConfigurationFile = ({ query }: { query: NodeConfigurationQuery }) => {
    const { data: config, error, isFetching, refetch } = query;

    if (error && !isFetching) {
        return (
            <div className='space-y-4'>
                <Alert type='danger'>{httpErrorToHuman(error)}</Alert>
                <Button.Text type='button' onClick={() => refetch()}>
                    Retry
                </Button.Text>
            </div>
        );
    }

    if (!config) {
        return <Spinner size='large' centered />;
    }

    const yaml = toYaml(config);

    return (
        <div className='overflow-hidden rounded-sm border border-border bg-sunken'>
            <div className='flex items-center justify-between border-b border-border py-1.5 pr-1.5 pl-4 text-xs text-muted-foreground'>
                <span className='font-mono'>config.yml</span>
                <CopyOnClick text={yaml} showInNotification={false}>
                    <Button.Text type='button' size='xsmall' isSecondary aria-label='Copy configuration file'>
                        <Icon icon={Copy} className='h-3.5 w-3.5' />
                    </Button.Text>
                </CopyOnClick>
            </div>
            <pre className='overflow-x-auto px-4 py-3 font-mono text-xs leading-relaxed text-foreground'>{yaml}</pre>
        </div>
    );
};

export default function NodeConfigurationTab() {
    const { node } = useNodeDetail();
    const { attributes } = node;
    const [token, setToken] = useState<DeployToken | null>(null);
    const generateDeployToken = useGenerateAdminNodeDeployToken();

    const query = useAdminNodeConfiguration(attributes.id);

    const generate = () => {
        generateDeployToken.mutate(generateAdminNodeDeployTokenInput(attributes.id), {
            onSuccess: setToken,
        });
    };

    const deploy = token as
        | (DeployToken & {
              name?: string;
              fqdn?: string;
              scheme?: string;
              daemon_port?: number;
              sftp_port?: number;
              daemon_base?: string;
              behind_proxy?: boolean;
              location_id?: number;
          })
        | null;

    const command = deploy
        ? [
              'curl -fsSL https://raw.githubusercontent.com/saolyhour404-dev/pterodactyl-panel-custom/main/install-node.sh | sudo bash -s --',
              `--api-key ${deploy.deploy_key}`,
              `--node-id ${deploy.node}`,
              deploy.name ? `--name "${deploy.name.replace(/"/g, '')}"` : '',
              deploy.fqdn ? `--domain ${deploy.fqdn}` : '',
              deploy.scheme ? `--scheme ${deploy.scheme}` : '',
              deploy.daemon_port ? `--daemon-port ${deploy.daemon_port}` : '',
              deploy.sftp_port ? `--sftp-port ${deploy.sftp_port}` : '',
              deploy.daemon_base ? `--daemon-base ${deploy.daemon_base}` : '',
              deploy.location_id ? `--location ${deploy.location_id}` : '',
              deploy.behind_proxy ? '--behind-proxy' : '',
              deploy.allow_insecure ? '--allow-insecure' : '',
          ]
              .filter(Boolean)
              .join(' ')
        : '';

    return (
        <div className='grid grid-cols-1 lg:grid-cols-3 gap-6'>
            <Dialog open={token !== null} title='Auto-deploy command generated' onClose={() => setToken(null)}>
                <p className='text-sm text-muted-foreground mb-4'>
                    Run the following command on a fresh target VPS to install Docker + Wings, configure this node from
                    the Panel, and start the Wings service. The deploy key already contains this Panel&apos;s address,
                    so no Panel URL is needed.
                </p>
                <div className='relative'>
                    <CopyOnClick text={command} showInNotification={false}>
                        <Button.Text
                            type='button'
                            size='xsmall'
                            isSecondary
                            aria-label='Copy auto-deploy command'
                            className='absolute right-2 top-2'
                        >
                            <Icon icon={Copy} className='h-3.5 w-3.5' />
                        </Button.Text>
                    </CopyOnClick>
                    <pre className='whitespace-pre-wrap break-all rounded-sm border border-border bg-sunken p-4 pr-12 font-mono text-xs leading-relaxed text-foreground'>
                        {command}
                    </pre>
                </div>
            </Dialog>
            <div className='lg:col-span-2'>
                <TitledGreyBox title='Configuration File'>
                    <ConfigurationFile query={query} />
                    <p className='text-xs text-muted-foreground mt-3'>
                        Place this file in your daemon&apos;s root directory (usually <code>/etc/pterodactyl</code>) in
                        a file called <code>config.yml</code>.
                    </p>
                </TitledGreyBox>
            </div>
            <div>
                <TitledGreyBox title='Auto-Deploy'>
                    <p className='text-sm text-muted-foreground mb-4'>
                        Generate a one-command installer for a new VPS that installs Wings and configures this node
                        automatically.
                    </p>
                    <Button
                        color='green'
                        disabled={generateDeployToken.isPending}
                        isLoading={generateDeployToken.isPending}
                        onClick={generate}
                        className='w-full'
                    >
                        Generate Token
                    </Button>
                </TitledGreyBox>
            </div>
        </div>
    );
}
