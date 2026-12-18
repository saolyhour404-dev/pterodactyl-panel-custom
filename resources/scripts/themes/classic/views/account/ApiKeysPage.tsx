import { PageContentBlock, PageHeading } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../shared/PageStatus';

export default function ApiKeysPage({ model, className }: ViewProps<'page.account.api'>) {
    return (
        <PageStatus model={model} className={className}>
            <PageContentBlock title='Account API' className={className}>
                <PageHeading title='API credentials' description='Create and manage keys for the client API.' />
                <div className='grid grid-cols-1 items-start gap-6 lg:grid-cols-2'>
                    <View name='account.apiKeys.create' className='min-w-0' />
                    <View name='account.apiKeys.list' className='min-w-0 overflow-hidden' />
                </div>
            </PageContentBlock>
        </PageStatus>
    );
}
