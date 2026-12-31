import { useLayoutEffect, useRef, useState } from "react";

import type { Room, Token } from "@gm-table/shared";

import { Portrait } from "./Dossier.js";
import TabletDesktop from "./TabletDesktop.js";
import type { PlayerInteraction } from "./usePlayerInteraction.js";

export default function Tablet({ player, mainPawn, room }: { room: Room; player: PlayerInteraction; mainPawn?: Token }) {
    const device = useRef<HTMLDialogElement>(null);
    const [peek, setPeek] = useState(false);
    const { hovered, selected, canvas } = player;
    const pawn = hovered ?? selected ?? (peek ? mainPawn : undefined);
    const full = player.tabletOpen;
    const view = full ? "full" : pawn && !canvas.targeting ? "summary" : "edge";

    useLayoutEffect(() => {
        const node = device.current;
        if (!node) return;
        if (full) node.showModal();
        else node.show();
        return () => node.close();
    }, [full]);

    return <dialog ref={device} aria-label="Планшет" className="player-tablet" data-view={view}
        onCancel={event => { event.preventDefault(); player.minimize(); }}
        onPointerEnter={() => { if (!full) setPeek(true); }}
        onPointerLeave={() => setPeek(false)}
        onClick={event => {
            if (event.target !== event.currentTarget || !full) return;
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
                player.minimize();
            }
        }}>
        <TabletDesktop room={room} player={player} mainPawn={mainPawn} />
        {!full && <button className="tablet-summary" aria-label={selected ? "Открыть досье " + selected.name : "Открыть планшет"}
            disabled={canvas.targeting} onClick={() => {
                setPeek(false);
                if (selected) canvas.click(selected.id, true);
                else player.resume();
            }}>
            {pawn && view === "summary" && <>
                <Portrait pawn={pawn} />
                <span className="tablet-identity">
                    <strong>{pawn.name}</strong>
                    {pawn.faction && <span>{pawn.faction}</span>}
                    {pawn.factionRole && <small>{pawn.factionRole}</small>}
                </span>
                {selected?.id === pawn.id && <svg aria-label="Закреплено" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6">
                    <path d="M7 3h10l-1 8 4 4H4l4-4zM12 15v7" />
                </svg>}
            </>}
        </button>}
    </dialog>;
}
