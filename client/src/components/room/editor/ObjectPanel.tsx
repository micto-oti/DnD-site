import { useState } from "react";

import { DEFAULT_SCENE_WIDTH as W, DEFAULT_SCENE_HEIGHT as H, type Token } from "@gm-table/shared";

import TableIcon from "../table/TableIcon.js";

import type { Draft, Field } from "./draft.js";

import Button from "@/components/common/Button.js";

interface Props {
    tokens: Token[];
    selected?: Token;
    draft?: Draft;
    select: (id: string) => void;
    edit: (id: string, changes: Partial<Record<Field, string>>) => void;
    add: () => void;
    discard: (id: string) => void;
    error?: string;
    onMenu: (id: string, x: number, y: number) => void;
}

export default function ObjectPanel({ tokens, selected, draft, select, edit, add, discard, error, onMenu }: Props) {
    const [tab, setTab] = useState("Объекты");
    const [query, setQuery] = useState("");
    const [collapsed, setCollapsed] = useState(new Set<string>());
    const groups = new Map<string, Token[]>();
    const search = query.trim().toLocaleLowerCase("ru");
    for (const token of tokens) {
        const label = token.faction ?? "";
        if (!(token.name + " " + label).toLocaleLowerCase("ru").includes(search)) continue;
        const group = groups.get(label);
        if (group) group.push(token);
        else groups.set(label, [token]);
    }
    function toggle(label: string) {
        const next = new Set(collapsed);
        if (!next.delete(label)) next.add(label);
        setCollapsed(next);
    }
    function input(field: Field, label: string, type = "text", min?: number, max?: number) {
        if (!selected) return null;
        const value = field === "x" || field === "y"
            ? Math.round(selected[field] / 100 * (field === "x" ? W : H)) : selected[field];
        return <label>{label}
            <input type={type} min={min} max={max} step={type === "number" ? "any" : undefined}
                maxLength={field === "name" ? 50 : 100} value={draft?.[field]?.text ?? value ?? ""}
                onChange={event => edit(selected.id, { [field]: event.target.value })} />
        </label>;
    }

    return <aside className="editor-panel">
        <nav aria-label="Разделы редактора">
            {["Объекты", "Группы", "Поля"].map(label =>
                <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}
        </nav>
        <input type="search" className="gm-input" placeholder="Поиск по сцене" aria-label="Поиск по сцене"
            value={query} onChange={e => setQuery(e.target.value)} />
        <div className="editor-list">
            {!groups.size && <p>{search ? "Нет совпадений" : "Нет объектов"}</p>}
            {Array.from(groups, ([label, items]) => {
                const open = Boolean(search) || !collapsed.has(label);
                return <div key={label}>
                    <button className="editor-group" aria-expanded={open} onClick={() => toggle(label)}>
                        <TableIcon name="next" /><span>{label || "Без фракции"}</span>
                        {tab === "Группы" && <small>{items.length}</small>}
                    </button>
                    {open && items.map(t => <button key={t.id} aria-pressed={selected?.id === t.id}
                        onClick={() => select(t.id)} onContextMenu={e => {
                            e.preventDefault();
                            onMenu(t.id, e.clientX, e.clientY);
                        }}><span>{t.name}</span></button>)}
                </div>;
            })}
        </div>
        {selected && <section className="editor-properties">
            <h2>{selected.name}</h2>
            {tab === "Объекты" && <>
                {input("x", "Позиция X", "number", 0, W)}
                {input("y", "Позиция Y", "number", 0, H)}
                {input("size", "Размер", "number", 0.5, 4)}
            </>}
            {tab === "Группы" && <>
                {input("faction", "Фракция")}
                {input("factionRole", "Должность")}
            </>}
            {tab === "Поля" && <>
                {input("name", "Имя")}
                {input("color", "Цвет", "color")}
                {input("faction", "Фракция")}
                {input("factionRole", "Должность")}
            </>}
            {draft && <button className="editor-reset" onClick={() => discard(selected.id)}>Сбросить изменения</button>}
        </section>}
        {error && <p className="gm-error" role="alert">{error}</p>}
        <Button variant="primary" onClick={add}><TableIcon name="plus" />Добавить объект</Button>
    </aside>;
}
