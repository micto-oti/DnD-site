import assert from "node:assert/strict";
import test from "node:test";

import { initialValues, libraryValues, parseValues } from "../src/components/room/modals/characterFields.ts";

test("the standard character form preserves existing default values", () => {
    assert.deepEqual(parseValues(initialValues()), {
        hpCurrent: 10, hpMax: 10, spCurrent: 45, spMax: 45, level: 1, experience: 0,
    });
});

test("resource pairs keep zero and reject incomplete or out-of-range numbers", () => {
    const draft = { ...initialValues(), hp: "0/12", sp: "3 / 10", level: "4" };
    assert.deepEqual(parseValues(draft), {
        hpCurrent: 0, hpMax: 12, spCurrent: 3, spMax: 10, level: 4, experience: 0,
    });
    for (const hp of ["3 /", "1", "/2", "1 / 2 / 3", "1.5 / 2", "2147483648 / 0"]) {
        assert.throws(() => parseValues({ ...draft, hp }), /Здоровье/);
    }
});

test("the library projection preserves zero and does not mutate the original", () => {
    const template = Object.freeze({ hpCurrent: 0, hpMax: 33, spCurrent: 5, spMax: 9, level: null, experience: 0 });
    const copy = libraryValues(template);
    assert.deepEqual(copy, { hp: "0 / 33", sp: "5 / 9", level: "1", experience: "0" });
    copy.hp = "9 / 33";
    assert.equal(template.hpCurrent, 0);
});
