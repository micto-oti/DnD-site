import { useId, useLayoutEffect, useRef } from "react";

import "./Modal.css";

interface ModalProps {
    open: boolean;
    onClose: () => void;
    title?: string;
    children: React.ReactNode;
    size?: "default" | "compact" | "large" | "wide";
    closeButton?: boolean;
    className?: string;
    ariaLabel?: string;
}

export default function Modal({ open, onClose, title, children, size = "default", ariaLabel, closeButton = false, className = "" }: ModalProps): React.JSX.Element | null {
    const titleId = useId();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const startedOnBackdrop = useRef(false);

    useLayoutEffect(() => {
        const dialog = dialogRef.current;

        if (!open || !dialog) {
            return;
        }

        const trigger = document.activeElement;
        dialog.showModal();

        return () => {
            dialog.close();
            // React can remove the focused dialog while handling the dismiss event.
            queueMicrotask(() => {
                if (trigger instanceof HTMLElement && trigger.isConnected && document.activeElement === document.body) {
                    trigger.focus({ preventScroll: true });
                }
            });
        };
    }, [open]);

    if (!open) {
        return null;
    }

    return (
        <dialog
            ref={dialogRef}
            className={`gm-dialog gm-dialog--${size} ${className}`}
            aria-label={title ? undefined : ariaLabel}
            aria-labelledby={title ? titleId : undefined}
            onCancel={(event) => {
                event.preventDefault();
                event.stopPropagation();
                onClose();
            }}
            onKeyDown={(event) => event.stopPropagation()}
            onPointerDown={(event) => {
                startedOnBackdrop.current = event.target === event.currentTarget;
                event.stopPropagation();
            }}
            onClick={(event) => {
                event.stopPropagation();
                if (event.target === event.currentTarget && startedOnBackdrop.current) {
                    onClose();
                }
                startedOnBackdrop.current = false;
            }}
        >
            <div className="gm-dialog-content">
                {closeButton && <button type="button" className="gm-dialog-close" onClick={onClose} aria-label="Закрыть">
                    <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" aria-hidden="true">
                        <path d="m4 4 10 10M14 4 4 14" />
                    </svg>
                </button>}
                {title && <h2 id={titleId} className="gm-dialog-title">{title}</h2>}
                {children}
            </div>
        </dialog>
    );
}
