import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { me } from "@/api/auth.js";
import { ApiError, clearToken, getToken } from "@/api/client.js";
import { createRoom, getRooms, joinRoom, pinRoom, removeLobbyRoom } from "@/api/rooms.js";
import Button from "@/components/common/Button.js";
import Modal from "@/components/common/Modal.js";
import Popover, { type PopoverAnchor } from "@/components/common/Popover.js";
import CreateOrJoinModal from "@/components/lobby/CreateOrJoinModal.js";
import LobbyFilters, { type LobbySort } from "@/components/lobby/LobbyFilters.js";
import { LobbyIcon } from "@/components/lobby/LobbyIcon.js";
import RoomCard from "@/components/lobby/RoomCard.js";
import RoomProperties from "@/components/lobby/RoomProperties.js";
import ProfileModal from "@/components/profile/ProfileModal.js";
import { disconnectSocket } from "@/ws/socket.js";
import type { CreateRoomInput, LobbyRoom, User } from "@gm-table/shared";

import "./LobbyPage.css";

const filters = [["all", "Все"], ["gm", "Мои"], ["player", "Участвую"]] as const;
type Filter = (typeof filters)[number][0];
type RoomMenu = { id: string; anchor: PopoverAnchor };
const roomNames = new Intl.Collator("ru", { sensitivity: "base", numeric: true });

function errorMessage(error: unknown, fallback: string): string {
    return error instanceof ApiError ? error.message : fallback;
}

export default function LobbyPage(): React.JSX.Element {
    const [user, setUser] = useState<User>();
    const [rooms, setRooms] = useState<LobbyRoom[]>();
    const [loadError, setLoadError] = useState<string>();
    const [retry, setRetry] = useState(0);
    const [actionError, setActionError] = useState<string>();
    const [query, setQuery] = useState("");
    const [filter, setFilter] = useState<Filter>("all");
    const [sort, setSort] = useState<LobbySort>("visited");
    const [onlineOnly, setOnlineOnly] = useState(false);
    const [editorAnchor, setEditorAnchor] = useState<HTMLElement>();
    const [createOpen, setCreateOpen] = useState(false);
    const [profileOpen, setProfileOpen] = useState(false);
    const [roomMenu, setRoomMenu] = useState<RoomMenu>();
    const [propertiesId, setPropertiesId] = useState<string>();
    const [confirmId, setConfirmId] = useState<string>();
    const [busy, setBusy] = useState(false);
    const request = useRef<AbortController | null>(null);
    const navigate = useNavigate();
    const [params, setParams] = useSearchParams();
    const inviteId = params.get("join")?.trim().slice(0, 20) ?? "";

    const logout = useCallback((invite = ""): void => {
        clearToken();
        localStorage.removeItem("userId");
        disconnectSocket();
        void navigate("/login", { replace: true, state: { invite } });
    }, [navigate]);

    const refreshRooms = useCallback(async () => {
        request.current?.abort();
        const controller = new AbortController();
        request.current = controller;
        try {
            const entries = await getRooms(controller.signal);
            if (controller.signal.aborted) return;
            setRooms(entries);
            setLoadError(undefined);
        } catch (reason) {
            if (controller.signal.aborted) return;
            if (reason instanceof ApiError && reason.status === 401) {
                logout(inviteId);
                return;
            }
            setLoadError(errorMessage(reason, "Не удалось загрузить комнаты"));
        }
    }, [inviteId, logout]);

    useEffect(() => {
        if (!getToken()) {
            logout(inviteId);
            return;
        }

        let active = true;
        setLoadError(undefined);
        void me().then((currentUser) => {
            if (active) setUser(currentUser);
        }, (reason: unknown) => {
            if (!active) return;
            if (reason instanceof ApiError && reason.status === 401) logout(inviteId);
            else setLoadError(errorMessage(reason, "Не удалось загрузить профиль"));
        });

        return () => { active = false; };
    }, [inviteId, logout, retry]);

    useEffect(() => {
        if (!user) return;
        const refreshVisible = (): void => {
            if (document.visibilityState === "visible") void refreshRooms();
        };
        void refreshRooms();
        const interval = window.setInterval(refreshVisible, 15000);
        document.addEventListener("visibilitychange", refreshVisible);
        return () => {
            window.clearInterval(interval);
            document.removeEventListener("visibilitychange", refreshVisible);
            request.current?.abort();
        };
    }, [user, refreshRooms, retry]);

    const resetFilters = (): void => {
        setQuery(""); setFilter("all"); setSort("visited"); setOnlineOnly(false);
    };

    const closeCreate = (): void => {
        setCreateOpen(false);
        if (inviteId) {
            setParams((previous) => {
                const next = new URLSearchParams(previous);
                next.delete("join");
                return next;
            }, { replace: true });
        }
    };

    const search = query.trim().toLocaleLowerCase("ru");
    const visibleRooms = rooms?.filter((room) =>
        (filter === "all" || room.role === filter) &&
        (!onlineOnly || room.hasOnlinePlayers) &&
        room.name.toLocaleLowerCase("ru").includes(search),
    ).sort((a, b) => {
        const byPin = Number(b.pinned) - Number(a.pinned);
        if (byPin) return byPin;
        if (sort === "name") return roomNames.compare(a.name, b.name);
        const byDate = b.createdAt.localeCompare(a.createdAt);
        if (sort === "created") return byDate;
        return (b.lastVisitedAt ?? "").localeCompare(a.lastVisitedAt ?? "") || byDate;
    }) ?? [];

    const editable = rooms?.filter(room => room.role === "gm") ?? [];
    const menuRoom = rooms?.find(({ id }) => id === roomMenu?.id);
    const properties = rooms?.find(({ id }) => id === propertiesId);
    const confirming = rooms?.find(({ id }) => id === confirmId);

    async function togglePin(room: LobbyRoom): Promise<void> {
        if (busy) return;
        setBusy(true);
        setActionError(undefined);
        try {
            const { pinned } = await pinRoom(room.id, !room.pinned);
            request.current?.abort();
            setRooms((current) => current?.map((entry) => entry.id === room.id ? { ...entry, pinned } : entry));
            void refreshRooms();
        } catch (reason) {
            setActionError(errorMessage(reason, "Не удалось изменить закрепление"));
        } finally {
            setBusy(false);
        }
    }

    async function remove(room: LobbyRoom): Promise<void> {
        if (busy) return;
        setBusy(true);
        setActionError(undefined);
        try {
            await removeLobbyRoom(room.id, room.role === "gm" ? "delete" : "leave");
            request.current?.abort();
            setRooms((current) => current?.filter((entry) => entry.id !== room.id));
            setConfirmId(undefined);
            setPropertiesId(undefined);
            void refreshRooms();
        } catch (reason) {
            setActionError(errorMessage(reason, "Не удалось выполнить действие"));
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="lobby">
            <header className="lobby-header">
                <Link to="/lobby" className="lobby-logo" aria-label="GM Table"><LobbyIcon name="logo" /></Link>
                <button type="button" className="lobby-editor" disabled={!editable.length} aria-expanded={Boolean(editorAnchor)}
                    title={editable.length ? "Выбрать комнату для редактирования" : "Редактор доступен для своих комнат"}
                    onClick={event => setEditorAnchor(editorAnchor ? undefined : event.currentTarget)}>
                    <LobbyIcon name="editor" /> Редактор
                </button>
                {editorAnchor && <Popover label="Выберите комнату" className="lobby-context"
                    anchor={{ element: editorAnchor, gap: 12 }} onDismiss={() => setEditorAnchor(undefined)}>
                    {editable.map(room => <button key={room.id} type="button"
                        onClick={() => void navigate("/editor/" + room.id)}>{room.name}</button>)}
                </Popover>}
                {user && <button type="button" className="lobby-profile" onClick={() => setProfileOpen(true)} aria-label="Профиль">
                    <span>{user.nickname}</span><b aria-hidden="true">{Array.from(user.nickname)[0]?.toLocaleUpperCase()}</b>
                </button>}
            </header>
            <main className="lobby-main">
                <div className="lobby-tools">
                    <div className="lobby-heading"><h1>Мои комнаты</h1>{rooms && <output aria-label="Всего комнат">{rooms.length}</output>}</div>
                    <LobbyFilters query={query} onQuery={setQuery} sort={sort} onSort={setSort}
                        onlineOnly={onlineOnly} onOnline={setOnlineOnly} onReset={resetFilters} />
                </div>
                <nav className="lobby-tabs" aria-label="Комнаты по роли">
                    {filters.map(([id, title]) => (
                        <Button key={id} variant="quiet" aria-pressed={filter === id} onClick={() => setFilter(id)}>{title}</Button>
                    ))}
                </nav>
                {loadError && <p className="lobby-feedback" role="alert">{loadError} <Button onClick={() => setRetry((value) => value + 1)}>Повторить</Button></p>}
                {actionError && !properties && !confirming && <p className="gm-error lobby-feedback" role="alert">{actionError}</p>}
                {rooms ? (
                    visibleRooms.length ? <div className="lobby-grid">
                        {visibleRooms.map((room) => <RoomCard key={room.id} room={room} menuOpen={roomMenu?.id === room.id}
                            onMenu={(entry, anchor) => { setActionError(undefined); setRoomMenu({ id: entry.id, anchor }); }} />)}
                    </div> : <div className="lobby-empty">
                        <p>{rooms.length ? "Нет совпадений" : "Нет комнат"}</p>
                        {rooms.length > 0 && <Button variant="quiet" onClick={resetFilters}>Сбросить фильтры</Button>}
                    </div>
                ) : !loadError && <p className="lobby-empty" role="status">Загрузка…</p>}
            </main>

            {user && <button className="lobby-fab" type="button" onClick={() => setCreateOpen(true)} aria-label="Создать или присоединиться">
                <LobbyIcon name="add" />
            </button>}
            {user && (createOpen || inviteId) && <CreateOrJoinModal key={inviteId} onClose={closeCreate} inviteId={inviteId}
                onCreate={async (input: CreateRoomInput) => { const room = await createRoom(input); await navigate(`/room/${room.id}`); }}
                onJoin={async (shortId) => { const room = await joinRoom(shortId); await navigate(`/room/${room.id}`); }} />}
            {user && <ProfileModal user={user} open={profileOpen} onClose={() => setProfileOpen(false)} onUpdate={setUser} onLogout={() => logout()} />}

            {roomMenu && menuRoom && <Popover anchor={roomMenu.anchor} label="Действия с комнатой" className="lobby-context"
                onDismiss={() => setRoomMenu(undefined)}>
                <button type="button" onClick={() => { setPropertiesId(menuRoom.id); setRoomMenu(undefined); }}>
                    <LobbyIcon name="info" /> Свойства комнаты
                </button>
                <button type="button" disabled={busy} onClick={() => { setRoomMenu(undefined); void togglePin(menuRoom); }}>
                    <LobbyIcon name="pin" /> {menuRoom.pinned ? "Открепить" : "Закрепить"}
                </button>
                <button type="button" className="lobby-danger" onClick={() => { setConfirmId(menuRoom.id); setRoomMenu(undefined); }}>
                    <LobbyIcon name={menuRoom.role === "gm" ? "trash" : "leave"} />
                    {menuRoom.role === "gm" ? "Удалить комнату" : "Выйти из комнаты"}
                </button>
            </Popover>}
            {properties && <RoomProperties key={properties.id} room={properties} busy={busy} onClose={() => setPropertiesId(undefined)}
                onPin={() => void togglePin(properties)} onRemove={() => { setActionError(undefined); setConfirmId(properties.id); }} error={actionError} />}
            {confirming && <Modal open size="compact" title={confirming.role === "gm" ? "Удаление комнаты" : "Выход из комнаты"}
                onClose={() => { if (!busy) { setConfirmId(undefined); setActionError(undefined); } }} className="lobby-dialog">
                <div className="gm-form">
                    <p className="lobby-confirm-name">«{confirming.name}»</p>
                    <p>{confirming.role === "gm" ? "Все участники потеряют доступ к комнате. Отменить удаление будет нельзя." : "Чтобы вернуться, потребуется снова присоединиться по приглашению."}</p>
                    {actionError && <p className="gm-error" role="alert">{actionError}</p>}
                    <div className="gm-form-actions">
                        <Button autoFocus disabled={busy} onClick={() => { setConfirmId(undefined); setActionError(undefined); }}>Отмена</Button>
                        <Button variant="danger" disabled={busy} onClick={() => void remove(confirming)}>
                            {confirming.role === "gm" ? "Удалить" : "Выйти"}
                        </Button>
                    </div>
                </div>
            </Modal>}
        </div>
    );
}
