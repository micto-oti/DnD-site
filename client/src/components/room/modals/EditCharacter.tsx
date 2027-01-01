import { useState } from "react";
import { createPortal } from "react-dom";

import { COLOR_PALETTE, DOSSIER_FIELDS, MAX_PORTRAIT_VARIANTS, pawnPortraitUrl, portraitUrl, type Token } from "@gm-table/shared";

import { changeSheet, cleanSheet, sheetPatch, sheetValues, standardFields, visibilityLabels } from "./characterFields.js";

import { apiFetch } from "@/api/client.js";
import { uploadFile } from "@/api/upload.js";
import Button from "@/components/common/Button.js";
import ConfirmModal from "@/components/common/ConfirmModal.js";
import Input from "@/components/common/Input.js";
import Modal from "@/components/common/Modal.js";
import { useRoomStore } from "@/store/room.store.js";
import "./CreateCharacterModal.css";
import "./EditCharacter.css";

interface Props {
    pawn: Token;
    roomName: string;
    isGm: boolean;
    active: boolean;
}

export default function EditCharacter({ pawn, roomName, isGm, active }: Props) {
    const [open, setOpen] = useState(false);
    const [draft, setDraft] = useState(cleanSheet);
    const [panel, setPanel] = useState("Портрет");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [confirm, setConfirm] = useState<"delete" | "overwrite">();
    const current = sheetValues(pawn);
    const values = { ...current, ...draft.changes };
    const { portrait } = values;
    const variant = portrait.variants[portrait.active - 1];
    const url = portraitUrl(values);
    const pawnUrl = pawnPortraitUrl(values);
    const dirty = Object.keys(draft.changes).length > 0;
    const canDelete = isGm && !pawn.isMain;

    function change(patch: Partial<typeof values>) {
        setError("");
        setDraft(previous => changeSheet(previous, current, patch));
    }

    function changeVariant(patch: Partial<typeof portrait.variants[number]>) {
        change({ portrait: { ...portrait, variants: portrait.variants.map((v, i) =>
            i === portrait.active - 1 ? { ...v, ...patch } : v) } });
    }

    function finish() {
        setOpen(false);
        setError("");
        setPanel("Портрет");
        setDraft(cleanSheet);
    }

    async function upload(file: File, target: "profile" | "pawn") {
        setBusy(true);
        setError("");
        try {
            const { url: imageUrl } = await uploadFile(file);
            if (target === "pawn") {
                change({ portrait: { ...portrait, useForPawn: false, pawnImageUrl: imageUrl } });
            } else {
                if (variant) changeVariant({ imageUrl });
                else change({ imageUrl });
                setPanel("Портрет");
            }
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось загрузить портрет");
        } finally {
            setBusy(false);
        }
    }

    async function save(overwrite = false) {
        if (busy) return;
        setConfirm(undefined);
        setError("");
        try {
            const names = new Set(["обычное"]);
            for (const [index, item] of portrait.variants.entries()) {
                const name = item.name.trim().toLowerCase();
                if (!name || names.has(name) || !item.imageUrl) {
                    setPanel("Портрет");
                    change({ portrait: { ...portrait, active: index + 1 } });
                    throw new Error(!name || names.has(name) ? "Укажите уникальное название состояния" : "Загрузите портрет для состояния");
                }
                names.add(name);
            }
            const { patch, conflicts } = sheetPatch(pawn, draft, isGm);
            if (!overwrite && conflicts.length) {
                setConfirm("overwrite");
                return;
            }
            if (Object.keys(patch).length) {
                setBusy(true);
                const keys = Object.keys(patch) as (keyof typeof current)[];
                const expected = Object.fromEntries(keys.map(key => [key, pawn[key] ?? null]));
                const updated = await apiFetch<Token>("/api/tokens/" + pawn.id, {
                    method: "PATCH", body: JSON.stringify({ ...patch, expected }),
                });
                // A newer socket update may have arrived before the response.
                const store = useRoomStore.getState();
                if (store.tokens.find(t => t.id === pawn.id) === pawn) store.updateToken(updated);
            }
            finish();
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось сохранить досье");
        } finally {
            setBusy(false);
        }
    }

    async function remove() {
        if (!canDelete || busy) return;
        setConfirm(undefined);
        setBusy(true);
        try {
            await apiFetch("/api/tokens/" + pawn.id, { method: "DELETE" });
            useRoomStore.getState().removeToken(pawn.id);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось удалить пешку");
        } finally {
            setBusy(false);
        }
    }

    return <>
        <button type="button" className="edit-dossier" onClick={() => setOpen(true)}>Редактировать досье</button>
        {open && active && createPortal(<>
            <Modal open closeButton title="Редактировать досье" className="character-editor dossier-editor"
                onClose={() => { if (!busy) setOpen(false); }}>
                <form onSubmit={event => { event.preventDefault(); void save(); }}>
                    <p className="dossier-path"><span>{roomName}</span> / <span>Профиль персонажа</span></p>
                    <fieldset disabled={busy}>
                        <div className="character-sheet">
                            <div className="character-profile">
                                <label className="character-portrait">
                                    {url ? <img src={(import.meta.env.VITE_API_URL ?? "") + url} alt="" /> : "+ Портрет"}
                                    <input type="file" aria-label="Загрузить портрет" accept="image/png,image/jpeg,image/webp,image/gif"
                                        onChange={event => {
                                            const file = event.target.files?.[0];
                                            event.target.value = "";
                                            if (file) void upload(file, "profile");
                                        }} />
                                </label>
                                <label>Имя<Input aria-label="Имя персонажа" required maxLength={50} value={values.name}
                                    onChange={e => change({ name: e.target.value })} /></label>
                                <label>Фракция<Input maxLength={100} value={values.faction}
                                    onChange={e => change({ faction: e.target.value })} /></label>
                            </div>
                            {standardFields.map(field => field.kind === "scale" ?
                                <div className="dossier-scale" key={field.key}>
                                    {field.label}
                                    <div className="gm-input">
                                        <input aria-label={field.label + " — текущее"} inputMode="numeric"
                                            value={values[field.current]} onChange={e => change({ [field.current]: e.target.value })} />
                                        <span>/</span>
                                        <input aria-label={field.label + " — максимум"} inputMode="numeric"
                                            value={values[field.max]} onChange={e => change({ [field.max]: e.target.value })} />
                                    </div>
                                </div>
                                : <label key={field.key}>{field.label}
                                    <Input inputMode="numeric" value={values[field.key]} onChange={e => change({ [field.key]: e.target.value })} />
                                </label>)}
                            <label className="dossier-role">Статус во фракции<Input maxLength={100} value={values.factionRole}
                                onChange={e => change({ factionRole: e.target.value })} /></label>
                        </div>
                        <aside>
                            <nav aria-label="Свойства персонажа">
                                {(isGm ? ["Портрет", "Пешка", "Видимость"] : ["Портрет", "Пешка"]).map(name =>
                                    <button key={name} type="button" aria-pressed={name === panel} onClick={() => setPanel(name)}>{name}</button>)}
                            </nav>
                            {panel === "Портрет" && <>
                                <label>Состояние
                                    <select aria-label="Состояние" value={portrait.active} onChange={e => {
                                        const index = Number(e.target.value);
                                        const variants = index > portrait.variants.length
                                            ? [...portrait.variants, { name: "", imageUrl: "" }] : portrait.variants;
                                        change({ portrait: { ...portrait, active: index, variants } });
                                    }}>
                                        <option value="0">Обычное</option>
                                        {portrait.variants.map((v, i) => <option key={i} value={i + 1}>{v.name || "Новое состояние"}</option>)}
                                        {portrait.variants.length < MAX_PORTRAIT_VARIANTS && <option value={portrait.variants.length + 1}>+ Добавить состояние</option>}
                                    </select>
                                </label>
                                {variant && <Input aria-label="Название состояния" placeholder="Название состояния" maxLength={50}
                                    value={variant.name} onChange={e => changeVariant({ name: e.target.value })} />}
                            </>}
                            {(panel === "Портрет" || panel === "Пешка") && (
                                <section className="pawn-picture" aria-label="Портрет пешки">
                                    <span className="pawn-picture-preview" style={{ backgroundColor: values.color }}>
                                        {pawnUrl && <img src={(import.meta.env.VITE_API_URL ?? "") + pawnUrl} alt="Портрет пешки" />}
                                    </span>
                                    <span>Портрет пешки</span>
                                    <div className="pawn-picture-source" role="group" aria-label="Источник портрета пешки">
                                        <button type="button" aria-pressed={portrait.useForPawn}
                                            onClick={() => change({ portrait: { ...portrait, useForPawn: true } })}>Из профиля</button>
                                        <button type="button" aria-pressed={!portrait.useForPawn}
                                            onClick={() => change({ portrait: { ...portrait, useForPawn: false } })}>Отдельный</button>
                                    </div>
                                    {!portrait.useForPawn && <div className="pawn-picture-actions">
                                        <label>
                                            {pawnUrl ? "Заменить" : "+ Загрузить портрет"}
                                            <input type="file" aria-label="Загрузить портрет пешки" accept="image/png,image/jpeg,image/webp,image/gif"
                                                onChange={event => {
                                                    const file = event.target.files?.[0];
                                                    event.target.value = "";
                                                    if (file) void upload(file, "pawn");
                                                }} />
                                        </label>
                                        {pawnUrl && <button type="button" className="dossier-remove" aria-label="Убрать портрет пешки"
                                            onClick={() => change({ portrait: { ...portrait, pawnImageUrl: undefined } })}>Убрать</button>}
                                    </div>}
                                </section>
                            )}
                            {panel === "Портрет" && <>
                                <p>Изменения только в этой комнате.</p>
                                {(variant || url) && <button type="button" className="dossier-remove" onClick={() => {
                                    if (!variant) change({ imageUrl: null });
                                    else change({ portrait: { ...portrait, active: 0,
                                        variants: portrait.variants.filter(v => v !== variant) } });
                                }}>{variant ? "Удалить состояние" : "Убрать портрет профиля"}</button>}
                            </>}
                            {panel === "Пешка" && <>
                                <label>Размер
                                    <select aria-label="Размер" value={values.size} onChange={e => change({ size: Number(e.target.value) })}>
                                        {[...new Set([0.5, 1, 1.5, 2, 3, 4, pawn.size])].sort((a, b) => a - b).map(size =>
                                            <option key={size} value={size}>{size}×</option>)}
                                    </select>
                                </label>
                                <div className="character-colors" role="group" aria-label="Цвет пешки">
                                    {COLOR_PALETTE.map(color => <button key={color} type="button" aria-label={"Цвет " + color}
                                        aria-pressed={values.color === color} style={{ backgroundColor: color }} onClick={() => change({ color })} />)}
                                </div>
                                {canDelete && <button type="button" className="dossier-remove" onClick={() => setConfirm("delete")}>Удалить пешку</button>}
                            </>}
                            {isGm && panel === "Видимость" && <>
                                <p>Скрыть от других игроков</p>
                                {DOSSIER_FIELDS.map(key => <label key={key} className="dossier-toggle">
                                    <input type="checkbox" checked={values.hiddenFields.includes(key)} onChange={e =>
                                        change({ hiddenFields: DOSSIER_FIELDS.filter(k => k === key ? e.target.checked : values.hiddenFields.includes(k)) })} />
                                    {visibilityLabels[key]}
                                </label>)}
                            </>}
                        </aside>
                    </fieldset>
                    <div className="gm-form-actions">
                        <Button disabled={busy} onClick={finish}>Отмена</Button>
                        {error && <p role="alert" className="gm-error">{error}</p>}
                        <Button disabled={busy || !dirty} type="submit" variant="primary">Сохранить</Button>
                    </div>
                </form>
            </Modal>
            <ConfirmModal open={confirm === "delete"} title="Удалить пешку?" message={"Пешка «" + pawn.name + "» будет удалена из комнаты."}
                confirmLabel="Удалить" danger onCancel={() => setConfirm(undefined)} onConfirm={() => void remove()} />
            <ConfirmModal open={confirm === "overwrite"} title="Данные изменились" message="Другой участник изменил то же поле. Сохранить ваш вариант?"
                confirmLabel="Сохранить мой вариант" onCancel={() => setConfirm(undefined)} onConfirm={() => void save(true)} />
        </>, document.body)}
    </>;
}
