import { Button, Dialog, Form, SpinnerOverlay, useAppForm, type ServerDomainsModel } from '@/sdk';

interface Props {
    model: ServerDomainsModel;
    domainId: number;
    domain: string;
    open: boolean;
    onClose: () => void;
}

const methods = [
    { value: 'http', label: 'HTTP-01 (web server)' },
    { value: 'cloudflare', label: 'DNS-01 (Cloudflare)' },
];

export default function IssueCertificateDialog({ model, domainId, domain, open, onClose }: Props) {
    const form = useAppForm({
        defaultValues: { method: 'http' as 'http' | 'cloudflare', dnsToken: '' },
        onSubmit: async ({ value }) => {
            if (await model.actions.issueCertificate(domainId, value)) {
                onClose();
            }
        },
    });

    return (
        <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
                <Dialog
                    open={open}
                    title='Issue SSL certificate'
                    description={`Request a free Let's Encrypt certificate for ${domain}.`}
                    preventExternalClose={submitting}
                    hideCloseIcon={submitting}
                    onClose={onClose}
                >
                    <SpinnerOverlay visible={submitting} />
                    <Form form={form} className='m-0'>
                        <form.AppField name='method'>
                            {(field) => (
                                <field.SelectField
                                    label='Validation method'
                                    options={methods}
                                    description='HTTP-01 needs the domain to resolve to this Panel on port 80. DNS-01 creates a temporary TXT record through the Cloudflare API.'
                                />
                            )}
                        </form.AppField>
                        <form.Subscribe selector={(state) => state.values.method === 'cloudflare'}>
                            {(cloudflare) =>
                                cloudflare ? (
                                    <div className='mt-4'>
                                        <form.AppField
                                            name='dnsToken'
                                            validators={{
                                                onChange: ({ value }) =>
                                                    value.trim() === ''
                                                        ? 'A Cloudflare API token is required.'
                                                        : undefined,
                                                onSubmit: ({ value }) =>
                                                    value.trim() === ''
                                                        ? 'A Cloudflare API token is required.'
                                                        : undefined,
                                            }}
                                        >
                                            {(field) => (
                                                <field.TextField
                                                    type='password'
                                                    autoComplete='off'
                                                    spellCheck={false}
                                                    label='Cloudflare API token'
                                                    description='Use an API token with Zone: DNS: Edit permission for the domain zone. The token is only used for this request and is not saved.'
                                                />
                                            )}
                                        </form.AppField>
                                    </div>
                                ) : null
                            }
                        </form.Subscribe>
                        <div className='mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
                            <Button type='button' isSecondary disabled={submitting} onClick={onClose}>
                                Cancel
                            </Button>
                            <form.AppForm>
                                <form.SubmitButton>Issue certificate</form.SubmitButton>
                            </form.AppForm>
                        </div>
                    </Form>
                </Dialog>
            )}
        </form.Subscribe>
    );
}
