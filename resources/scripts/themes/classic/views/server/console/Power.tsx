import { Play, PowerOff, RotateCcw, Square } from 'lucide-react';
import { Button, Dialog, Icon } from '@/sdk';
import { Slot, type ViewProps } from '@/sdk/theme';

export default function Power({ model, className }: ViewProps<'server.power'>) {
    const { permissions, enabled, actions } = model;

    return (
        <div className={className}>
            <Slot name='server.console.power.before' data={model.server} />
            {(permissions.start || permissions.stop || permissions.restart) && (
                <div className='flex flex-wrap items-center gap-2 sm:justify-end'>
                    {permissions.start && (
                        <Button className='flex-1 sm:flex-none' disabled={!enabled.start} onClick={actions.start}>
                            <Icon icon={Play} aria-hidden className='size-4' />
                            Start
                        </Button>
                    )}
                    {permissions.restart && (
                        <Button.Text
                            className='flex-1 sm:flex-none'
                            disabled={!enabled.restart}
                            onClick={actions.restart}
                        >
                            <Icon icon={RotateCcw} aria-hidden className='size-4' />
                            Restart
                        </Button.Text>
                    )}
                    {permissions.stop &&
                        (model.killable ? (
                            <Dialog.ConfirmTrigger
                                key='killable'
                                hideCloseIcon
                                title='Forcibly Stop Process'
                                confirm='Continue'
                                trigger={({ onClick }) => (
                                    <Button.Danger
                                        isSecondary
                                        className='flex-1 sm:flex-none'
                                        disabled={!enabled.kill}
                                        onClick={onClick}
                                    >
                                        <Icon icon={PowerOff} aria-hidden className='size-4' />
                                        Kill
                                    </Button.Danger>
                                )}
                                onConfirmed={(_event, close) => {
                                    close();
                                    actions.kill();
                                }}
                            >
                                Forcibly stopping a server can lead to data corruption.
                            </Dialog.ConfirmTrigger>
                        ) : (
                            <Button.Danger
                                key='stoppable'
                                isSecondary
                                className='flex-1 sm:flex-none'
                                disabled={!enabled.stop}
                                onClick={actions.stop}
                            >
                                <Icon icon={Square} aria-hidden className='size-4' />
                                Stop
                            </Button.Danger>
                        ))}
                </div>
            )}
            <Slot name='server.console.power.after' data={model.server} />
        </div>
    );
}
