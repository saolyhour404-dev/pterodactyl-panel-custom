import { Button, Dialog, Form, SpinnerOverlay, useAppForm, type ServerDomainsModel } from '@/sdk';

interface Props {
    model: ServerDomainsModel;
    open: boolean;
    onClose: () => void;
}

export default function AddDomainDialog({ model, open, onClose }: Props) {
    const form = useAppForm({
        defaultValues: { domain: '' },
        onSubmit: async ({ value }) => {
            if (await model.actions.create(value)) {
                onClose();
            }
        },
    });

    return (
        <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
                <Dialog
                    open={open}
                    title='Add custom domain'
                    preventExternalClose={submitting}
                    hideCloseIcon={submitting}
                    onClose={onClose}
                >
                    <SpinnerOverlay visible={submitting} />
                    <Form form={form} className='m-0'>
                        <form.AppField
                            name='domain'
                            validators={{ onChange: ({ value }) => model.validateDomain(value) }}
                        >
                            {(field) => (
                                <field.TextField
                                    label='Domain'
                                    placeholder='app.example.com'
                                    autoComplete='off'
                                    spellCheck={false}
                                    description='The hostname to point at this server. Do not include http://, a port, or a path.'
                                />
                            )}
                        </form.AppField>
                        <div className='mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
                            <Button type='button' isSecondary disabled={submitting} onClick={onClose}>
                                Cancel
                            </Button>
                            <form.AppForm>
                                <form.SubmitButton>Add domain</form.SubmitButton>
                            </form.AppForm>
                        </div>
                    </Form>
                </Dialog>
            )}
        </form.Subscribe>
    );
}
