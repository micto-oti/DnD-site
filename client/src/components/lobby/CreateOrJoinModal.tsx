import { useState } from "react";

import Button from "@/components/common/Button.js";
import Input from "@/components/common/Input.js";
import Modal from "@/components/common/Modal.js";
import type { CreateRoomInput } from "@gm-table/shared";

import CreateRoomModal from "./CreateRoomModal.js";

interface CreateOrJoinModalProps {
    onClose: () => void;
    onCreate: (input: CreateRoomInput) => Promise<void>;
    onJoin: (shortId: string) => Promise<void>;
    inviteId: string;
}

export default function CreateOrJoinModal({ onClose, onCreate, onJoin, inviteId }: CreateOrJoinModalProps): React.JSX.Element {
    const [create, setCreate] = useState(false);
    const [shortId, setShortId] = useState(inviteId);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>();

    async function submit(event: React.FormEvent): Promise<void> {
        event.preventDefault();
        if (loading) return;

        setLoading(true);
        setError(undefined);
        try {
            await onJoin(shortId.trim().toLowerCase());
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось присоединиться");
        } finally {
            setLoading(false);
        }
    }

    if (create) {
        return <CreateRoomModal onClose={onClose} onBack={() => setCreate(false)} onCreate={onCreate} />;
    }

    return (
        <Modal open onClose={() => { if (!loading) onClose(); }} title="Добавить комнату" size="compact" closeButton={!loading} className="lobby-dialog">
            <form onSubmit={submit} className="gm-form lobby-join-form">
                <label className="gm-field">
                    Короткий ID
                    <Input value={shortId} autoComplete="off" placeholder="Введи ID комнаты" maxLength={20}
                        disabled={loading} aria-invalid={Boolean(error)} onChange={(event) => {
                            setShortId(event.target.value);
                            setError(undefined);
                        }} />
                </label>
                {error && <p className="gm-error" role="alert">{error}</p>}
                <Button type="submit" variant="quiet" disabled={loading || !shortId.trim()}>
                    {loading ? "Подключение…" : "Присоединиться"}
                </Button>
                <div className="lobby-dialog-footer">
                    <Button disabled={loading} onClick={() => setCreate(true)}>Создать комнату</Button>
                </div>
            </form>
        </Modal>
    );
}
