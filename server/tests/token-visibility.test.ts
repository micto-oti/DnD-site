import assert from "node:assert/strict";
import test from "node:test";

import type { Token } from "@gm-table/shared";

import { visibleToken } from "../src/ws/token-visibility.js";

const token: Token = {
    id: "pawn", roomId: "room", name: "Scout", imageUrl: null, assetId: null,
    hpCurrent: 4, hpMax: 10, spCurrent: 1, spMax: 12, level: 2, experience: 101,
    faction: "North", factionRole: "Guard", ownerId: "owner", isMain: true, isOnline: true,
    size: 1, color: "#ffffff", statuses: [], x: 25, y: 30, createdAt: "", updatedAt: "",
};

test("visibility defaults to public and preserves the original for the owner and GM", () => {
    assert.equal(visibleToken(token, "viewer", false), token);
    const privatePawn: Token = { ...token, hiddenFields: ["hp", "level", "factionRole"] };
    const filtered = visibleToken(privatePawn, "viewer", false);
    assert.deepEqual(filtered, { ...token, hpCurrent: null, hpMax: null, level: null, factionRole: null });
    assert.equal(visibleToken(privatePawn, "owner", false), privatePawn);
    assert.equal(visibleToken(privatePawn, "gm", true), privatePawn);
    assert.equal(privatePawn.hpCurrent, 4);
});

test("unowned tokens mask each configured field and both sides of resource pairs", () => {
    const filtered = visibleToken({ ...token, ownerId: null, hiddenFields: ["sp", "faction", "experience"] }, "viewer", false);
    assert.deepEqual(filtered, { ...token, ownerId: null, spCurrent: null, spMax: null, faction: null, experience: null });
});
