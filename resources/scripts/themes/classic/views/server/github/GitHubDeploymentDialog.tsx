import { Button, Dialog, Form, SpinnerOverlay, useAppForm } from '@/sdk';
import type { GitHubDeployment, ServerGitHubModel } from '@/sdk';

interface Props {
    model: ServerGitHubModel;
    /** The deployment being edited; omitted when connecting a new repository. */
    deployment?: GitHubDeployment;
    open: boolean;
    onClose: () => void;
}

export default function GitHubDeploymentDialog({ model, deployment, open, onClose }: Props) {
    const editing = deployment !== undefined;
    const form = useAppForm({
        defaultValues: model.values(deployment),
        onSubmit: async ({ value }) => {
            const saved = editing
                ? await model.actions.update(deployment.id, value)
                : await model.actions.create(value);

            if (saved) {
                onClose();
            }
        },
    });

    return (
        <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
                <Dialog
                    open={open}
                    title={editing ? 'Edit GitHub deployment' : 'Connect GitHub repository'}
                    preventExternalClose={submitting}
                    hideCloseIcon={submitting}
                    onClose={onClose}
                >
                    <SpinnerOverlay visible={submitting} />
                    <Form form={form} className='m-0'>
                        <form.AppField
                            name='repository'
                            validators={{ onChange: ({ value }) => model.validate.repository(value) }}
                        >
                            {(field) => (
                                <field.TextField
                                    label='GitHub repository'
                                    placeholder='owner/repository'
                                    description='Use owner/repository or the full https://github.com/owner/repository URL.'
                                />
                            )}
                        </form.AppField>
                        <div className='mt-6 grid gap-4 sm:grid-cols-2'>
                            <form.AppField
                                name='branch'
                                validators={{ onChange: ({ value }) => model.validate.branch(value) }}
                            >
                                {(field) => (
                                    <field.TextField
                                        label='Branch'
                                        placeholder='main'
                                        description={
                                            editing
                                                ? 'Leave blank to keep the current branch.'
                                                : 'Leave blank to use the repository default branch.'
                                        }
                                    />
                                )}
                            </form.AppField>
                            <form.AppField
                                name='targetPath'
                                validators={{ onChange: ({ value }) => model.validate.targetPath(value) }}
                            >
                                {(field) => (
                                    <field.TextField
                                        label='Target folder'
                                        placeholder='(server root)'
                                        description='Folder inside the server to deploy into. Leave blank for the server root.'
                                    />
                                )}
                            </form.AppField>
                        </div>
                        <div className='mt-6'>
                            <form.AppField name='token'>
                                {(field) => (
                                    <field.TextField
                                        type='password'
                                        autoComplete='off'
                                        spellCheck={false}
                                        label={
                                            editing && deployment.hasToken
                                                ? 'Replace GitHub token'
                                                : 'GitHub access token (optional)'
                                        }
                                        description={
                                            editing && deployment.hasToken
                                                ? 'A token is already saved. Leave blank to keep it. Fine-grained tokens need Contents: read and Webhooks: read and write.'
                                                : 'Public repositories work without a token. Private repositories and automatic webhook setup need a token with repository contents and webhook access.'
                                        }
                                    />
                                )}
                            </form.AppField>
                            {editing && deployment.hasToken && (
                                <form.Subscribe selector={(state) => state.values.token.trim() === ''}>
                                    {(empty) =>
                                        empty ? (
                                            <div className='mt-4 rounded-sm border border-border bg-card p-4 shadow-inner'>
                                                <form.AppField name='removeToken'>
                                                    {(field) => (
                                                        <field.SwitchField
                                                            label='Remove saved token'
                                                            description='Delete the stored token. You will need to configure the webhook manually.'
                                                        />
                                                    )}
                                                </form.AppField>
                                            </div>
                                        ) : null
                                    }
                                </form.Subscribe>
                            )}
                        </div>
                        <div className='mt-6 space-y-4 rounded-sm border border-border bg-card p-4 shadow-inner'>
                            <form.AppField name='autoDeploy'>
                                {(field) => (
                                    <field.SwitchField
                                        label='Deploy on push'
                                        description='Copy the latest commit to this server whenever it is pushed to the branch.'
                                    />
                                )}
                            </form.AppField>
                            <form.AppField name='autoRestart'>
                                {(field) => (
                                    <field.SwitchField
                                        label='Restart after deploy'
                                        description='Restart the server once the deployed files have been extracted.'
                                    />
                                )}
                            </form.AppField>
                            {!editing && (
                                <form.AppField name='deployNow'>
                                    {(field) => (
                                        <field.SwitchField
                                            label='Deploy now'
                                            description='Queue a deployment as soon as the repository is connected.'
                                        />
                                    )}
                                </form.AppField>
                            )}
                        </div>
                        <div className='mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end'>
                            <Button type='button' isSecondary disabled={submitting} onClick={onClose}>
                                Cancel
                            </Button>
                            <form.AppForm>
                                <form.SubmitButton>{editing ? 'Save changes' : 'Connect repository'}</form.SubmitButton>
                            </form.AppForm>
                        </div>
                    </Form>
                </Dialog>
            )}
        </form.Subscribe>
    );
}
