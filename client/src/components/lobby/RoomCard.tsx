import { Link } from "react-router-dom";

import type { PopoverAnchor } from "@/components/common/Popover.js";
import type { LobbyRoom } from "@gm-table/shared";

import { LobbyIcon } from "./LobbyIcon.js";

export function onlineText(count: number): string {
    return count ? `${count} онлайн` : "Никого онлайн";
}

export function RoomCover({ url }: { url: string | null }): React.JSX.Element {
    const src = url ? `${import.meta.env.VITE_API_URL}${url}` : null;
    return (
        <div className="lobby-cover" aria-hidden="true">
            <LobbyIcon name="image" />
            {src && <img src={src} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />}
        </div>
    );
}

interface RoomCardProps {
    room: LobbyRoom;
    onMenu: (room: LobbyRoom, anchor: PopoverAnchor) => void;
    menuOpen: boolean;
}

export default function RoomCard({ room, onMenu, menuOpen }: RoomCardProps): React.JSX.Element {
    const gm = room.role === "gm";
    return (
        <article className="lobby-card" onContextMenu={(event) => {
            event.preventDefault();
            onMenu(room, { x: event.clientX, y: event.clientY });
        }}>
            <Link to={`/room/${room.id}`} className="lobby-card-link">
                <RoomCover key={room.coverUrl} url={room.coverUrl} />
                <div className="lobby-card-body">
                    <h2>{room.name}</h2>
                    <div className="lobby-card-meta">
                        <span className={gm ? "lobby-role-gm" : ""}>
                            <LobbyIcon name={gm ? "gm" : "player"} />{gm ? "ГМ" : "Игрок"}
                        </span>
                        <span><i className={room.onlineCount ? "lobby-online" : ""} />{onlineText(room.onlineCount)}</span>
                    </div>
                </div>
            </Link>
            {room.pinned && <span className="lobby-card-pin" aria-label="Закреплено"><LobbyIcon name="pin" /></span>}
            <button type="button" className="lobby-card-menu" aria-label={`Меню комнаты ${room.name}`}
                aria-expanded={menuOpen} onClick={(event) => {
                    onMenu(room, { element: event.currentTarget, gap: 8 });
                }}>
                <LobbyIcon name="more" />
            </button>
        </article>
    );
}
