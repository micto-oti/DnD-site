import { useEffect, useRef, useState } from "react";

import { uploadFile } from "@/api/upload.js";
import Button from "@/components/common/Button.js";
import Input from "@/components/common/Input.js";
import Modal from "@/components/common/Modal.js";
import type { CreateRoomInput } from "@gm-table/shared";

import { LobbyIcon } from "./LobbyIcon.js";

interface CreateRoomModalProps {
    onClose: () => void;
    onBack: () => void;
    onCreate: (input: CreateRoomInput) => Promise<void>;
}

export default function CreateRoomModal({ onClose, onBack, onCreate }: CreateRoomModalProps): React.JSX.Element {
    const [name, setName] = useState("");
    const [description, setDescription] = useState("");
    const [cover, setCover] = useState<File>();
    const [previewUrl, setPreviewUrl] = useState<string>();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string>();
    const uploaded = useRef<{ file: File; url: string } | undefined>(undefined);

    useEffect(() => {
        if (!cover) return;
        const url = URL.createObjectURL(cover);
        setPreviewUrl(url);
        return () => URL.revokeObjectURL(url);
    }, [cover]);

    async function submit(event: React.FormEvent): Promise<void> {
        event.preventDefault();
        if (loading || !name.trim()) return;

        setLoading(true);
        setError(undefined);
        try {
            if (cover && uploaded.current?.file !== cover) {
                const { url } = await uploadFile(cover);
                uploaded.current = { file: cover, url };
            }
            await onCreate({ name: name.trim(), description: description.trim(), coverUrl: uploaded.current?.url });
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось создать комнату");
        } finally {
            setLoading(false);
        }
    }

    return (
        <Modal open onClose={() => { if (!loading) onClose(); }} title="Создать комнату" size="large" closeButton={!loading} className="lobby-dialog">
            <form onSubmit={submit} className="gm-form">
                <div className="lobby-create-grid">
                    <div className="gm-field">
                        <span>Обложка</span>
                        <label className="lobby-cover-picker">
                            {previewUrl ? <img src={previewUrl} alt="Предпросмотр обложки" /> : <LobbyIcon name="image" />}
                            <span>{previewUrl ? "Заменить изображение" : "Выбрать изображение"}</span>
                            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" disabled={loading}
                                onChange={(event) => { const file = event.target.files?.[0]; if (file) setCover(file); }} />
                        </label>
                        {!previewUrl && <p>Без картинки останется заглушка.</p>}
                    </div>
                    <div className="gm-form">
                        <label className="gm-field">
                            Название комнаты
                            <Input value={name} onChange={(event) => setName(event.target.value)} required
                                placeholder="Название комнаты" maxLength={50} disabled={loading} />
                        </label>
                        <label className="gm-field">
                            Описание
                            <Input value={description} onChange={(event) => setDescription(event.target.value)}
                                placeholder="Необязательно" maxLength={500} disabled={loading} />
                        </label>
                        <label className="gm-field">
                            Пресет
                            <select className="gm-input" defaultValue="standard" disabled={loading}>
                                <option value="standard">Стандартный</option>
                            </select>
                        </label>
                        <p className="gm-field">Игра начнётся на пустой сцене.</p>
                    </div>
                </div>
                {error && <p className="gm-error" role="alert">{error}</p>}
                <div className="gm-form-actions lobby-dialog-footer">
                    <Button onClick={onBack} disabled={loading}>Назад</Button>
                    <Button type="submit" variant="primary" disabled={loading || !name.trim()}>
                        {loading ? "Создание…" : "Создать"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}
