import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

import type { Room, Token } from "@gm-table/shared";

import SidePanel from "../sidebar/SidePanel.js";
import MarkupButtons from "../table/MarkupButtons.js";
import TableAudio from "../table/TableAudio.js";
import TableIcon from "../table/TableIcon.js";
import ClearDrawingsButton from "../toolbar/ClearDrawingsButton.js";
import ToolSettings from "../toolbar/ToolSettings.js";

import type { PlayerInteraction } from "./usePlayerInteraction.js";

import { useUiStore } from "@/store/ui.store.js";
import "./PlayerTable.css";

interface Props {
    room: Room;
    player: PlayerInteraction;
    mainPawn?: Token;
    onRecenter: () => void;
    onCreateCharacter?: () => void;
}

export default function PlayerTable({ room, player, mainPawn, onRecenter, onCreateCharacter }: Props) {
    const navigate = useNavigate();
    const [menu, setMenu] = useState<"audio" | "room" | "members" | null>(null);
    const category = useUiStore(state => state.activeCategory);
    const actions = useRef<HTMLDivElement>(null);
    const { cards, active, selected, hovered, counter, pending, error } = player;

    useEffect(() => {
        function outside(event: PointerEvent) {
            if (event.target instanceof Node && !actions.current?.contains(event.target)) setMenu(null);
        }
        function escape(event: KeyboardEvent) {
            if (event.key !== "Escape" || event.defaultPrevented || document.querySelector("dialog:modal")) return;
            if (menu) setMenu(null);
            else if (active) player.aim(null);
            else if (category) useUiStore.getState().resetTool();
            else player.canvas.click(null);
        }
        window.addEventListener("pointerdown", outside);
        window.addEventListener("keydown", escape);
        return () => {
            window.removeEventListener("pointerdown", outside);
            window.removeEventListener("keydown", escape);
        };
    }, [menu, category, active, player]);

    return <div className="gm-table player-table">
        {!onCreateCharacter && <div className="table-left">
            <div className="glass table-pen">
                <MarkupButtons disabled={pending} />
            </div>
            {category && <div className="player-markup glass">
                <ToolSettings category={category} embedded />
                <ClearDrawingsButton roomId={room.id} isGm={false} myUserId={player.userId} />
            </div>}
        </div>}
        <div className="table-actions table-popup-host" ref={actions}>
            <TableAudio expanded={menu === "audio"} toggle={() => setMenu(menu === "audio" ? null : "audio")} />
            <button className="glass" aria-label="Меню комнаты" aria-expanded={menu === "room"}
                onClick={() => setMenu(menu === "room" ? null : "room")}><TableIcon name="more" /></button>
            {menu === "room" && <div className="glass table-pop table-room-menu">
                <strong>{room.name} · {room.shortId}</strong>
                {onCreateCharacter
                    ? <button onClick={() => { setMenu(null); onCreateCharacter(); }}>Создать персонажа</button>
                    : <button onClick={() => setMenu("members")}>Объекты и участники</button>}
                {mainPawn && <button onClick={() => { onRecenter(); setMenu(null); }}>Вернуть мой токен</button>}
                <button onClick={() => void navigate("/lobby")}>Выйти в лобби</button>
            </div>}
            {menu === "members" && <div className="table-pop player-members"><SidePanel embedded /></div>}
        </div>
        {cards.length > 0 && !player.tabletOpen && !category && <div className="player-hand" aria-label="Карты действий">
            {cards.map(card => <button key={card.id} aria-pressed={active?.id === card.id} disabled={pending}
                onClick={() => player.aim(card.id)}>
                <TableIcon name="statuses" /><strong>{card.name}</strong><small>{card.range}</small>
            </button>)}
        </div>}
        {active && selected && hovered && <div className="glass player-aim">
            <strong>{counter?.name ?? hovered.name}</strong>
            {hovered.hpCurrent !== null && <span>Здоровье {hovered.hpCurrent}{hovered.hpMax !== null && " / " + hovered.hpMax}</span>}
            {counter?.detail && <span>{counter.detail}</span>}
        </div>}
        {error && <div role="alert" className="glass player-aim">{error}</div>}
    </div>;
}
