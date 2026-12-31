import { emitToken } from "@/ws/token-visibility.js";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { requireAuth } from "@/auth/middleware.js";
import { clearAllDrawings } from "@/services/drawing.service.js";
import { deleteMarker, getMarkersByRoom } from "@/services/marker.service.js";
import { toTokenDto } from "@/services/token.service.js";
import {
    createRoom,
    deleteOwnedRoom,
    leaveRoom,
    getUserRooms,
    getRoomById,
    joinRoom,
    RoomError,
    setRoomPinned,
} from "@/services/room.service.js";

const createRoomSchema = z.object({
    name: z.string().trim().min(1).max(50),
    description: z.string().trim().max(500).optional(),
    coverUrl: z.string().regex(/^\/uploads\/[0-9a-f-]{36}\.(?:png|jpg|webp|gif)$/).optional(),
});

const joinRoomSchema = z.object({
    shortId: z.string().min(1).max(20),
    role: z.enum(["gm", "player"]).optional(),
});

export async function registerRoomRoutes(app: FastifyInstance): Promise<void>
{
    /**
     * POST /api/rooms — создать комнату.
     */
    app.post("/api/rooms", { preHandler: [requireAuth] }, async (request, reply) =>
    {
        const parsed = createRoomSchema.safeParse(request.body);

        if (!parsed.success)
        {
            return reply.code(400).send({
                error: "INVALID_BODY",
                message: parsed.error.message,
            });
        }

        const userId = request.user!.sub;
        const room = await createRoom(userId, parsed.data);

        return reply.code(201).send(room);
    });

    /**
     * GET /api/rooms — список моих комнат.
     */
    app.get("/api/rooms", { preHandler: [requireAuth] }, async (request, reply) =>
    {
        const userId = request.user!.sub;
        const rooms = await getUserRooms(userId);

        return reply.send(rooms);
    });

    /**
     * POST /api/rooms/join — присоединиться к комнате по shortId.
     */
    app.post("/api/rooms/join", { preHandler: [requireAuth] }, async (request, reply) =>
    {
        const parsed = joinRoomSchema.safeParse(request.body);

        if (!parsed.success)
        {
            return reply.code(400).send({
                error: "INVALID_BODY",
                message: parsed.error.message,
            });
        }

        const userId = request.user!.sub;

        try
        {
            const room = await joinRoom(userId, parsed.data.shortId);

            return reply.send(room);
        }
        catch (err)
        {
            if (err instanceof RoomError)
            {
                return reply.code(404).send({
                    error: err.code,
                    message: err.message,
                });
            }

            throw err;
        }
    });

    app.patch<{ Params: { id: string } }>(
        "/api/rooms/:id/pin",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const id = z.uuid().safeParse(request.params.id);
            const body = z.object({ pinned: z.boolean() }).safeParse(request.body);

            if (!id.success || !body.success)
            {
                return reply.code(400).send({ error: "INVALID_BODY", message: "Некорректный запрос" });
            }

            const updated = await setRoomPinned(request.user!.sub, id.data, body.data.pinned);

            if (!updated)
            {
                return reply.code(404).send({ error: "ROOM_NOT_FOUND", message: "Комната не найдена" });
            }

            return reply.send(body.data);
        },
    );

    app.delete<{ Params: { id: string } }>(
        "/api/rooms/:id",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const roomId = z.uuid().safeParse(request.params.id);
            if (!roomId.success || !(await deleteOwnedRoom(request.user!.sub, roomId.data)))
            {
                return reply.code(404).send({ error: "ROOM_NOT_FOUND", message: "Комната не найдена" });
            }

            const channel = `room:${roomId.data}`;
            clearAllDrawings(roomId.data);
            for (const marker of getMarkersByRoom(roomId.data))
            {
                deleteMarker(roomId.data, marker.id);
            }
            app.io.to(channel).emit("error", { code: "ROOM_NOT_FOUND", message: "Комната удалена" });
            app.io.in(channel).socketsLeave(channel);

            return reply.send({ ok: true });
        },
    );

    app.delete<{ Params: { id: string } }>(
        "/api/rooms/:id/membership",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const roomId = z.uuid().safeParse(request.params.id);
            const userId = request.user!.sub;
            const tokens = roomId.success ? await leaveRoom(userId, roomId.data) : null;
            if (!roomId.success || !tokens)
            {
                return reply.code(404).send({ error: "ROOM_NOT_FOUND", message: "Участие в комнате не найдено" });
            }

            const channel = `room:${roomId.data}`;
            const connected = await app.io.in(channel).fetchSockets();
            for (const socket of connected)
            {
                if (socket.data.userId === userId)
                {
                    socket.emit("error", { code: "NOT_A_MEMBER", message: "Вы вышли из комнаты" });
                    await socket.leave(channel);
                }
            }
            app.io.to(channel).emit("member:online-changed", { userId, isOnline: false });
            app.io.to(channel).emit("room:user-left", { userId, membershipRemoved: true });
            for (const token of tokens)
            {
                emitToken(app.io, toTokenDto(token));
            }

            return reply.send({ ok: true });
        },
    );

    /**
     * GET /api/rooms/:id — детали комнаты.
     */
    app.get<{ Params: { id: string } }>(
        "/api/rooms/:id",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const userId = request.user!.sub;

            try
            {
                const data = await getRoomById(userId, request.params.id);

                if (!data.isMember)
                {
                    return reply.code(404).send({ error: "ROOM_NOT_FOUND", message: "Комната не найдена" });
                }
                return reply.send(data);
            }
            catch (err)
            {
                if (err instanceof RoomError)
                {
                    return reply.code(404).send({
                        error: err.code,
                        message: err.message,
                    });
                }

                throw err;
            }
        },
    );
}