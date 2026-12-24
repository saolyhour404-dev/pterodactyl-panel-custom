import { Button, Dialog, Form, SpinnerOverlay, useAppForm, type ServerDomainsModel } from '@/sdk';

interface Props {
    model: ServerDomainsModel;
    domainId: number;
    domain: string;
    open: boolean;
    onClose: () => void;
}

export default function ImportCertificateDialog({ model, domainId, domain, open, onClose }: Props) {
    const form = useAppForm({
        defaultValues: { certificate: '', privateKey: '' },
        onSubmit: async ({ value }) => {
            if (await model.actions.importCertificate(domainId, value)) {
                onClose();
            }
        },
    });

    return (
        <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
                <Dialog
                    open={open}
                    title='Import SSL certificate'
                    description={`Install an existing certificate and private key for ${domain}.`}
                    preventExternalClose={submitting}
                    hideCloseIcon={submitting}
                    onClose={onClose}
                >
                    <SpinnerOverlay visible={submitting} />
                    <Form form={form} className='m-0'>
                        <form.AppField
                            name='certificate'
                            validators={{
                                onChange: ({ value }) =>
                                    value.trim() === '' ? 'A PEM encoded certificate is required.' : undefined,
                                onSubmit: ({ value }) =>
                                    value.trim() === '' ? 'A PEM encoded certificate is required.' : undefined,
                            }}
                        >
                            {(field) => (
                                <field.TextAreaField
                                    label='Certificate (PEM)'
                                    rows={6}
                                    placeholder='-----BEGIN CERTIFICATE-----'
                                    spellCheck={false}
                                    autoComplete='off'
                                    className='font-mono text-xs'
                                    description='Paste the certificate or full chain. The first certificate must match the private key and cover this domain.'
                                />
                            )}
                        </form.AppField>
                        <div className='mt-4'>
                            <form.AppField
                                name='privateKey'
                                validators={{
                                    onChange: ({ value }) =>
                                        value.trim() === '' ? 'A PEM encoded private key is required.' : undefined,
                                    onSubmit: ({ value }) =>
                                        value.trim() === '' ? 'A PEM encoded private key is required.' : undefined,
                                }}
                            >
                                {(field) => (
                                    <field.TextAreaField
                                        label='Private key (PEM)'
                                        rows={6}
                                        placeholder='-----BEGIN PRIVATE KEY-----'
                                        spellCheck={false}
                                        autoComplete='off'
                                        className='font-mono text-xs'
                                        description='Paste the unencrypted private key that belongs to the certificate.'
                                    />
                                )}
                            </form.AppField>
                        </div>
                        <div className='mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
                            <Button type='button' isSecondary disabled={submitting} onClick={onClose}>
                                Cancel
                            </Button>
                            <form.AppForm>
                                <form.SubmitButton>Import certificate</form.SubmitButton>
                            </form.AppForm>
                        </div>
                    </Form>
                </Dialog>
            )}
        </form.Subscribe>
    );
}
