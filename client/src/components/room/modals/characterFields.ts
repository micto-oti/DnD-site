import type { DossierField, LibraryCharacter, PortraitSettings, Token, UpdateTokenInput } from "@gm-table/shared";

// The standard room preset exposes the fields the current token API can persist.
export const standardFields = [
    { key: "level", label: "Уровень", initial: "1", kind: "number" },
    { key: "hp", current: "hpCurrent", max: "hpMax", label: "Здоровье", initial: "10 / 10", kind: "scale" },
    { key: "experience", label: "Опыт", initial: "0", kind: "number" },
    { key: "sp", current: "spCurrent", max: "spMax", label: "SP", initial: "45 / 45", kind: "scale" },
] as const;

export type FieldValues = Record<typeof standardFields[number]["key"], string>;

export function initialValues(): FieldValues {
    return Object.fromEntries(standardFields.map(f => [f.key, f.initial])) as FieldValues;
}

function integer(text: string, label: string) {
    const value = Number(text);
    if (!/^-?\d+$/.test(text.trim()) || !Number.isInteger(value) || value < -2147483648 || value > 2147483647) {
        throw new Error(label + " — введите целое число");
    }
    return value;
}

function scale(text: string, label: string) {
    const parts = text.split("/");
    if (parts.length !== 2) throw new Error(label + " — укажите текущее значение и максимум через /");
    return parts.map(part => integer(part, label));
}

export function parseValues(values: FieldValues) {
    const [hpCurrent, hpMax] = scale(values.hp, "Здоровье");
    const [spCurrent, spMax] = scale(values.sp, "SP");
    return {
        level: integer(values.level, "Уровень"),
        experience: integer(values.experience, "Опыт"),
        hpCurrent, hpMax, spCurrent, spMax,
    };
}

// Project only compatible values into the active form. Zero is a valid resource.
export function libraryValues(entry: LibraryCharacter): FieldValues {
    const values = initialValues();
    if (entry.level !== null) values.level = String(entry.level);
    if (entry.experience !== null) values.experience = String(entry.experience);
    for (const key of ["hp", "sp"] as const) {
        const [current, max] = values[key].split(" / ");
        values[key] = [entry[key === "hp" ? "hpCurrent" : "spCurrent"] ?? current,
            entry[key === "hp" ? "hpMax" : "spMax"] ?? max].join(" / ");
    }
    return values;
}

export const visibilityLabels: Record<DossierField, string> = {
    faction: "Фракция", factionRole: "Статус во фракции", hp: "Здоровье",
    sp: "SP", level: "Уровень", experience: "Опыт",
};

export function sheetValues(token: Token) {
    return {
        name: token.name, faction: token.faction ?? "", factionRole: token.factionRole ?? "",
        color: token.color, size: token.size, imageUrl: token.imageUrl,
        hiddenFields: token.hiddenFields ?? [],
        portrait: token.portrait ?? { active: 0, useForPawn: true, variants: [] } as PortraitSettings,
        level: String(token.level ?? ""), experience: String(token.experience ?? ""),
        hpCurrent: String(token.hpCurrent ?? ""), hpMax: String(token.hpMax ?? ""),
        spCurrent: String(token.spCurrent ?? ""), spMax: String(token.spMax ?? ""),
    };
}

type Sheet = ReturnType<typeof sheetValues>;
export type SheetDraft = { before: Partial<Sheet>; changes: Partial<Sheet> };
export const cleanSheet: SheetDraft = { before: {}, changes: {} };

function equal(a: unknown, b: unknown) {
    return a === b || JSON.stringify(a) === JSON.stringify(b);
}

// Untouched values always come from the latest token, even in a folded dossier.
export function changeSheet(draft: SheetDraft, current: Sheet, patch: Partial<Sheet>): SheetDraft {
    const before = { ...draft.before };
    const changes = { ...draft.changes };
    for (const key of Object.keys(patch) as (keyof Sheet)[]) {
        if (equal(patch[key], current[key])) {
            delete before[key];
            delete changes[key];
        } else {
            if (!(key in before)) Object.assign(before, { [key]: current[key] });
            Object.assign(changes, { [key]: patch[key] });
        }
    }
    return { before, changes };
}

export function sheetPatch(token: Token, draft: SheetDraft, isGm: boolean) {
    const current = sheetValues(token);
    const patch: UpdateTokenInput = {};
    const conflicts: string[] = [];
    for (const key of Object.keys(draft.changes) as (keyof Sheet)[]) {
        if (key === "hiddenFields" && !isGm) continue;
        const raw = draft.changes[key];
        if (raw === undefined || equal(raw, current[key])) continue;
        let value: unknown = raw;
        if (typeof raw === "string" && key !== "imageUrl" && key !== "color") {
            const text = raw.trim();
            if (key === "name" && !text) throw new Error("Укажите имя персонажа");
            const field = standardFields.find(f => f.kind === "scale" ? f.current === key || f.max === key : f.key === key);
            value = !text ? null : field ? integer(text, field.label) : text;
        }
        if (!equal(draft.before[key], current[key])) conflicts.push(key);
        Object.assign(patch, { [key]: value });
    }
    return { patch, conflicts };
}
