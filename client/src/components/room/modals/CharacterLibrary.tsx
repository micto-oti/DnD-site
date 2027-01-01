import { useEffect, useState } from "react";

import type { LibraryCharacter } from "@gm-table/shared";

import { getCharacters } from "@/api/characters.js";
import Button from "@/components/common/Button.js";
import Input from "@/components/common/Input.js";

interface Props {
    selectedId?: string;
    onBack: () => void;
    onChoose: (entry: LibraryCharacter) => void;
}

export default function CharacterLibrary({ selectedId, onBack, onChoose }: Props) {
    const [entries, setEntries] = useState<LibraryCharacter[]>();
    const [selected, setSelected] = useState(selectedId);
    const [query, setQuery] = useState("");
    const [error, setError] = useState("");
    const [attempt, setAttempt] = useState(0);

    useEffect(() => {
        const request = new AbortController();
        void getCharacters(request.signal).then(result => {
            if (!request.signal.aborted) setEntries(result);
        }).catch(reason => {
            if (!request.signal.aborted) setError(reason instanceof Error ? reason.message : "Не удалось открыть библиотеку");
        });
        return () => request.abort();
    }, [attempt]);

    const search = query.trim().toLocaleLowerCase("ru");
    const visible = entries?.filter(entry => entry.name.toLocaleLowerCase("ru").includes(search));
    const choice = visible?.find(entry => entry.id === selected);

    return <div className="character-library">
        <Input autoFocus type="search" aria-label="Поиск по имени" placeholder="Поиск по имени"
            value={query} onChange={event => setQuery(event.target.value)} />
        <div className="character-results">
            {error ? <div role="alert" className="gm-error">{error}
                <Button onClick={() => { setError(""); setAttempt(attempt + 1); }}>Повторить</Button></div>
                : !entries ? <p role="status">Загрузка…</p>
                : !entries.length ? <p>Пока нет персонажей. Сохраните копию из досье своего персонажа в планшете.</p>
                : !visible?.length && <p>Нет совпадений</p>}
            {visible?.map(entry => <button key={entry.id} aria-pressed={selected === entry.id} onClick={() => setSelected(entry.id)}>
                {entry.imageUrl
                    ? <img src={(import.meta.env.VITE_API_URL ?? "") + entry.imageUrl} alt="" />
                    : <span aria-hidden="true" style={{ backgroundColor: entry.color }}>{entry.name.slice(0, 1)}</span>}
                <strong>{entry.name}</strong>
                <small>{entry.faction ?? (entry.level !== null ? "Уровень " + entry.level : "")}</small>
            </button>)}
        </div>
        <p>В комнату попадёт копия персонажа. Оригинал останется в библиотеке.</p>
        <div className="gm-form-actions">
            <Button onClick={onBack}>Назад</Button>
            <Button variant="primary" disabled={!choice} onClick={() => { if (choice) onChoose(choice); }}>Выбрать</Button>
        </div>
    </div>;
}
