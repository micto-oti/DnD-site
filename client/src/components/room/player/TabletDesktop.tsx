import { useLayoutEffect, useReducer, type ComponentProps, type ReactNode } from "react";

import type { Role, Room, Token } from "@gm-table/shared";

import { NotesApp, NotesWorkspace } from "../notes/NotesWorkspace.js";
import MembersTab from "../sidebar/MembersTab.js";
import TableIcon from "../table/TableIcon.js";

import Dossier, { Portrait } from "./Dossier.js";
import { canTakeNotes, visibleOnTable } from "./interaction.js";
import type { PlayerInteraction } from "./usePlayerInteraction.js";
import { home, navigate } from "./windows.js";

import { useRoomStore } from "@/store/room.store.js";

interface DesktopProps {
    room: Room;
    player: PlayerInteraction;
    mainPawn?: Token;
}

interface Application {
    key: string;
    title: string;
    icon: ComponentProps<typeof TableIcon>["name"];
    roles?: Role[];
    launch?: (props: DesktopProps) => string | undefined;
    render?: (props: DesktopProps, active: boolean) => ReactNode;
}

const applications: Application[] = [
    { key: "character", title: "Персонаж", icon: "person", launch: ({ mainPawn, player }) => mainPawn?.id ?? player.selected?.id },
    { key: "inventory", title: "Инвентарь", icon: "bag" },
    { key: "abilities", title: "Способности", icon: "statuses",
        launch: ({ mainPawn, player }) => player.abilities && mainPawn?.id },
    { key: "notes", title: "Заметки", icon: "objects",
        render: ({ player, room }, active) => <NotesApp active={active} storageKey={"gm-table:" + player.userId + ":" + room.id + ":notes"} /> },
    { key: "group", title: "Группа", icon: "group", render: () => <MembersTab /> },
    { key: "journal", title: "Журнал", icon: "notes" },
    { key: "settings", title: "Настройки", icon: "settings" },
];

export default function TabletDesktop(props: DesktopProps) {
    const { room, mainPawn, player } = props;
    const [desktop, send] = useReducer(navigate, home);
    const tokens = useRoomStore(state => state.tokens);
    const isGm = room.gmId === player.userId;
    const pawns = tokens.filter(t => t.roomId === room.id && visibleOnTable(t, isGm));
    const role = isGm ? "gm" : "player";
    const apps = applications.filter(app => !app.roles || app.roles.includes(role));
    const show = (key: string) => send({ type: "show", key });
    const requested = player.dossier?.id;
    const { active } = desktop;
    const pawn = pawns.find(t => t.id === active);
    const app = apps.find(item => item.key === active);
    const access = isGm ? "ГМ" : pawn?.ownerId === player.userId ? "Мой персонаж" : "Только просмотр";
    const title = pawn ? "Досье персонажа" : app?.title ?? (active === "windows" ? "Открытые окна" : "Главная");

    useLayoutEffect(() => {
        if (requested) send({ type: "show", key: requested });
    }, [requested]);

    useLayoutEffect(() => {
        const ids = tokens.filter(t => t.roomId === room.id && visibleOnTable(t, isGm)).map(t => t.id);
        const installed = applications.filter(item => item.render && (!item.roles || item.roles.includes(role)));
        send({ type: "refresh", available: new Set([...ids, ...installed.map(item => item.key)]) });
    }, [tokens, room.id, role, isGm]);

    const targets = tokens.filter(t => t.roomId === room.id && canTakeNotes(t, player.userId));
    return <NotesWorkspace targets={targets} open={player.tabletOpen}>
    <div className="tablet-screen" hidden={!player.tabletOpen}>
        <header><h2>{title}</h2>
            <small>{pawn ? access : room.name}</small>
            <button aria-label="Свернуть планшет" onClick={player.minimize}><TableIcon name="close" /></button>
        </header>
        {active === "home" && <div className="tablet-home">
            {mainPawn && <button className="tablet-owner" onClick={() => show(mainPawn.id)}>
                <Portrait pawn={mainPawn} /><span><strong>{mainPawn.name}</strong><small>{mainPawn.faction}</small></span>
            </button>}
            <h3>Приложения</h3>
            <div className="tablet-apps">{apps.map(item => {
                const key = item.launch?.(props) ?? (item.render ? item.key : undefined);
                return <button key={item.key} disabled={!key} onClick={() => key && show(key)}>
                    <TableIcon name={item.icon} />{item.title}
                </button>;
            })}</div>
        </div>}
        {active === "windows" && <div className="tablet-windows">
            {desktop.windows.map(id => {
                const target = pawns.find(t => t.id === id);
                const item = apps.find(application => application.key === id);
                const name = target?.name ?? item?.title;
                return <div key={id}>
                    <button className="tablet-window-close" aria-label={"Закрыть окно " + name}
                        onClick={() => send({ type: "close", key: id })}><TableIcon name="close" /></button>
                    <button className="tablet-preview" onClick={() => show(id)}>
                        <strong>{name}</strong>
                        <span aria-hidden="true">{target ? <Portrait pawn={target} /> : item && <TableIcon name={item.icon} />}</span>
                    </button>
                </div>;
            })}
            {!desktop.windows.length && <small>Нет открытых окон</small>}
        </div>}
        {desktop.windows.map(id => {
            const target = pawns.find(t => t.id === id);
            const item = apps.find(application => application.key === id);
            return <div key={id} className="tablet-window" hidden={id !== active}>
                {target ? <Dossier pawn={target} roomName={room.name} isGm={isGm} userId={player.userId} abilities={player.abilities}
                    active={id === active} requestNotes={player.notesRequested && requested === id} /> : item?.render?.(props, id === active)}
            </div>;
        })}
        <footer>
            <button aria-label="Назад" onClick={() => {
                if (desktop.history.length) send({ type: "back" });
                else player.minimize();
            }}><TableIcon name="prev" /></button>
            <button aria-label="Главная" onClick={() => show("home")}><TableIcon name="home" /></button>
            <button aria-label="Открытые окна" onClick={() => show("windows")}><TableIcon name="windows" /></button>
        </footer>
    </div>
    </NotesWorkspace>;
}
