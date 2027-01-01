import type { Token, UpdateTokenInput } from "@gm-table/shared";

export type Field = "x" | "y" | "size" | "name" | "faction" | "factionRole" | "color";
export type Draft = Partial<Record<Field, { original: Token[Field]; text: string }>>;
export type Drafts = Record<string, Draft>;

const fieldNames: Record<Field, string> = {
    x: "Позиция X", y: "Позиция Y", size: "Размер", name: "Имя",
    faction: "Фракция", factionRole: "Должность", color: "Цвет",
};

function parse(field: Field, text: string, width: number, height: number) {
    if (field === "name") return text.trim() || undefined;
    if (field === "color") return text;
    if (field === "faction" || field === "factionRole") return text.trim() || null;
    const value = Number(text);
    if (!text.trim() || !Number.isFinite(value)) return undefined;
    if (field === "size") return value >= 0.5 && value <= 4 ? value : undefined;
    const limit = field === "x" ? width : height;
    return value >= 0 && value <= limit ? value / limit * 100 : undefined;
}

// Only the fields touched by the GM override incoming room events.
export function preview(token: Token, draft: Draft | undefined, width: number, height: number) {
    const patch: UpdateTokenInput = {};
    let error = "";
    for (const field of Object.keys(draft ?? {}) as Field[]) {
        const edit = draft?.[field];
        if (!edit) continue;
        const value = parse(field, edit.text, width, height);
        if (value === undefined) {
            error = "Проверьте поле «" + fieldNames[field] + "»";
            continue;
        }
        if (value === token[field]) continue;
        if (token[field] !== edit.original) error = "На столе изменилось поле «" + fieldNames[field] + "». Сбросьте изменения или введите значение заново";
        Object.assign(patch, { [field]: value });
    }
    return { token: { ...token, ...patch }, patch, error };
}

export function change(draft: Draft = {}, token: Token, edits: Partial<Record<Field, string>>): Draft {
    const next = { ...draft };
    for (const field of Object.keys(edits) as Field[]) {
        const text = edits[field];
        if (text !== undefined) next[field] = { original: token[field], text };
    }
    return next;
}
