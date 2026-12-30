import Button from "./Button.js";
import Modal from "./Modal.js";

interface ConfirmModalProps {
    open: boolean;
    title: string;
    message: string;
    confirmLabel?: string;
    cancelLabel?: string;
    danger?: boolean;
    onConfirm: () => void;
    onCancel: () => void;
}

export default function ConfirmModal({
    open,
    title,
    message,
    confirmLabel = "Подтвердить",
    cancelLabel = "Отмена",
    danger = false,
    onConfirm,
    onCancel,
}: ConfirmModalProps): React.JSX.Element {
    return (
        <Modal open={open} onClose={onCancel} title={title}>
            <div className="gm-form">
                <p>{message}</p>
                <div className="gm-form-actions">
                    <Button variant="quiet" autoFocus onClick={onCancel}>{cancelLabel}</Button>
                    <Button variant={danger ? "danger" : "primary"} onClick={onConfirm}>
                        {confirmLabel}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}
