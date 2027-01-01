import assert from "node:assert/strict";
import { test } from "node:test";

import jwt from "@fastify/jwt";
import type { PrismaClient } from "@prisma/client";
import Fastify from "fastify";

test("the library copies only the authenticated member's own main character", async () => {
    const tokenId = "86c1568d-4c12-4aa3-93e6-a33bba05f841";
    const source = { name: "Scout", hpCurrent: 0 };
    const records: { userId: string; name: string; hpCurrent: number }[] = [];
    const fake = {
        token: {
            findFirst({ where, select }: { where: Record<string, unknown>; select: Record<string, boolean> }) {
                assert.equal(where.id, tokenId);
                assert.equal(where.isMain, true);
                assert.deepEqual(where.room, { members: { some: { userId: where.ownerId } } });
                for (const key of ["id", "statuses", "hiddenFields", "ownerId", "assetId", "roomId", "x", "y"]) {
                    assert.equal(select[key], undefined);
                }
                return where.ownerId === "owner" ? source : null;
            },
        },
        libraryCharacter: {
            create({ data }: { data: typeof records[number] }) {
                records.push(data);
                return { id: "copy", ...data };
            },
            findMany({ where }: { where: { userId: string } }) {
                return records.filter(item => item.userId === where.userId);
            },
        },
    };
    (globalThis as unknown as { prisma: PrismaClient }).prisma = fake as unknown as PrismaClient;
    const { registerCharacterRoutes } = await import("../src/api/character.routes.js");
    const app = Fastify();
    await app.register(jwt, { secret: "character-library-test-only" });
    registerCharacterRoutes(app);
    const url = "/api/characters";
    const headers = (sub: string) => ({ authorization: "Bearer " + app.jwt.sign({ sub }) });
    const post = (user: string, extra = {}) => app.inject({
        method: "POST", url, headers: headers(user), payload: { tokenId, ...extra },
    });
    try {
        assert.equal((await app.inject({ method: "GET", url })).statusCode, 401);
        assert.equal((await post("other")).statusCode, 404);
        assert.equal((await post("owner", { userId: "other" })).statusCode, 400);
        assert.equal(records.length, 0);
        assert.equal((await post("owner")).statusCode, 201);
        source.name = "Changed";
        assert.deepEqual((await app.inject({ method: "GET", url, headers: headers("other") })).json(), []);
        const own = (await app.inject({ method: "GET", url, headers: headers("owner") })).json();
        assert.equal(own.length, 1);
        assert.equal(own[0].name, "Scout");
        assert.equal(own[0].hpCurrent, 0);
    } finally {
        await app.close();
    }
});
