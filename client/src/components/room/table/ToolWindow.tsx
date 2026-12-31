import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";

import TableIcon from "./TableIcon.js";

export const sections = {
    draw: "Разметка",
    assets: "Ассеты",
    scenes: "Сцены",
    statuses: "Статусы",
    notes: "Заметки",
    objects: "Объекты и участники",
};
export type Section = keyof typeof sections;

interface Bounds {
    left: number;
    top: number;
    width: number;
    height: number;
}

function clamp(box: Bounds): Bounds {
    const width = Math.min(innerWidth, Math.max(312, box.width));
    const height = Math.min(innerHeight, Math.max(284, box.height));
    return {
        width, height,
        left: Math.max(0, Math.min(innerWidth - width, box.left)),
        top: Math.max(0, Math.min(innerHeight - height, box.top)),
    };
}

function readBounds(key: string): Bounds {
    try {
        const box = JSON.parse(localStorage.getItem(key) ?? "null") as Bounds | null;
        if (box && [box.left, box.top, box.width, box.height].every(Number.isFinite)) return clamp(box);
    } catch { /* Storage can be disabled. */ }
    return clamp({ left: innerWidth - 488, top: innerHeight - 560, width: 456, height: 528 });
}

interface Props {
    storageKey: string;
    section: Section;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    children: ReactNode;
}

export default function ToolWindow({ storageKey, section, open, onOpenChange, children }: Props) {
    const [bounds, setBounds] = useState(() => readBounds(storageKey));
    const drag = useRef<{ x: number; y: number; box: Bounds; resize: boolean } | null>(null);
    const [moving, setMoving] = useState(false);
    const hoverTimer = useRef<number | undefined>(undefined);

    function cancelHover() {
        window.clearTimeout(hoverTimer.current);
    }

    useEffect(() => cancelHover, []);

    useEffect(() => {
        const resize = () => setBounds(open ? clamp : readBounds(storageKey));
        window.addEventListener("resize", resize);
        return () => window.removeEventListener("resize", resize);
    }, [open, storageKey]);

    useEffect(() => {
        if (!moving && open) {
            try { localStorage.setItem(storageKey, JSON.stringify(bounds)); } catch { /* Session only. */ }
        }
    }, [storageKey, moving, open, bounds]);

    function start(event: PointerEvent<HTMLElement>, resize: boolean) {
        if (event.button !== 0 || !event.isPrimary || (event.target as Element).closest("button")) return;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { x: event.clientX, y: event.clientY, box: bounds, resize };
        setMoving(true);
    }

    function move(event: PointerEvent<HTMLElement>) {
        if (!drag.current || !event.isPrimary) return;
        const { box, x, y, resize } = drag.current;
        const dx = event.clientX - x;
        const dy = event.clientY - y;
        setBounds(clamp(resize ? {
            ...box,
            width: Math.min(innerWidth - box.left, box.width + dx),
            height: Math.min(innerHeight - box.top, box.height + dy),
        } : { ...box, left: box.left + dx, top: box.top + dy }));
    }

    return <>
        {!open && <button className="table-dock glass" onPointerEnter={e => {
            if (e.pointerType === "mouse" && !e.buttons) hoverTimer.current = window.setTimeout(() => onOpenChange(true), 220);
        }} onPointerLeave={cancelHover} onPointerDown={cancelHover} onClick={() => onOpenChange(true)}>
            <TableIcon name={section} /><span>{sections[section]}</span><TableIcon name="up" />
        </button>}
        <section hidden={!open} className="table-window" aria-label="Инструменты" style={bounds}
            onPointerMove={move} onLostPointerCapture={() => { drag.current = null; setMoving(false); }}>
            <header onPointerDown={e => start(e, false)}>
                <TableIcon name={section} /><h2>{sections[section]}</h2>
                <button aria-label="Свернуть инструменты" onClick={() => onOpenChange(false)}><TableIcon name="minus" /></button>
            </header>
            <div className="table-content">{children}</div>
            <div className="table-resize" onPointerDown={e => start(e, true)} />
        </section>
    </>;
}
