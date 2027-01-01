import { portraitUrl, type Token } from "@gm-table/shared";

import type { SocketServer } from "./index.js";

// A room's GM and a pawn's owner retain full control and read access.
export function visibleToken(token: Token, userId: string, isGm: boolean): Token {
    if (isGm || token.ownerId === userId || (!token.hiddenFields?.length && !token.portrait)) return token;
    const { hiddenFields, ...visible } = token;
    // Only send the images currently displayed in the dossier and on the map.
    if (token.portrait) {
        visible.imageUrl = portraitUrl(token);
        const { useForPawn, pawnImageUrl } = token.portrait;
        visible.portrait = { useForPawn, active: 0, variants: [] };
        if (!useForPawn && pawnImageUrl) visible.portrait.pawnImageUrl = pawnImageUrl;
    }
    for (const field of hiddenFields ?? []) {
        if (field === "hp") visible.hpCurrent = visible.hpMax = null;
        else if (field === "sp") visible.spCurrent = visible.spMax = null;
        else visible[field] = null;
    }
    return visible;
}

// Only the server joins an authenticated GM to this channel.
export function gmChannel(roomId: string) {
    return "gm:" + roomId;
}

function* viewers(io: SocketServer, roomId: string) {
    for (const id of io.sockets.adapter.rooms.get("room:" + roomId) ?? []) {
        const socket = io.sockets.sockets.get(id);
        if (socket) yield { socket, isGm: socket.rooms.has(gmChannel(roomId)) };
    }
}

export function emitToken(io: SocketServer, token: Token, event: "token:updated" | "token:created" = "token:updated") {
    if (!token.hiddenFields?.length && !token.portrait) {
        io.to("room:" + token.roomId).emit(event, { token });
        return;
    }
    for (const { socket, isGm } of viewers(io, token.roomId)) {
        socket.emit(event, { token: visibleToken(token, socket.data.userId, isGm) });
    }
}

export function emitRecentered(io: SocketServer, roomId: string, tokens: Token[]) {
    for (const { socket, isGm } of viewers(io, roomId)) {
        socket.emit("tokens:recentered", {
            tokens: tokens.map(token => visibleToken(token, socket.data.userId, isGm)),
        });
    }
}
