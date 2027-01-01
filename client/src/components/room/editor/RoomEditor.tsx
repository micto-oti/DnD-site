import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";

import { DEFAULT_SCENE_WIDTH as W, DEFAULT_SCENE_HEIGHT as H, type Room, type Scene, type Token } from "@gm-table/shared";

import TableIcon from "../table/TableIcon.js";

import { change, preview, type Drafts, type Field } from "./draft.js";
import EditorMap from "./EditorMap.js";
import ObjectPanel from "./ObjectPanel.js";

import { apiFetch } from "@/api/client.js";
import Button from "@/components/common/Button.js";
import ConfirmModal from "@/components/common/ConfirmModal.js";
import Input from "@/components/common/Input.js";
import Modal from "@/components/common/Modal.js";
import Popover from "@/components/common/Popover.js";
import { useRoomStore } from "@/store/room.store.js";
import "./RoomEditor.css";

interface Props {
    room: Room;
    tokens: Token[];
    scenes: Scene[];
    activeSceneId: string | null;
    onCreateScene: () => void;
    onSceneMenu: (scene: Scene, x: number, y: number) => void;
    onTokenMenu: (id: string, x: number, y: number) => void;
}

export default function RoomEditor({ room, tokens, scenes, activeSceneId, onCreateScene, onSceneMenu, onTokenMenu }: Props) {
    const navigate = useNavigate();
    const [sceneId, setSceneId] = useState(activeSceneId);
    const [anchor, setAnchor] = useState<HTMLElement>();
    const [selectedId, select] = useState<string>();
    const [drafts, setDrafts] = useState<Drafts>({});
    const [busy, setBusy] = useState(false);
    const [adding, setAdding] = useState(false);
    const [leaving, setLeaving] = useState(false);
    const [error, setError] = useState("");
    const scene = scenes.find(s => s.id === sceneId) ?? scenes[0];
    const views = tokens.map(token => preview(token, drafts[token.id], W, H));
    const objects = views.map(v => v.token);
    const selected = objects.find(t => t.id === selectedId);
    const dirty = views.some(v => v.error || Object.keys(v.patch).length > 0);

    useEffect(() => {
        if (!dirty) return;
        const warn = (event: BeforeUnloadEvent) => event.preventDefault();
        window.addEventListener("beforeunload", warn);
        return () => window.removeEventListener("beforeunload", warn);
    }, [dirty]);

    function edit(id: string, fields: Partial<Record<Field, string>>) {
        const original = tokens.find(t => t.id === id);
        if (!original || busy) return;
        setError("");
        setDrafts(current => ({ ...current, [id]: change(current[id], original, fields) }));
    }

    function discard(id: string) {
        setDrafts(current => {
            const next = { ...current };
            delete next[id];
            return next;
        });
        setError("");
    }

    async function save() {
        if (busy) return;
        const invalid = views.find(v => v.error);
        if (invalid) {
            select(invalid.token.id);
            setError(invalid.token.name + " — " + invalid.error);
            return;
        }
        setBusy(true);
        setError("");
        try {
            for (const [id, draft] of Object.entries(drafts)) {
                if (useRoomStore.getState().room?.id !== room.id) return;
                const current = useRoomStore.getState().tokens.find(t => t.id === id);
                if (!current) { discard(id); continue; }
                const { patch, error } = preview(current, draft, W, H);
                if (error) throw new Error(error);
                if (Object.keys(patch).length) {
                    const updated = await apiFetch<Token>("/api/tokens/" + id, {
                        method: "PATCH", body: JSON.stringify(patch),
                    });
                    // A newer socket event can arrive before the HTTP response.
                    const store = useRoomStore.getState();
                    if (store.tokens.find(t => t.id === id) === current) store.updateToken(updated);
                }
                discard(id);
            }
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось сохранить изменения");
        } finally {
            setBusy(false);
        }
    }

    async function create(name: string) {
        if (!name || busy) return;
        setBusy(true);
        setError("");
        try {
            const token = await apiFetch<Token>("/api/rooms/" + room.id + "/tokens", {
                method: "POST", body: JSON.stringify({ name }),
            });
            const store = useRoomStore.getState();
            if (store.room?.id !== room.id) return;
            store.addToken(token);
            select(token.id);
            setAdding(false);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось добавить объект");
        } finally {
            setBusy(false);
        }
    }

    function step(delta: number) {
        if (scene) setSceneId(scenes[(scenes.indexOf(scene) + delta + scenes.length) % scenes.length]?.id ?? scene.id);
    }

    return <div className="room-editor">
        <header>
            <div className="editor-room">
                <button className="editor-back" disabled={busy} onClick={() => dirty ? setLeaving(true) : void navigate("/lobby")}>
                    <TableIcon name="prev" /> Редактор
                </button>
                <h1>{room.name}</h1>
            </div>
            <div className="editor-switch">
                <button aria-label="Предыдущая сцена" disabled={scenes.length < 2} onClick={() => step(-1)}><TableIcon name="prev" /></button>
                <button aria-label="Список сцен" aria-expanded={Boolean(anchor)}
                    onClick={e => setAnchor(anchor ? undefined : e.currentTarget)}
                    onContextMenu={e => { e.preventDefault(); if (scene) onSceneMenu(scene, e.clientX, e.clientY); }}>
                    {scene?.name ?? "Сцены"}
                </button>
                <button aria-label="Следующая сцена" disabled={scenes.length < 2} onClick={() => step(1)}><TableIcon name="next" /></button>
            </div>
            <Button variant="primary" disabled={busy || !dirty} onClick={() => void save()}>Сохранить</Button>
        </header>
        {anchor && <Popover label="Сцены" className="editor-scenes" anchor={{ element: anchor.parentElement ?? anchor, gap: 8 }} onDismiss={() => setAnchor(undefined)}>
            {scenes.map(item => <button key={item.id} aria-pressed={scene?.id === item.id}
                onClick={() => { setSceneId(item.id); setAnchor(undefined); }}
                onContextMenu={e => { e.preventDefault(); setAnchor(undefined); onSceneMenu(item, e.clientX, e.clientY); }}>
                {item.backgroundUrl ? <img alt="" src={(import.meta.env.VITE_API_URL ?? "") + item.backgroundUrl} /> : <TableIcon name="scenes" />}
                {item.name}
            </button>)}
            <button onClick={() => { setAnchor(undefined); onCreateScene(); }}><TableIcon name="plus" />Создать сцену</button>
        </Popover>}
        <div className="editor-work" inert={busy}>
            <EditorMap image={scene?.backgroundUrl ?? null} tokens={objects} selected={selected}
                select={select} onMenu={onTokenMenu} onMove={(id, x, y) => edit(id, {
                    x: String(Math.round(x / 100 * W)), y: String(Math.round(y / 100 * H)),
                })} />
            <ObjectPanel tokens={objects} selected={selected} select={select} draft={selected && drafts[selected.id]}
                edit={edit} discard={discard} onMenu={onTokenMenu} error={adding ? "" : error}
                add={() => { setError(""); setAdding(true); }} />
        </div>
        <Modal open={adding} title="Добавить объект" closeButton onClose={() => { if (!busy) { setAdding(false); setError(""); } }}>
            <form className="gm-form" onSubmit={e => {
                e.preventDefault();
                void create(String(new FormData(e.currentTarget).get("name")).trim());
            }}>
                <Input name="name" aria-label="Имя объекта" placeholder="Имя объекта" autoFocus required pattern=".*\S.*" maxLength={50} />
                {error && <p role="alert" className="gm-error">{error}</p>}
                <Button type="submit" disabled={busy} variant="primary">Добавить в комнату</Button>
            </form>
        </Modal>
        <ConfirmModal open={leaving} title="Выйти из редактора?" message="Несохранённые изменения объектов будут потеряны."
            confirmLabel="Выйти" onCancel={() => setLeaving(false)} onConfirm={() => void navigate("/lobby")} />
    </div>;
}
