import assert from "node:assert/strict";
import test from "node:test";

import { home, navigate } from "../src/components/room/player/windows.ts";

function open(state, key) {
    return navigate(state, { type: "show", key });
}

test("reopening a dossier focuses the original instance and home keeps all tasks", () => {
    const stack = ["a", "notes", "home", "b", "windows", "a"].reduce(open, home);
    assert.deepEqual(stack.windows, ["a", "notes", "b"]);
    assert.equal(stack.active, "a");
    assert.equal(navigate(stack, { type: "back" }).active, "windows");
    assert.equal(open(stack, "a"), stack);
});

test("back cannot restore a closed dossier or a pawn no longer available", () => {
    const stack = ["a", "b", "notes", "windows"].reduce(open, home);
    const closed = navigate(stack, { type: "close", key: "a" });
    const updated = navigate(closed, { type: "refresh", available: new Set(["notes"]) });
    assert.deepEqual(updated.windows, ["notes"]);
    assert.deepEqual(updated.history, ["home", "notes"]);
    const notes = navigate(updated, { type: "back" });
    assert.equal(notes.active, "notes");
    assert.deepEqual(navigate(notes, { type: "close", key: "notes" }), home);
});
