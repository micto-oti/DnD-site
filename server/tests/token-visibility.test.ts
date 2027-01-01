import assert from "node:assert/strict";
import test from "node:test";

import { pawnPortraitUrl, portraitUrl, type Token } from "@gm-table/shared";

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

test("viewers receive the active portrait without private variants", () => {
    const pawn = { ...token, imageUrl: "/original", portrait: { active: 1, useForPawn: false,
        variants: [{ name: "Other", imageUrl: "/shown" }, { name: "Unused", imageUrl: "/secret" }] } };
    const viewer = visibleToken(pawn, "viewer", false);
    assert.equal(viewer.imageUrl, "/shown");
    assert.deepEqual(viewer.portrait, { active: 0, useForPawn: false, variants: [] });
    assert.equal(visibleToken(pawn, "owner", false), pawn);
    assert.equal(visibleToken(pawn, "gm", true), pawn);
});

test("portrait validation rejects invalid selections, external URLs and duplicate states", async () => {
    const { portraitSchema } = await import("../src/services/portrait.js");
    const imageUrl = "/uploads/86c1568d-4c12-4aa3-93e6-a33bba05f841.png";
    const state = { name: "Scout", imageUrl };
    const portrait = { useForPawn: true, active: 1, variants: [state] };
    assert.deepEqual(portraitSchema.parse(portrait), portrait);
    for (const invalid of [{ active: 2 }, { active: -1 }, { variants: [{ ...state, imageUrl: "https://example.test/1.jpg" }] },
        { variants: [state, { ...state, name: " scout " }] }, { variants: [{ ...state, name: "Обычное" }] }]) {
        assert.equal(portraitSchema.safeParse({ ...portrait, ...invalid }).success, false);
    }
});

test("the pawn can follow the active portrait or keep a separate map image", () => {
    const portrait = { useForPawn: false, active: 1, pawnImageUrl: "/pawn",
        variants: [{ name: "Other", imageUrl: "/profile" }] };
    const separate = { ...token, imageUrl: "/base", portrait };
    assert.equal(pawnPortraitUrl({ imageUrl: "/legacy" }), "/legacy");
    assert.equal(pawnPortraitUrl({ ...token, portrait: { ...portrait, pawnImageUrl: undefined } }), null);
    assert.equal(portraitUrl(separate), "/profile");
    assert.equal(pawnPortraitUrl(separate), "/pawn");
    assert.equal(pawnPortraitUrl({ ...separate, portrait: { ...portrait, active: 0 } }), "/pawn");
    const viewer = visibleToken(separate, "viewer", false);
    assert.equal(portraitUrl(viewer), "/profile");
    assert.equal(pawnPortraitUrl(viewer), "/pawn");
    const linked = { ...separate, portrait: { ...portrait, useForPawn: true } };
    const publicPawn = visibleToken(linked, "viewer", false);
    assert.equal(pawnPortraitUrl(publicPawn), "/profile");
    assert.equal(publicPawn.portrait?.pawnImageUrl, undefined);
    assert.equal(visibleToken(linked, "owner", false).portrait?.pawnImageUrl, "/pawn");
    assert.equal(visibleToken(linked, "gm", true).portrait?.pawnImageUrl, "/pawn");
});

test("separate pawn uploads use the same local image path rules as profile variants", async () => {
    const { portraitSchema } = await import("../src/services/portrait.js");
    const portrait = { useForPawn: false, active: 0, variants: [],
        pawnImageUrl: "/uploads/86c1568d-4c12-4aa3-93e6-a33bba05f841.webp" };
    assert.deepEqual(portraitSchema.parse(portrait), portrait);
    for (const pawnImageUrl of ["", "https://example.test/1.png", "/uploads/../a.gif", "data:image/png;base64,"]) {
        assert.equal(portraitSchema.safeParse({ ...portrait, pawnImageUrl }).success, false);
    }
});
