import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { LIMITS, type Token, type TokenNote } from "@gm-table/shared";

import {
    createTokenNote,
    deleteTokenNote,
    getTokenNotes,
    updateTokenNote,
} from "@/api/token-notes.js";
import ConfirmModal from "@/components/common/ConfirmModal.js";
import { useRoomStore } from "@/store/room.store.js";

interface CharacterNotesProps {
    open: boolean;
    host?: HTMLElement;
    token: Token;
}

interface NoteDraft {
    id: string;
    tokenId: string;
    title: string;
    content: string;
}

type SaveStatus = "idle" | "dirty" | "saving" | "saved" | "error";

const AUTO_SAVE_DELAY_MS = 1_000;

const dateFormatter = new Intl.DateTimeFormat("ru-RU", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
});

function sortNotes(notes: TokenNote[]): TokenNote[] {
    return [...notes].sort(
        (a, b) => b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id),
    );
}

function toDraft(note: TokenNote): NoteDraft {
    return {
        id: note.id,
        tokenId: note.tokenId,
        title: note.title,
        content: note.content,
    };
}

function draftsEqual(a: NoteDraft | null, b: NoteDraft | null): boolean {
    return (
        a?.id === b?.id &&
        a?.tokenId === b?.tokenId &&
        a?.title === b?.title &&
        a?.content === b?.content
    );
}

export default function CharacterNotes({ host, open, token }: CharacterNotesProps) {
    const ownerName = useRoomStore(state => state.members.find(m => m.userId === token.ownerId)?.user.nickname);
    const [attempt, setAttempt] = useState(0);
    const [loadFailed, setLoadFailed] = useState(false);
    const [notes, setNotes] = useState<TokenNote[]>([]);
    const [draft, setDraft] = useState<NoteDraft | null>(null);
    const [loading, setLoading] = useState(true);
    const [creating, setCreating] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [saveStatus, setSaveStatus] = useState<SaveStatus>("idle");
    const [error, setError] = useState<string | null>(null);

    const draftRef = useRef<NoteDraft | null>(null);
    const savedDraftRef = useRef<NoteDraft | null>(null);
    const savePromiseRef = useRef<Promise<boolean> | null>(null);
    const mutationRef = useRef(false);
    const titleInputRef = useRef<HTMLInputElement>(null);
    const tokenId = token.id;
    const textRef = useRef<HTMLTextAreaElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const scroll = useRef({ list: 0, text: 0 });

    useLayoutEffect(() => {
        if (listRef.current) listRef.current.scrollTop = scroll.current.list;
        if (textRef.current) textRef.current.scrollTop = scroll.current.text;
    }, [host, draft?.id]);

    const setActiveNote = useCallback((note: TokenNote | null): void => {
        const nextDraft = note ? toDraft(note) : null;

        scroll.current.text = 0;
        draftRef.current = nextDraft;
        savedDraftRef.current = nextDraft;
        setDraft(nextDraft);
        setSaveStatus(note ? "saved" : "idle");
        setError(null);
    }, []);

    useEffect(() => {
        let cancelled = false;

        const loadNotes = async (): Promise<void> => {
            setLoadFailed(false);
            setLoading(true);
            setNotes([]);
            setActiveNote(null);

            try {
                const loaded = sortNotes(await getTokenNotes(tokenId));

                if (!cancelled) {
                    setNotes(loaded);
                    setActiveNote(loaded[0] ?? null);
                }
            } catch (err) {
                if (!cancelled) {
                    setLoadFailed(true);
                    setError(err instanceof Error ? err.message : "Не удалось загрузить заметки");
                }
            } finally {
                if (!cancelled) {
                    setLoading(false);
                }
            }
        };

        void loadNotes();

        return () => {
            cancelled = true;
        };
    }, [attempt, setActiveNote, tokenId]);

    const flushDraft = useCallback(async (): Promise<boolean> => {
        while (true) {
            let current = draftRef.current;
            const saved = savedDraftRef.current;

            if (!current || draftsEqual(current, saved)) {
                setSaveStatus(current ? "saved" : "idle");

                return true;
            }

            if (current.title.trim().length === 0) {
                current = { ...current, title: "Без названия" };
                draftRef.current = current;
                setDraft(current);
            }

            const snapshot = { ...current };

            setSaveStatus("saving");
            setError(null);

            try {
                const updated = await updateTokenNote(snapshot.id, {
                    title: snapshot.title,
                    content: snapshot.content,
                });

                const savedDraft = toDraft(updated);

                savedDraftRef.current = savedDraft;
                setNotes((currentNotes) =>
                    sortNotes(
                        currentNotes.map((note) => (note.id === updated.id ? updated : note)),
                    ),
                );

                if (draftsEqual(draftRef.current, snapshot)) {
                    draftRef.current = savedDraft;
                    setDraft(savedDraft);
                    setSaveStatus("saved");

                    return true;
                }
            } catch (err) {
                setError(err instanceof Error ? err.message : "Не удалось сохранить заметку");
                setSaveStatus("error");

                return false;
            }
        }
    }, []);

    const saveCurrent = useCallback((): Promise<boolean> => {
        if (savePromiseRef.current) {
            return savePromiseRef.current;
        }

        const promise = flushDraft();

        savePromiseRef.current = promise;
        void promise.finally(() => {
            if (savePromiseRef.current === promise) {
                savePromiseRef.current = null;
            }
        });

        return promise;
    }, [flushDraft]);

    useEffect(() => {
        if (!draft || draftsEqual(draft, savedDraftRef.current)) return;
        const timeout = window.setTimeout(() => void saveCurrent(), AUTO_SAVE_DELAY_MS);
        return () => window.clearTimeout(timeout);
    }, [draft, saveCurrent]);

    // Flush on leaving a tab or folding the tablet, even before the debounce expires.
    useEffect(() => {
        if (!host || !open) return;
        return () => {
            if (!draftsEqual(draftRef.current, savedDraftRef.current)) void saveCurrent();
        };
    }, [host, open, saveCurrent]);

    if (!host) return null;
    const isBusy = creating || deleting;

    const updateDraft = (patch: Partial<Pick<NoteDraft, "title" | "content">>): void => {
        const current = draftRef.current;

        if (!current || mutationRef.current) {
            return;
        }

        const next = { ...current, ...patch };

        draftRef.current = next;
        setDraft(next);
        setSaveStatus(draftsEqual(next, savedDraftRef.current) && !savePromiseRef.current ? "saved" : "dirty");
        setError(null);
    };

    const handleSelect = async (note: TokenNote): Promise<void> => {
        if (draftRef.current?.id === note.id || mutationRef.current) {
            return;
        }

        if (await saveCurrent()) {
            setActiveNote(note);
        }
    };

    const handleCreate = async (): Promise<void> => {
        if (mutationRef.current) {
            return;
        }

        mutationRef.current = true;
        setCreating(true);
        setError(null);

        try {
            if (!(await saveCurrent())) {
                return;
            }

            const created = await createTokenNote(tokenId, {
                title: "Новая заметка",
                content: "",
            });

            setNotes((currentNotes) => sortNotes([created, ...currentNotes]));
            setActiveNote(created);
            window.requestAnimationFrame(() => {
                titleInputRef.current?.focus();
                titleInputRef.current?.select();
            });
        } catch (err) {
            setError(err instanceof Error ? err.message : "Не удалось создать заметку");
        } finally {
            mutationRef.current = false;
            setCreating(false);
        }
    };

    const handleDeleteConfirm = async (): Promise<void> => {
        if (mutationRef.current) {
            return;
        }

        const current = draftRef.current;

        if (!current) {
            return;
        }

        mutationRef.current = true;
        setDeleting(true);
        setError(null);

        try {
            if (!(await saveCurrent())) {
                setConfirmDelete(false);

                return;
            }

            await deleteTokenNote(current.id);

            const remaining = notes.filter((note) => note.id !== current.id);

            setNotes(remaining);
            setActiveNote(remaining[0] ?? null);
            setConfirmDelete(false);
        } catch (err) {
            setError(err instanceof Error ? err.message : "Не удалось удалить заметку");
            setConfirmDelete(false);
        } finally {
            mutationRef.current = false;
            setDeleting(false);
        }
    };

    const saveLabel =
        saveStatus === "saving"
            ? "Сохранение..."
            : saveStatus === "dirty"
                ? "Есть несохранённые изменения"
                : saveStatus === "error"
                    ? "Ошибка сохранения"
                    : saveStatus === "saved"
                        ? "Сохранено"
                        : "";

    return createPortal(
        <>
            <section className="character-notes" aria-label={"Личные заметки о " + token.name}>
                <div className="character-notes__privacy">
                    {ownerName ? "Персонаж игрока " + ownerName + ". " : ""}Заметки видны только вам.
                </div>
                {loading ? <span role="status">Загрузка…</span> : loadFailed ? (
                    <div className="character-notes__empty" role="alert">
                        {error}
                        <button onClick={() => setAttempt(value => value + 1)}>Повторить</button>
                    </div>
                ) : (
                    <div className="character-notes__body">
                        <div className="character-notes__sidebar">
                            <div className="character-notes__sidebar-header">
                                <span>Все заметки</span>
                                <button disabled={isBusy} onClick={() => void handleCreate()}>
                                    {creating ? "Создание…" : "+ Новая"}
                                </button>
                            </div>
                            <div ref={listRef} className="character-notes__list"
                                onScroll={event => { scroll.current.list = event.currentTarget.scrollTop; }}>
                                {notes.length === 0 && <span>Заметок пока нет</span>}
                                {notes.map(note => (
                                    <button key={note.id} aria-pressed={note.id === draft?.id}
                                        disabled={isBusy} onClick={() => void handleSelect(note)}>
                                        <strong>{note.id === draft?.id ? draft.title || "Без названия" : note.title}</strong>
                                        <time dateTime={note.updatedAt}>{dateFormatter.format(new Date(note.updatedAt))}</time>
                                    </button>
                                ))}
                            </div>
                        </div>
                        {draft ? (
                            <div className="character-notes__editor">
                                <div className="character-notes__toolbar">
                                    <input ref={titleInputRef} value={draft.title} aria-label="Название заметки"
                                        maxLength={LIMITS.TOKEN_NOTE_TITLE_MAX_LENGTH} disabled={isBusy}
                                        onChange={event => updateDraft({ title: event.target.value })} />
                                    <button disabled={isBusy} onClick={() => setConfirmDelete(true)}>Удалить</button>
                                </div>
                                <textarea ref={textRef} key={draft.id} onScroll={event => { scroll.current.text = event.currentTarget.scrollTop; }}
                                    value={draft.content} maxLength={LIMITS.TOKEN_NOTE_CONTENT_MAX_LENGTH}
                                    aria-label="Текст заметки в Markdown" disabled={isBusy} placeholder="Текст заметки"
                                    spellCheck onChange={event => updateDraft({ content: event.target.value })} />
                                <div className="character-notes__status">
                                    {error ? <span role="alert">{error}</span> : <span role="status">{saveLabel}</span>}
                                    {saveStatus === "error" && <button onClick={() => void saveCurrent()}>Повторить</button>}
                                    <span>Markdown (.md)</span>
                                </div>
                            </div>
                        ) : (
                            <div className="character-notes__empty">
                                <strong>Создайте первую заметку</strong>
                                <button disabled={isBusy} onClick={() => void handleCreate()}>Создать заметку</button>
                                {error && <span role="alert">{error}</span>}
                            </div>
                        )}
                    </div>
                )}
            </section>
            <ConfirmModal open={confirmDelete} title="Удалить заметку?" message="Это действие нельзя отменить."
                confirmLabel={deleting ? "Удаление..." : "Удалить"} danger
                onConfirm={() => void handleDeleteConfirm()} onCancel={() => setConfirmDelete(false)} />
        </>,
        host,
    );
}
