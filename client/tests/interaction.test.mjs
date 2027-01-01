import assert from "node:assert/strict";
import test from "node:test";

import { canTakeNotes, initialInteraction, inspect, interaction } from "../src/components/room/player/interaction.ts";

const pawns = [
    { id: "a", ownerId: "user", isOnline: true },
    { id: "b", ownerId: null },
];
const provider = {
    list: () => [{ id: "one" }, { id: "two", passive: true }],
    counter: (from, to) => from === "b" && to === "a" ? { id: "response" } : undefined,
};
const selected = interaction(initialInteraction, { type: "select", id: "a" });

test("temporary hover keeps the acting pawn and its action cards", () => {
    const hover = interaction(selected, { type: "hover", id: "b" });
    const view = inspect(hover, pawns, "user", provider);
    assert.equal(view.selected.id, "a");
    assert.equal(view.hovered.id, "b");
    assert.deepEqual(view.cards.map(card => card.id), ["one"]);
    assert.deepEqual(interaction(hover, { type: "hover", id: null }), selected);
    assert.deepEqual(interaction(hover, { type: "select", id: null }), initialInteraction);
});

test("viewing a pawn cannot grant control or invent abilities", () => {
    assert.equal(inspect(selected, pawns, "other", provider).cards.length, 0);
    assert.equal(inspect(selected, pawns, "user").cards.length, 0);
    assert.equal(inspect(selected, pawns, "user", provider).counter, undefined);
});

test("aiming takes priority over selection and dossier, handles loss of actor", () => {
    const aiming = interaction(selected, { type: "aim", id: "one" });
    const hover = interaction(aiming, { type: "hover", id: "b" });
    assert.equal(inspect(hover, pawns, "user", provider).counter.id, "response");
    assert.equal(inspect(hover, pawns, "other", provider).active, undefined);
    for (const type of ["select", "dossier"]) assert.equal(interaction(hover, { type, id: "b" }), hover);
    assert.equal(interaction(hover, { type: "sync", ids: new Set(["b"]) }).activeAbilityId, null);
});

test("dragging does not open a dossier or change selection", () => {
    const drag = interaction(selected, { type: "drag", active: true });
    assert.equal(interaction(drag, { type: "dossier", id: "b" }), drag);
    assert.equal(interaction(drag, { type: "select", id: "b" }), drag);
    assert.deepEqual(interaction(drag, { type: "drag", active: false }), selected);
});

test("the same tablet respects pawn visibility for GM and player", () => {
    const offline = [{ ...pawns[0], isOnline: false }];
    const state = interaction(selected, { type: "dossier", id: "a" });
    assert.equal(inspect(state, offline, "viewer").dossier, undefined);
    const gm = inspect(state, offline, "gm", provider, true);
    assert.equal(gm.dossier.id, "a");
    assert.equal(gm.selected.id, "a");
    assert.equal(gm.cards.length, 0);
});

test("private notes target another player's pawn and leave the acting pawn selected", () => {
    assert.equal(canTakeNotes(pawns[0], "user"), false);
    assert.equal(canTakeNotes(pawns[1], "user"), false);
    assert.equal(canTakeNotes(pawns[0], null), false);
    assert.equal(canTakeNotes(pawns[0], "other"), true);
    const notes = interaction(selected, { type: "notes", id: "b" });
    assert.equal(notes.selectedId, "a");
    assert.equal(notes.dossierId, "b");
    assert.equal(notes.tabletOpen, true);
    assert.equal(notes.notesRequested, true);
    assert.deepEqual(interaction(notes, { type: "minimize" }), selected);
    const targeting = interaction(selected, { type: "aim", id: "one" });
    assert.equal(interaction(targeting, { type: "notes", id: "b" }), targeting);
    const dragging = interaction(selected, { type: "drag", active: true });
    assert.equal(interaction(dragging, { type: "notes", id: "b" }), dragging);
});
