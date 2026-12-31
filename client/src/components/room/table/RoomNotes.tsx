import { useEffect, useState } from "react";

interface Note {
    id: string;
    text: string;
}

function readNotes(key: string): Note[] {
    const data: unknown = JSON.parse(localStorage.getItem(key) ?? "[]");
    if (!Array.isArray(data) || !data.every(n => typeof n?.id === "string" && typeof n?.text === "string")) {
        throw new Error("Invalid notes");
    }
    return data as Note[];
}

export default function RoomNotes({ storageKey }: { storageKey: string }) {
    const [draft, setDraft] = useState<Note | null>(null);
    const [failed, setFailed] = useState(false);
    const [notes, setNotes] = useState<Note[] | null>(() => {
        try { return readNotes(storageKey); } catch { return null; }
    });

    // The GM can open the same notebook in the tool window and the tablet.
    useEffect(() => {
        function reload(event: StorageEvent) {
            if (event.key !== storageKey) return;
            try { setNotes(readNotes(storageKey)); } catch { setNotes(null); }
        }
        window.addEventListener("storage", reload);
        return () => window.removeEventListener("storage", reload);
    }, [storageKey]);

    function save() {
        if (!draft || !notes) return;
        try {
            const current = readNotes(storageKey);
            const next = [draft, ...current.filter(n => n.id !== draft.id)];
            localStorage.setItem(storageKey, JSON.stringify(next));
            window.dispatchEvent(new StorageEvent("storage", { key: storageKey, storageArea: localStorage }));
            setDraft(null);
            setFailed(false);
        } catch { setFailed(true); }
    }

    return <div className="table-notes">
        {notes === null ? <p role="alert">Не удалось прочитать заметки в этом браузере</p> : draft ? <>
            <textarea autoFocus aria-label="Текст заметки" value={draft.text} onChange={e => setDraft({ ...draft, text: e.target.value })} />
            {failed && <p role="alert">Не удалось сохранить заметку в браузере</p>}
            <div>
                <button onClick={() => { setDraft(null); setFailed(false); }}>Отмена</button>
                <button disabled={!draft.text.trim()} onClick={save}>Сохранить</button>
            </div>
        </> : <>
            <button onClick={() => setDraft({ id: crypto.getRandomValues(new Uint32Array(4)).join("-"), text: "" })}>+ Заметка</button>
            {notes.map(note => <button key={note.id} onClick={() => setDraft(note)}>{note.text}</button>)}
        </>}
    </div>;
}
