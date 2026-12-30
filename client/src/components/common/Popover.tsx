import { useLayoutEffect, useRef } from "react";

export type PopoverAnchor = { x: number; y: number } | { element: HTMLElement; gap: number };

interface PopoverProps {
    label: string;
    anchor: PopoverAnchor;
    onDismiss: () => void;
    className?: string;
    children: React.ReactNode;
}

export default function Popover({ label, anchor, onDismiss, className = "", children }: PopoverProps): React.JSX.Element {
    const ref = useRef<HTMLDivElement>(null);

    useLayoutEffect(() => {
        const popover = ref.current;
        if (!popover) return;

        const position = (): void => {
            const { width, height } = popover.getBoundingClientRect();
            let left: number;
            let top: number;
            if ("element" in anchor) {
                const rect = anchor.element.getBoundingClientRect();
                left = rect.right - width;
                top = rect.bottom + anchor.gap;
            } else {
                left = anchor.x;
                top = anchor.y;
            }
            popover.style.left = `${Math.max(8, Math.min(left, window.innerWidth - width - 8))}px`;
            popover.style.top = `${Math.max(8, Math.min(top, window.innerHeight - height - 8))}px`;
        };

        popover.showPopover();
        position();
        popover.querySelector<HTMLElement>("input:checked, button:not(:disabled)")?.focus({ preventScroll: true });
        window.addEventListener("resize", position);
        window.addEventListener("scroll", position, true);
        return () => {
            window.removeEventListener("resize", position);
            window.removeEventListener("scroll", position, true);
            popover.hidePopover();
        };
    }, [anchor]);

    return (
        <div
            ref={ref}
            popover="auto"
            role="group"
            aria-label={label}
            className={`gm-popover ${className}`}
            onToggle={(event) => {
                if (event.newState === "closed" && !ref.current?.matches(":popover-open")) onDismiss();
            }}
        >
            {children}
        </div>
    );
}
