import { ServerContentBlock } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../../shared/PageStatus';

export default function DomainsPage({ model, className }: ViewProps<'page.server.domains'>) {
    return (
        <PageStatus model={model} className={className}>
            <ServerContentBlock title='Custom Domains' className={className}>
                <View name='server.domains' />
            </ServerContentBlock>
        </PageStatus>
    );
}
