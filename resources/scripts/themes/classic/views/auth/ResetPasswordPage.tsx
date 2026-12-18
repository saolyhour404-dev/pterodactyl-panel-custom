import { Button, Input, Label, PanelLink } from '@/sdk';
import type { ViewProps } from '@/sdk/theme';
import { TextField } from '../shared/fields';
import AuthCard, { authLinkClass } from './AuthCard';

export default function ResetPasswordPage({ model, className }: ViewProps<'page.auth.passwordReset'>) {
    const { fields, Captcha } = model;

    return (
        <AuthCard
            title='Create a new password'
            description='Choose a strong password you have not used before.'
            submit={model.submit}
            className={className}
        >
            <div>
                <Label htmlFor='password-reset-email' isLight>
                    Email
                </Label>
                <Input id='password-reset-email' value={model.email} $isLight disabled />
            </div>
            <div className='mt-4'>
                <TextField
                    field={fields.password}
                    light
                    label='New Password'
                    description='Use at least 8 characters.'
                />
            </div>
            <div className='mt-4'>
                <TextField field={fields.passwordConfirmation} light label='Confirm New Password' />
            </div>
            <div className='mt-6'>
                <Button type='submit' size='xlarge' disabled={!model.canSubmit} isLoading={model.submitting}>
                    Reset Password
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
