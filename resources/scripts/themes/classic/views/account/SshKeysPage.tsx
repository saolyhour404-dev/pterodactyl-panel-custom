import { PageContentBlock, PageHeading } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../shared/PageStatus';

export default function SshKeysPage({ model, className }: ViewProps<'page.account.ssh'>) {
    return (
        <PageStatus model={model} className={className}>
            <PageContentBlock title='SSH Keys' className={className}>
                <PageHeading title='SSH keys' description='Add and manage public keys for secure terminal access.' />
                <div className='grid grid-cols-1 items-start gap-6 lg:grid-cols-2'>
                    <View name='account.sshKeys.create' className='min-w-0' />
                    <View name='account.sshKeys.list' className='min-w-0 overflow-hidden' />
                </div>
            </PageContentBlock>
        </PageStatus>
    );
}
