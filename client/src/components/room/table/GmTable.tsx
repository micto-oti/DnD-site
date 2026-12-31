import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import type { Room, Scene } from "@gm-table/shared";

import AssetPanel from "../assets/AssetPanel.js";
import StatusLibrary from "../assets/StatusLibrary.js";
import SidePanel from "../sidebar/SidePanel.js";
import ClearDrawingsButton from "../toolbar/ClearDrawingsButton.js";
import ToolSettings from "../toolbar/ToolSettings.js";

import MarkupButtons from "./MarkupButtons.js";
import RadialMenu from "./RadialMenu.js";
import RoomNotes from "./RoomNotes.js";
import TableAudio from "./TableAudio.js";
import TableIcon from "./TableIcon.js";
import ToolWindow, { type Section } from "./ToolWindow.js";

import { useUiStore } from "@/store/ui.store.js";
import "./GmTable.css";

interface Props {
    room: Room;
    scenes: Scene[];
    activeSceneId: string | null;
    onActivate: (sceneId: string) => void;
    onCreateClick: () => void;
    onContextMenu: (scene: Scene, x: number, y: number) => void;
    onRecenter: () => void;
}

type Popup = "room" | "audio" | "scenes" | { x: number; y: number } | null;

function fanPosition(x: number, y: number) {
    return { x: Math.max(160, Math.min(innerWidth - 160, x)), y: Math.max(160, Math.min(innerHeight, y)) };
}

export default function GmTable({ room, scenes, activeSceneId, onActivate, onCreateClick, onContextMenu, onRecenter }: Props) {
    const navigate = useNavigate();
    const [popup, setPopup] = useState<Popup>(null);
    const [section, setSection] = useState<Section>("assets");
    const [open, setOpen] = useState(false);
    const [invite, setInvite] = useState(false);
    const cursor = useRef({ x: innerWidth / 2, y: innerHeight });
    const category = useUiStore(s => s.activeCategory);
    const current = scenes.findIndex(s => s.id === activeSceneId);
    const prefix = "gm-table:" + room.gmId + ":" + room.id;
    const link = location.origin + "/lobby?" + new URLSearchParams({ join: room.shortId });

    useEffect(() => {
        let pressed = false;
        function track(e: PointerEvent) {
            pressed = Boolean(e.buttons);
            cursor.current = { x: e.clientX, y: e.clientY };
        }
        function outside(e: PointerEvent) {
            pressed = true;
            if (!(e.target instanceof Element) || !e.target.closest(".table-popup-host, .table-radial")) setPopup(null);
        }
        function key(e: KeyboardEvent) {
            if (pressed || e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey
                || (document.querySelector("dialog:modal") !== null)
                || document.querySelector("[role=menu], .table-resize:active, .table-window header:active")
                || (e.target instanceof HTMLElement && (e.target.isContentEditable || e.target.closest("input,textarea,select")))) return;
            if (e.code === "KeyQ") {
                e.preventDefault();
                setPopup(p => p && typeof p === "object" ? null : fanPosition(cursor.current.x, cursor.current.y));
            } else if (e.key === "Escape") {
                if (!popup) useUiStore.getState().resetTool();
                setPopup(null);
            }
        }
        const resize = () => setPopup(p => typeof p === "object" ? null : p);
        window.addEventListener("pointermove", track);
        window.addEventListener("pointerup", track);
        window.addEventListener("pointercancel", track);
        window.addEventListener("pointerdown", outside);
        window.addEventListener("keydown", key);
        window.addEventListener("resize", resize);
        return () => {
            window.removeEventListener("pointermove", track);
            window.removeEventListener("pointerup", track);
            window.removeEventListener("pointercancel", track);
            window.removeEventListener("pointerdown", outside);
            window.removeEventListener("keydown", key);
            window.removeEventListener("resize", resize);
        };
    }, [popup]);

    function show(section: Section) {
        setPopup(null);
        setSection(section);
        setOpen(true);
    }

    function step(delta: number) {
        setPopup(null);
        const scene = scenes[((current < 0 && delta < 0 ? 0 : current) + delta + scenes.length) % scenes.length];
        if (scene) onActivate(scene.id);
    }

    const sceneList = <div className="table-scene-list">
        {scenes.map(scene => <button key={scene.id} aria-pressed={scene.id === activeSceneId}
            onClick={() => { setPopup(null); onActivate(scene.id); }}
            onContextMenu={e => { e.preventDefault(); setPopup(null); onContextMenu(scene, e.clientX, e.clientY); }}>
            {scene.backgroundUrl ? <img src={(import.meta.env.VITE_API_URL ?? "") + scene.backgroundUrl} alt="" /> : <TableIcon name="scenes" />}
            <span>{scene.name}</span>
        </button>)}
        <button onClick={() => { setPopup(null); onCreateClick(); }}><TableIcon name="plus" /> Создать сцену</button>
    </div>;

    return <div className="gm-table">
        <div className="table-switch table-popup-host">
            <div className="glass">
                <button aria-label="Предыдущая сцена" disabled={!scenes.length || (current >= 0 && scenes.length === 1)} onClick={() => step(-1)}><TableIcon name="prev" /></button>
                <button aria-label="Список сцен" aria-expanded={popup === "scenes"} onClick={() => setPopup(popup === "scenes" ? null : "scenes")}>
                    <span>{scenes[current]?.name ?? "Сцены"}</span>
                </button>
                <button aria-label="Следующая сцена" disabled={!scenes.length || (current >= 0 && scenes.length === 1)} onClick={() => step(1)}><TableIcon name="next" /></button>
            </div>
            {popup === "scenes" && <div className="glass table-pop">{sceneList}</div>}
        </div>
        <div className="table-actions table-popup-host">
            <TableAudio expanded={popup === "audio"} toggle={() => setPopup(popup === "audio" ? null : "audio")} />
            <button className="glass" aria-label="Меню комнаты" aria-expanded={popup === "room"}
                onClick={() => { setInvite(false); setPopup(popup === "room" ? null : "room"); }}><TableIcon name="more" /></button>
            {popup === "room" && <div className="glass table-pop table-room-menu">
                <strong>{room.name}</strong>
                <button onClick={() => setInvite(!invite)}>Пригласить игроков</button>
                {invite && <label>ID {room.shortId}<input autoFocus readOnly aria-label="Ссылка-приглашение" value={link}
                    onFocus={e => e.currentTarget.select()} onClick={e => e.currentTarget.select()} /></label>}
                <button onClick={() => { setPopup(null); onRecenter(); }}>Вернуть всех в центр</button>
                <button onClick={() => void navigate("/lobby")}>Выйти в лобби</button>
            </div>}
        </div>
        <div className="table-left">
            <div className="glass table-pen">
                <MarkupButtons onActivate={key => { if (key !== "eraser") show("draw"); }} />
            </div>
            <button className="glass" aria-label="Объекты и участники" onClick={() => show("objects")}><TableIcon name="objects" /></button>
        </div>
        <ToolWindow storageKey={prefix + ":window"} section={section} open={open} onOpenChange={setOpen}>
            <div hidden={section !== "assets"}><AssetPanel roomId={room.id} /></div>
            <div hidden={section !== "statuses"}><StatusLibrary roomId={room.id} /></div>
            <div hidden={section !== "notes"}><RoomNotes storageKey={prefix + ":notes"} /></div>
            {section === "objects" && <SidePanel embedded />}
            {section === "scenes" && sceneList}
            {section === "draw" && <div className="table-draw">
                <div className="table-draw-row">
                    <ClearDrawingsButton isGm roomId={room.id} myUserId={room.gmId} />
                    <MarkupButtons />
                </div>
                {category && <ToolSettings category={category} embedded />}
            </div>}
        </ToolWindow>
        <RadialMenu anchor={typeof popup === "object" ? popup : null} active={open ? section : null}
            onToggle={() => setPopup(popup && typeof popup === "object" ? null : fanPosition(innerWidth / 2, innerHeight))}
            onSelect={show} />
    </div>;
}
