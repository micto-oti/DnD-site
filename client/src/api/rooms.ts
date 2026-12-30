import type { CreateRoomInput, LobbyRoom, Role, Room } from "@gm-table/shared";

import { apiFetch } from "./client.js";

/**
 * Создать комнату.
 */
export async function createRoom(input: CreateRoomInput): Promise<Room>
{
    return await apiFetch<Room>("/api/rooms", {
        method: "POST",
        body: JSON.stringify(input),
    });
}

/**
 * Список моих комнат.
 */
export async function getRooms(signal?: AbortSignal): Promise<LobbyRoom[]>
{
    return await apiFetch<LobbyRoom[]>("/api/rooms", { signal });
}

/**
 * Присоединиться к комнате по shortId.
 */
export async function joinRoom(shortId: string, role?: Role): Promise<Room>
{
    return await apiFetch<Room>("/api/rooms/join", {
        method: "POST",
        body: JSON.stringify({ shortId, role }),
    });
}

export async function pinRoom(roomId: string, pinned: boolean): Promise<{ pinned: boolean }>
{
    return await apiFetch(`/api/rooms/${roomId}/pin`, {
        method: "PATCH",
        body: JSON.stringify({ pinned }),
    });
}

export async function removeLobbyRoom(roomId: string, mode: "delete" | "leave"): Promise<void>
{
    const path = `/api/rooms/${roomId}${mode === "leave" ? "/membership" : ""}`;
    await apiFetch(path, { method: "DELETE" });
}
