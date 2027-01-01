import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from "react";

import type { Token } from "@gm-table/shared";

import RoomNotes from "../table/RoomNotes.js";

import CharacterNotes from "./CharacterNotes.js";

import { useRoomStore } from "@/store/room.store.js";
import "./CharacterNotes.css";

interface Destination {
    tokenId: string;
    element: HTMLElement;
}

const Workspace = createContext<{
    targets: Token[];
    attach: (destination: Destination) => () => void;
} | null>(null);

// The dossier and the app share one editor per visited pawn, including its
// pending save. Only the active window supplies a DOM destination.
export function NotesWorkspace({ targets, open, children }: { targets: Token[]; open: boolean; children: ReactNode }) {
    const [destination, setDestination] = useState<Destination>();
    const [visited, setVisited] = useState<string[]>([]);
    const attach = useCallback((next: Destination) => {
        setVisited(ids => ids.includes(next.tokenId) ? ids : [...ids, next.tokenId]);
        setDestination(next);
        return () => setDestination(current => current === next ? undefined : current);
    }, []);

    return <Workspace.Provider value={{ targets, attach }}>
        {children}
        {targets.filter(t => visited.includes(t.id)).map(t => (
            <CharacterNotes key={t.id} token={t} open={open}
                host={destination?.tokenId === t.id ? destination.element : undefined} />
        ))}
    </Workspace.Provider>;
}

export function CharacterNotesSlot({ tokenId }: { tokenId: string }) {
    const ref = useRef<HTMLDivElement>(null);
    const attach = useContext(Workspace)?.attach;

    useLayoutEffect(() => {
        if (!ref.current || !attach) return;
        return attach({ tokenId, element: ref.current });
    }, [attach, tokenId]);

    return <div ref={ref} className="character-notes-slot" />;
}

function FolderIcon() {
    return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="1.7" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2zM3 10h18" />
    </svg>;
}

export function NotesApp({ storageKey, active }: { storageKey: string; active: boolean }) {
    const targets = useContext(Workspace)?.targets ?? [];
    const members = useRoomStore(state => state.members);
    const [folder, setFolder] = useState<string>();
    const selected = targets.find(t => t.id === folder);
    const folders = [...targets].sort((a, b) => a.name.localeCompare(b.name, "ru") || a.id.localeCompare(b.id));

    const names = new Set(["Общие"]);
    const repeated = new Set<string>();
    for (const token of folders) {
        if (names.has(token.name)) repeated.add(token.name);
        names.add(token.name);
    }

    return <div className="tablet-notes">
        <nav className="notes-folders" aria-label="Папки заметок">
            <button aria-pressed={!selected} onClick={() => setFolder(undefined)}><FolderIcon />Общие</button>
            {folders.map(t => {
                const owner = repeated.has(t.name) && members.find(m => m.userId === t.ownerId)?.user.nickname;
                const label = owner ? t.name + " · " + owner : t.name;
                return <button key={t.id} title={label} aria-pressed={selected?.id === t.id}
                    onClick={() => setFolder(t.id)}><FolderIcon /><span>{label}</span></button>;
            })}
        </nav>
        <div className="notes-general" hidden={Boolean(selected)}>
            <RoomNotes storageKey={storageKey} />
        </div>
        {selected && active && <CharacterNotesSlot tokenId={selected.id} />}
    </div>;
}
