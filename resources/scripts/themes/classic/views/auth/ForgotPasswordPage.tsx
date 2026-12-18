import { Button, PanelLink } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { TextField } from '../shared/fields';
import AuthCard, { authLinkClass } from './AuthCard';

export default function ForgotPasswordPage({ model, className }: ViewProps<'page.auth.password'>) {
    const { Captcha } = model;

    return (
        <AuthCard
            title='Reset your password'
            description='Enter the email address linked to your account and we will send you reset instructions.'
            submit={model.submit}
            className={className}
        >
            <TextField field={model.fields.email} light label='Email' />
            <div className='mt-6'>
                <Button type='submit' size='xlarge' disabled={!model.canSubmit} isLoading={model.submitting}>
                    Send Email
                </Button>
            </div>
            {Captcha && <Captcha />}
            <div className='mt-5 text-center'>
                <PanelLink destination={model.login} className={authLinkClass}>
                    Back to sign in
                </PanelLink>
            </div>
        </AuthCard>
    );
}
