import { useEffect, useState } from "react";

import { updateMe } from "@/api/users.js";
import Button from "@/components/common/Button.js";
import Input from "@/components/common/Input.js";
import Modal from "@/components/common/Modal.js";
import type { User } from "@gm-table/shared";

interface ProfileModalProps
{
    open: boolean;
    user: User | null;
    onClose: () => void;
    onUpdate: (user: User) => void;
    onLogout?: () => void;
}

function ProfileModal({
    open,
    user,
    onClose,
    onUpdate,
    onLogout,
}: ProfileModalProps): React.JSX.Element | null
{
    const [nickname, setNickname] = useState("");
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() =>
    {
        if (open && user)
        {
            setNickname(user.nickname);
            setError(null);
        }
    }, [open, user]);

    if (!user)
    {
        return null;
    }

    const handleSubmit = async (e: React.FormEvent): Promise<void> =>
    {
        e.preventDefault();
        setError(null);
        setLoading(true);

        try
        {
            const updated = await updateMe({ nickname });

            onUpdate(updated);
            onClose();
        }
        catch (err)
        {
            setError(err instanceof Error ? err.message : "Ошибка");
        }
        finally
        {
            setLoading(false);
        }
    };

    return (
        <Modal open={open} onClose={onClose} title="Профиль">
            <form onSubmit={handleSubmit} className="gm-form">
                <label className="gm-field">
                    Email
                    <Input
                        type="text"
                        value={user.email}
                        disabled
                    />
                </label>

                <label className="gm-field">
                    Ник
                    <Input
                        type="text"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        minLength={3}
                        maxLength={20}
                        required
                        disabled={loading}
                    />
                </label>

                {error && <div className="gm-error" role="alert">{error}</div>}

                <div className="gm-form-actions">
                    {onLogout && <Button variant="quiet" disabled={loading} onClick={onLogout}>Выйти</Button>}
                    <Button type="button" onClick={onClose} disabled={loading} variant="quiet">
                        Отмена
                    </Button>
                    <Button type="submit" disabled={loading} variant="primary">
                        {loading ? "Сохранение..." : "Сохранить"}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

export default ProfileModal;