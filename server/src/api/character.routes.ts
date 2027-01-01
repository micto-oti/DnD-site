import type { FastifyInstance } from "fastify";
import { z } from "zod";

import type { LibraryCharacter } from "@gm-table/shared";

import { requireAuth } from "@/auth/middleware.js";
import { prisma } from "@/db/prisma.js";

const fields = {
    name: true, imageUrl: true, color: true, size: true, faction: true, factionRole: true,
    hpCurrent: true, hpMax: true, spCurrent: true, spMax: true, level: true, experience: true,
} as const satisfies Record<Exclude<keyof LibraryCharacter, "id">, true>;
const select = { id: true, ...fields } as const;
const source = z.object({ tokenId: z.string().uuid() }).strict();

export function registerCharacterRoutes(app: FastifyInstance) {
    app.get("/api/characters", { preHandler: [requireAuth] }, async request => {
        return prisma.libraryCharacter.findMany({
            where: { userId: request.user.sub }, select, orderBy: { createdAt: "desc" },
        });
    });

    app.post("/api/characters", { preHandler: [requireAuth] }, async (request, reply) => {
        const input = source.safeParse(request.body);
        if (!input.success) return reply.code(400).send({ message: "Неверный идентификатор персонажа" });
        const userId = request.user.sub;
        const character = await prisma.token.findFirst({
            where: {
                id: input.data.tokenId, ownerId: userId, isMain: true,
                room: { members: { some: { userId } } },
            },
            select: fields,
        });
        if (!character) return reply.code(404).send({ message: "Свой персонаж в комнате не найден" });
        const saved = await prisma.libraryCharacter.create({ data: { userId, ...character }, select });
        return reply.code(201).send(saved);
    });
}
