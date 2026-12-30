import { useState } from "react";

import Button from "@/components/common/Button.js";
import Modal from "@/components/common/Modal.js";
import type { LobbyRoom } from "@gm-table/shared";

import { onlineText, RoomCover } from "./RoomCard.js";

interface RoomPropertiesProps {
    room: LobbyRoom;
    busy: boolean;
    onClose: () => void;
    onPin: () => void;
    onRemove?: () => void;
    error?: string;
}

export default function RoomProperties({ room, busy, onClose, onPin, onRemove, error }: RoomPropertiesProps): React.JSX.Element {
    const [copied, setCopied] = useState(false);
    const inviteUrl = new URL("/lobby", window.location.origin);
    inviteUrl.searchParams.set("join", room.shortId);

    return (
        <Modal open onClose={onClose} ariaLabel="Свойства комнаты" closeButton className="lobby-properties">
            <RoomCover key={room.coverUrl} url={room.coverUrl} />
            <div className="lobby-properties-content">
                <p className="lobby-properties-label">Свойства комнаты</p>
                <h2>{room.name}</h2>
                {room.description && <p className="lobby-room-description">{room.description}</p>}
                <dl>
                    <div><dt>Ваша роль</dt><dd>{room.role === "gm" ? "ГМ" : "Игрок"}</dd></div>
                    <div><dt>Сейчас в комнате</dt><dd>{onlineText(room.onlineCount)}</dd></div>
                    <div><dt>Закрепление</dt><dd>{room.pinned ? "Да" : "Нет"}</dd></div>
                </dl>
                <div className="lobby-invite">
                    <label className="gm-field">Ссылка-приглашение<input className="gm-input" readOnly value={inviteUrl.href}
                        onFocus={(event) => event.target.select()} /></label>
                    {navigator.clipboard && <Button variant="quiet" onClick={() => {
                        void navigator.clipboard.writeText(inviteUrl.href).then(() => setCopied(true), () => setCopied(false));
                    }}>{copied ? "Скопировано" : "Копировать"}</Button>}
                </div>
                {error && <p className="gm-error" role="alert">{error}</p>}
                <div className="lobby-dialog-footer gm-form-actions">
                    {onRemove && <button className="lobby-danger" type="button" disabled={busy} onClick={onRemove}>
                        {room.role === "gm" ? "Удалить комнату" : "Выйти из комнаты"}
                    </button>}
                    <Button disabled={busy} onClick={onPin}>{room.pinned ? "Открепить" : "Закрепить"}</Button>
                </div>
            </div>
        </Modal>
    );
}
