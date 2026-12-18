import { Button, PanelLink } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { TextField } from '../shared/fields';
import AuthCard, { authLinkClass } from './AuthCard';

export default function CheckpointPage({ model, className }: ViewProps<'page.auth.checkpoint'>) {
    const { recovery } = model;

    return (
        <AuthCard
            title="Verify it's you"
            description={
                recovery
                    ? 'Enter one of the recovery codes you saved when you set up two-factor authentication.'
                    : 'Enter the verification code from your authenticator app to continue.'
            }
            submit={model.submit}
            className={className}
        >
            <div>
                <TextField
                    field={model.fields.code}
                    light
                    label={recovery ? 'Recovery Code' : 'Authentication Code'}
                    title={recovery ? 'Recovery Code' : 'Authentication Code'}
                    autoFocus
                />
            </div>
            <div className='mt-6'>
                <Button type='submit' size='xlarge' disabled={!model.canSubmit} isLoading={model.submitting}>
                    Continue
                </Button>
            </div>
            <div className='mt-5 text-center'>
                <button
                    type='button'
                    onClick={model.toggleRecovery}
                    className='inline-flex cursor-pointer appearance-none items-center gap-1.5 border-0 bg-transparent p-0 text-sm font-medium text-primary no-underline transition-colors hover:text-foreground'
                >
                    {recovery ? 'I Have My Device' : "I've Lost My Device"}
                </button>
            </div>
            <div className='mt-4 text-center'>
                <PanelLink destination={model.login} className={authLinkClass}>
                    Back to sign in
                </PanelLink>
            </div>
        </AuthCard>
    );
}
