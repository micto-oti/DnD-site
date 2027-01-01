import { useEffect, useState } from "react";

import { COLOR_PALETTE, type CreateTokenInput, type LibraryCharacter } from "@gm-table/shared";

import { initialValues, libraryValues, parseValues, standardFields } from "./characterFields.js";
import CharacterLibrary from "./CharacterLibrary.js";

import { uploadFile } from "@/api/upload.js";
import Button from "@/components/common/Button.js";
import Input from "@/components/common/Input.js";
import Modal from "@/components/common/Modal.js";
import "./CreateCharacterModal.css";

interface Props {
    open: boolean;
    onClose: () => void;
    onCreate: (data: CreateTokenInput) => Promise<void>;
}

export default function CreateCharacterModal({ open, onClose, onCreate }: Props) {
    const [libraryOpen, setLibraryOpen] = useState(false);
    const [source, setSource] = useState<LibraryCharacter>();
    const [name, setName] = useState("");
    const [faction, setFaction] = useState("");
    const [color, setColor] = useState<string>(() => COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)] ?? "#3498db");
    const [file, setFile] = useState<File>();
    const [portrait, setPortrait] = useState("");
    const [values, setValues] = useState(initialValues);
    const [field, setField] = useState<typeof standardFields[number]>(standardFields[1]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    const [scratch, setScratch] = useState<{ name: string; faction: string; color: string; file?: File; values: typeof values }>();

    function choose(entry: LibraryCharacter) {
        if (!source) setScratch({ name, faction, color, file, values });
        setSource(entry);
        setName(entry.name);
        setFaction(entry.faction ?? "");
        setColor(entry.color);
        setFile(undefined);
        setValues(libraryValues(entry));
        setLibraryOpen(false);
        setError("");
    }

    function restore() {
        if (!scratch) return;
        setSource(undefined);
        setName(scratch.name);
        setFaction(scratch.faction);
        setColor(scratch.color);
        setFile(scratch.file);
        setValues(scratch.values);
        setError("");
    }

    useEffect(() => {
        if (!file) {
            setPortrait(source?.imageUrl ? (import.meta.env.VITE_API_URL ?? "") + source.imageUrl : "");
            return;
        }
        const url = URL.createObjectURL(file);
        setPortrait(url);
        return () => URL.revokeObjectURL(url);
    }, [file, source]);

    async function submit(event: React.FormEvent) {
        event.preventDefault();
        if (busy) return;
        setError("");
        setBusy(true);
        try {
            if (!name.trim()) throw new Error("Укажите имя персонажа");
            const properties = parseValues(values);
            const imageUrl = file ? (await uploadFile(file)).url : source?.imageUrl ?? undefined;
            await onCreate({ name: name.trim(), faction: faction.trim() || null, color, imageUrl,
                factionRole: source?.factionRole, size: source?.size, ...properties });
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось создать персонажа");
        } finally {
            setBusy(false);
        }
    }

    if (libraryOpen) return <Modal open={open} title="Из библиотеки" className="character-editor" closeButton
        onClose={() => setLibraryOpen(false)}>
        <CharacterLibrary selectedId={source?.id} onBack={() => setLibraryOpen(false)} onChoose={choose} />
    </Modal>;

    return <Modal open={open} title="Персонаж для комнаты" className="character-editor" closeButton
        onClose={() => { if (!busy) onClose(); }}>
        <form onChange={() => setError("")} onSubmit={event => void submit(event)}>
            <nav aria-label="Источник персонажа">
                {source ? <Button disabled={busy} onClick={restore}>С нуля</Button>
                    : <span className="gm-button gm-button--primary">С нуля</span>}
                <Button disabled={busy} variant={source ? "primary" : "default"} onClick={() => setLibraryOpen(true)}>Из библиотеки</Button>
                <Button disabled>Импорт Excel / HTML</Button>
            </nav>
            <fieldset disabled={busy}>
                <div className="character-sheet">
                    <div className="character-profile">
                        <label className="character-portrait">
                            {portrait ? <img src={portrait} alt="" /> : "+ Портрет"}
                            <input type="file" aria-label="Портрет" accept="image/png,image/jpeg,image/webp,image/gif"
                                onChange={event => {
                                    const selected = event.target.files?.[0];
                                    if (selected) setFile(selected);
                                    event.target.value = "";
                                }} />
                        </label>
                        <label>Имя<Input autoFocus aria-label="Имя персонажа" required maxLength={50} value={name}
                            onChange={e => setName(e.target.value)} /></label>
                        <label>Фракция<Input maxLength={100} value={faction} onChange={e => setFaction(e.target.value)} /></label>
                    </div>
                    {standardFields.map(entry => <label key={entry.key}>{entry.label}
                        <Input value={values[entry.key]} required onFocus={() => setField(entry)}
                            inputMode={entry.kind === "number" ? "numeric" : "text"}
                            onChange={e => setValues({ ...values, [entry.key]: e.target.value })} />
                    </label>)}
                    <div className="character-colors" role="group" aria-label="Цвет пешки">
                        {COLOR_PALETTE.map(c => <button key={c} type="button" aria-label={"Цвет " + c}
                            aria-pressed={color === c} style={{ backgroundColor: c }} onClick={() => setColor(c)} />)}
                    </div>
                </div>
                <aside>
                    <h3>Свойства поля</h3>
                    <p>{field.label}</p>
                    <div>{field.kind === "scale" ? "Число   /   Шкала" : "Число"}</div>
                    {field.kind === "scale" && <span>Текущее значение / Максимум</span>}
                    <p>Поля заданы пресетом комнаты.</p>
                </aside>
            </fieldset>
            {error && <p role="alert" className="gm-error">{error}</p>}
            <div className="gm-form-actions">
                <Button disabled={busy} onClick={onClose}>Наблюдать</Button>
                <Button disabled={busy} type="submit" variant="primary">{busy ? "Создание…" : "Создать"}</Button>
            </div>
        </form>
    </Modal>;
}
