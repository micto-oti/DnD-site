import { Prisma } from "@prisma/client";
import type { FastifyInstance } from "fastify";
import { z } from "zod";

import { DOSSIER_FIELDS } from "@gm-table/shared";

import { requireAuth } from "@/auth/middleware.js";
import { prisma } from "@/db/prisma.js";
import { portraitSchema } from "@/services/portrait.js";
import {
    createToken,
    deleteToken,
    getTokensByRoom,
    updateToken,
    TokenError,
} from "@/services/token.service.js";
import { emitToken, visibleToken } from "@/ws/token-visibility.js";

const createTokenSchema = z.object({
    faction: z.string().trim().max(100).nullable().optional(),
    factionRole: z.string().trim().max(100).nullable().optional(),
    name: z.string().min(1).max(50),
    imageUrl: z.string().optional(),
    x: z.number().min(0).max(100).optional(),
    y: z.number().min(0).max(100).optional(),
    size: z.number().min(0.5).max(4).optional(),
    color: z.string().optional(),
    ownerId: z.string().nullable().optional(),
    isMain: z.boolean().optional(),
    hpCurrent: z.number().int().optional(),
    hpMax: z.number().int().optional(),
    spCurrent: z.number().int().optional(),
    spMax: z.number().int().optional(),
    level: z.number().int().optional(),
    experience: z.number().int().optional(),
});

const updateTokenSchema = z.object({
    portrait: portraitSchema.optional(),
    hiddenFields: z.array(z.enum(DOSSIER_FIELDS)).max(DOSSIER_FIELDS.length).optional(),
    faction: z.string().trim().max(100).nullable().optional(),
    factionRole: z.string().trim().max(100).nullable().optional(),
    name: z.string().min(1).max(50).optional(),
    imageUrl: z.string().nullable().optional(),
    x: z.number().min(0).max(100).optional(),
    y: z.number().min(0).max(100).optional(),
    size: z.number().min(0.5).max(4).optional(),
    color: z.string().optional(),
    ownerId: z.string().nullable().optional(),
    hpCurrent: z.number().int().nullable().optional(),
    hpMax: z.number().int().nullable().optional(),
    spCurrent: z.number().int().nullable().optional(),
    spMax: z.number().int().nullable().optional(),
    level: z.number().int().nullable().optional(),
    experience: z.number().int().nullable().optional(),
});

// Only compare fields the dossier is editing. Movement must not invalidate a draft.
const patchTokenSchema = updateTokenSchema.extend({
    expected: updateTokenSchema.omit({ x: true, y: true, ownerId: true }).extend({
        portrait: portraitSchema.nullable().optional(),
    }).optional(),
});

const moveTokenSchema = z.object({
    x: z.number().min(0).max(100),
    y: z.number().min(0).max(100),
});

/**
 * Проверяет, что пользователь — участник комнаты.
 */
async function ensureMember(userId: string, roomId: string): Promise<boolean>
{
    const member = await prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId, userId } },
    });

    return member !== null;
}

/**
 * Проверяет, что пользователь — ГМ комнаты.
 */
async function ensureGm(userId: string, roomId: string): Promise<boolean>
{
    const member = await prisma.roomMember.findUnique({
        where: { roomId_userId: { roomId, userId } },
    });

    return member?.role === "gm";
}

export async function registerTokenRoutes(app: FastifyInstance): Promise<void>
{
    /**
     * GET /api/rooms/:roomId/tokens
     */
    app.get<{ Params: { roomId: string } }>(
        "/api/rooms/:roomId/tokens",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const userId = request.user!.sub;
            const { roomId } = request.params;

            if (!(await ensureMember(userId, roomId)))
            {
                return reply.code(403).send({
                    error: "NOT_A_MEMBER",
                    message: "Вы не участник комнаты",
                });
            }

            const tokens = await getTokensByRoom(roomId);

            const gm = await ensureGm(userId, roomId);
            return reply.send(tokens.map(token => visibleToken(token, userId, gm)));
        },
    );

    /**
     * POST /api/rooms/:roomId/tokens
     *
     * - ГМ может создавать любые токены.
     * - Игрок может создать только свой главный токен (isMain: true, ownerId: self),
     *   и только если у него ещё нет главного токена в комнате.
     */
    app.post<{ Params: { roomId: string } }>(
        "/api/rooms/:roomId/tokens",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const userId = request.user!.sub;
            const { roomId } = request.params;

            if (!(await ensureMember(userId, roomId)))
            {
                return reply.code(403).send({
                    error: "NOT_A_MEMBER",
                    message: "Вы не участник комнаты",
                });
            }

            const parsed = createTokenSchema.safeParse(request.body);

            if (!parsed.success)
            {
                return reply.code(400).send({
                    error: "INVALID_BODY",
                    message: parsed.error.message,
                });
            }

            const isGm = await ensureGm(userId, roomId);

            // Игрок может создавать только свой главный токен
            if (!isGm)
            {
                const isOwnMain =
                    parsed.data.isMain === true &&
                    (parsed.data.ownerId === userId || parsed.data.ownerId === undefined);

                if (!isOwnMain)
                {
                    return reply.code(403).send({
                        error: "FORBIDDEN",
                        message: "Только ГМ может создавать токены",
                    });
                }
            }

            // Принудительно ставим ownerId = userId для игрока
            const input = { ...parsed.data };

            if (!isGm)
            {
                input.ownerId = userId;
                input.isMain = true;
            }

            try {
                const token = await createToken(roomId, input);
                emitToken(app.io, token, "token:created");
                return reply.code(201).send(token);
            } catch (error) {
                if (error instanceof TokenError) {
                    return reply.code(error.code === "ALREADY_EXISTS" ? 409 : 400)
                        .send({ error: error.code, message: error.message });
                }
                throw error;
            }
        },
    );

    /**
     * PATCH /api/tokens/:id
     *
     * - ГМ может редактировать любые токены.
     * - Владелец — только свои.
     */
    app.patch<{ Params: { id: string } }>(
        "/api/tokens/:id",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const userId = request.user!.sub;

            const token = await prisma.token.findUnique({
                where: { id: request.params.id },
            });

            if (!token)
            {
                return reply.code(404).send({
                    error: "TOKEN_NOT_FOUND",
                    message: "Токен не найден",
                });
            }

            const isGm = await ensureGm(userId, token.roomId);
            const isOwner = token.ownerId === userId;

            if (!isGm && (!isOwner || !(await ensureMember(userId, token.roomId))))
            {
                return reply.code(403).send({
                    error: "FORBIDDEN",
                    message: "Вы не можете редактировать этот токен",
                });
            }

            const parsed = patchTokenSchema.safeParse(request.body);

            if (!parsed.success)
            {
                return reply.code(400).send({
                    error: "INVALID_BODY",
                    message: parsed.error.message,
                });
            }

            try
            {
                if (!isGm && (parsed.data.hiddenFields !== undefined || parsed.data.ownerId !== undefined)) {
                    return reply.code(403).send({ error: "FORBIDDEN", message: "Только ГМ может менять владельца и видимость полей" });
                }
                const { expected, ...patch } = parsed.data;
                const { portrait, hiddenFields, ...fields } = expected ?? {};
                const condition: Prisma.TokenWhereInput = { ...fields, ownerId: token.ownerId };
                if (hiddenFields) {
                    const same = DOSSIER_FIELDS.every(key => hiddenFields.includes(key) === token.hiddenFields.includes(key));
                    if (!same) throw new TokenError("TOKEN_CONFLICT", "Видимость полей изменилась. Проверьте правки");
                    condition.hiddenFields = { equals: token.hiddenFields };
                }
                if (portrait !== undefined) condition.portrait = { equals: portrait ?? Prisma.DbNull };
                const updated = await updateToken(token.id, patch, isGm, expected ? condition : undefined);

                emitToken(app.io, updated);
                return reply.send(updated);
            }
            catch (err)
            {
                if (err instanceof TokenError)
                {
                    return reply.code(err.code === "TOKEN_CONFLICT" ? 409 : 400).send({
                        error: err.code,
                        message: err.message,
                    });
                }

                throw err;
            }
        },
    );

    /**
     * POST /api/tokens/:id/move
     */
    app.post<{ Params: { id: string } }>(
        "/api/tokens/:id/move",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const userId = request.user!.sub;

            const token = await prisma.token.findUnique({
                where: { id: request.params.id },
            });

            if (!token)
            {
                return reply.code(404).send({
                    error: "TOKEN_NOT_FOUND",
                    message: "Токен не найден",
                });
            }

            const isGm = await ensureGm(userId, token.roomId);
            const isOwner = token.ownerId === userId;

            if (!isGm && (!isOwner || !(await ensureMember(userId, token.roomId))))
            {
                return reply.code(403).send({
                    error: "FORBIDDEN",
                    message: "Вы не можете двигать этот токен",
                });
            }

            const parsed = moveTokenSchema.safeParse(request.body);

            if (!parsed.success)
            {
                return reply.code(400).send({
                    error: "INVALID_BODY",
                    message: parsed.error.message,
                });
            }

            const updated = await updateToken(token.id, parsed.data);
            app.io.to(`room:${token.roomId}`).emit("token:moved", { tokenId: token.id, x: updated.x, y: updated.y });
            return reply.send(updated);
        },
    );

    /**
     * DELETE /api/tokens/:id
     *
     * - Токен игрока (isMain: true) — удалить нельзя.
     * - Токен ГМа — может удалить только ГМ.
     */
    app.delete<{ Params: { id: string } }>(
        "/api/tokens/:id",
        { preHandler: [requireAuth] },
        async (request, reply) =>
        {
            const userId = request.user!.sub;

            const token = await prisma.token.findUnique({
                where: { id: request.params.id },
            });

            if (!token)
            {
                return reply.code(404).send({
                    error: "TOKEN_NOT_FOUND",
                    message: "Токен не найден",
                });
            }

            const isGm = await ensureGm(userId, token.roomId);

            if (!isGm)
            {
                return reply.code(403).send({
                    error: "FORBIDDEN",
                    message: "Только ГМ может удалять токены",
                });
            }

            if (token.isMain) {
                return reply.code(403).send({
                    error: "FORBIDDEN",
                    message: "Нельзя удалить главный токен игрока",
                });
            }

            try
            {
                await deleteToken(token.id);
                app.io.to(`room:${token.roomId}`).emit("token:deleted", { tokenId: token.id });

                return reply.send({ ok: true });
            }
            catch (err)
            {
                if (err instanceof TokenError)
                {
                    return reply.code(400).send({
                        error: err.code,
                        message: err.message,
                    });
                }

                throw err;
            }
        },
    );
}