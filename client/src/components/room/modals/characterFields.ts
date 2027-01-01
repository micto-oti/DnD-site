import type { LibraryCharacter } from "@gm-table/shared";

// The standard room preset exposes the fields the current token API can persist.
export const standardFields = [
    { key: "level", label: "Уровень", initial: "1", kind: "number" },
    { key: "hp", label: "Здоровье", initial: "10 / 10", kind: "scale" },
    { key: "experience", label: "Опыт", initial: "0", kind: "number" },
    { key: "sp", label: "SP", initial: "45 / 45", kind: "scale" },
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
