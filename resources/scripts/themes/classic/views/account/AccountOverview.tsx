import { Alert, PageContentBlock, PageHeading } from '@/sdk';
import { Slot, View, type ViewProps } from '@/sdk/theme';

export default function AccountOverview({ model, className }: ViewProps<'page.account.overview'>) {
    return (
        <PageContentBlock title='Account Overview' className={className}>
            <PageHeading title='Account' description='Manage your profile, credentials, and account security.' />
            {model.twoFactorRequired && (
                <Alert title='2-Factor Required' type='danger'>
                    Your account must have two-factor authentication enabled in order to continue.
                </Alert>
            )}
            <Slot name='account.overview.before' />
            <div className='mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3'>
                <View name='account.password' />
                <View name='account.email' />
                <View name='account.twoFactor' />
            </div>
            {model.userAvatarsEnabled && (
                <div className='mb-8 grid grid-cols-1 gap-6 lg:grid-cols-2 xl:grid-cols-3'>
                    <View name='account.avatar' />
                </div>
            )}
            <Slot name='account.overview.after' />
        </PageContentBlock>
    );
}
