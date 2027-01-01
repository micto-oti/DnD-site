import { useLayoutEffect, useState } from "react";

import { portraitUrl, type Token } from "@gm-table/shared";

import TokenStatusList from "../assets/TokenStatusList.js";
import EditCharacter from "../modals/EditCharacter.js";
import { CharacterNotesSlot } from "../notes/NotesWorkspace.js";

import { canTakeNotes, type Abilities } from "./interaction.js";

import { saveCharacter } from "@/api/characters.js";

function SaveCharacter({ pawn }: { pawn: Token }) {
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState("");
    const [error, setError] = useState("");
    const version = JSON.stringify([pawn.name, pawn.faction, pawn.factionRole, pawn.imageUrl, pawn.color, pawn.size,
        pawn.hpCurrent, pawn.hpMax, pawn.spCurrent, pawn.spMax, pawn.level, pawn.experience]);
    async function save() {
        setSaving(true);
        setError("");
        try {
            await saveCharacter(pawn.id);
            setSaved(version);
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось сохранить персонажа");
        } finally {
            setSaving(false);
        }
    }
    return <>
        <button className="library-save" disabled={saving || saved === version} onClick={() => void save()}>
            {saving ? "Сохранение…" : saved === version ? "Копия сохранена" : "Сохранить копию в библиотеку"}
        </button>
        {error && <p className="gm-error" role="alert">{error}</p>}
    </>;
}

export function Portrait({ pawn }: { pawn: Token }) {
    const url = portraitUrl(pawn);
    return url
        ? <img className="pawn-portrait" src={(import.meta.env.VITE_API_URL ?? "") + url} alt="" draggable={false} />
        : <span className="pawn-portrait" style={{ backgroundColor: pawn.color }} aria-hidden="true">{pawn.name.slice(0, 1)}</span>;
}

interface DossierProps {
    pawn: Token;
    roomName: string;
    isGm: boolean;
    userId: string | null;
    abilities?: Abilities;
    active: boolean;
    requestNotes: boolean;
}

export default function Dossier({ pawn, roomName, userId, abilities, isGm, active, requestNotes }: DossierProps) {
    const canEdit = isGm || Boolean(userId && pawn.ownerId === userId);
    const powers = abilities?.list(pawn.id) ?? [];
    const tabs = [
        ...(powers.some(p => !p.passive) ? ["Способности"] : []),
        ...(powers.some(p => p.passive) ? ["Пассивные"] : []),
        "Сведения",
        ...(canTakeNotes(pawn, userId) ? ["Заметки"] : []),
    ];
    const [tab, setTab] = useState(tabs[0] ?? "Сведения");
    useLayoutEffect(() => {
        if (requestNotes) setTab("Заметки");
    }, [requestNotes]);
    const current = tabs.includes(tab) ? tab : "Сведения";

    return <div className="pawn-dossier">
        <aside>
            <Portrait pawn={pawn} />
            <h3>{pawn.name}</h3>
            {pawn.faction && <p><small>Фракция</small>{pawn.faction}</p>}
            {pawn.factionRole && <p><small>Статус во фракции</small>{pawn.factionRole}</p>}
            {pawn.hpCurrent !== null && <p><small>Здоровье</small>{pawn.hpCurrent}{pawn.hpMax !== null && " / " + pawn.hpMax}
                {pawn.hpMax !== null && pawn.hpMax > 0 && <progress max={pawn.hpMax} value={pawn.hpCurrent} />}
            </p>}
        </aside>
        <section>
            <nav>{tabs.map(name => <button key={name} onClick={() => setTab(name)} aria-pressed={current === name}>{name}</button>)}
                {canEdit && <EditCharacter key={pawn.ownerId} pawn={pawn} roomName={roomName} isGm={isGm} active={active} />}
            </nav>
            <div className="dossier-tab" hidden={current !== "Сведения"}>
                {pawn.spCurrent !== null && <p>SP · {pawn.spCurrent}{pawn.spMax !== null && " / " + pawn.spMax}</p>}
                {pawn.level !== null && <p>Уровень · {pawn.level}</p>}
                {pawn.experience !== null && <p>Опыт · {pawn.experience}</p>}
                <TokenStatusList token={pawn} canEdit={canEdit} />
                {pawn.isMain && userId && pawn.ownerId === userId && <SaveCharacter pawn={pawn} />}
            </div>
            {active && current === "Заметки" && <CharacterNotesSlot tokenId={pawn.id} />}
            {(current === "Способности" || current === "Пассивные") && <div className="dossier-tab">
                {powers.filter(p => Boolean(p.passive) === (current === "Пассивные")).map(p =>
                    <article key={p.id}><strong>{p.name}</strong> {p.range}<p>{p.detail}</p></article>)}
            </div>}
        </section>
    </div>;
}
