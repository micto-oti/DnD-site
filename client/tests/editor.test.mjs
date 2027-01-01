import assert from "node:assert/strict";
import test from "node:test";

import { change, preview } from "../src/components/room/editor/draft.ts";

const initial = { name: "A", x: 50, y: 30, size: 1, faction: null };
const view = (draft, token = initial) => preview(token, draft, 1920, 1080);

test("only edited fields are converted to room percentages", () => {
    const draft = change({}, initial, { x: "900", y: "648", size: "1.5" });
    const incoming = { ...initial, name: "B", faction: "C" };
    const result = view(draft, incoming);
    assert.deepEqual(result.patch, { x: 46.875, y: 60, size: 1.5 });
    assert.equal(result.token.name, "B");
    assert.equal(result.token.faction, "C");
    assert.equal(result.error, "");
});

test("do not overwrite new server positions without checking them", () => {
    const draft = change({}, initial, { x: "960", y: "540" });
    const moved = { ...initial, y: 20 };
    assert.ok(view(draft, moved).error);
    const revised = change(draft, moved, { y: "270" });
    assert.deepEqual(view(revised, moved).patch, { y: 25 });
    assert.equal(view(revised, moved).error, "");
    assert.deepEqual(view(revised, { ...moved, y: 25 }).patch, {});
});

test("invalid inputs do not break the preview or send invalid coordinates", () => {
    for (const edit of [{ x: "-1" }, { y: "1081" }, { size: "" }, { size: "5" }, { name: " " }]) {
        const result = view(change({}, initial, edit));
        assert.ok(result.error);
        assert.deepEqual(result.token, initial);
        assert.deepEqual(result.patch, {});
    }
});
