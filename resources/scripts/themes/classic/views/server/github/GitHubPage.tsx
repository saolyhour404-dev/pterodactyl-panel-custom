import { ServerContentBlock } from '@/sdk';
import { View, type ViewProps } from '@/sdk/theme';
import PageStatus from '../../shared/PageStatus';

export default function GitHubPage({ model, className }: ViewProps<'page.server.github'>) {
    return (
        <PageStatus model={model} className={className}>
            <ServerContentBlock title='GitHub' className={className}>
                <View name='server.github' />
            </ServerContentBlock>
        </PageStatus>
    );
}
