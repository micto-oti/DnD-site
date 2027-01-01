import type { Token } from "@gm-table/shared";

// Only pass actions and responses the server has disclosed to this viewer.
// The provider owns target validation and dispatch, never the canvas.
export interface Ability {
    id: string;
    name: string;
    detail?: string;
    range?: string;
    passive?: boolean;
}

export interface Abilities {
    list: (pawnId: string) => readonly Ability[];
    canTarget: (actorId: string, abilityId: string, targetId: string) => boolean;
    counter: (fromId: string, toId: string) => Ability | undefined;
    apply: (actorId: string, abilityId: string, targetId: string) => Promise<void>;
}

export interface Interaction {
    selectedId: string | null;
    hoveredId: string | null;
    activeAbilityId: string | null;
    dragging: boolean;
    dossierId: string | null;
    notesRequested: boolean;
    tabletOpen: boolean;
}

export const initialInteraction: Interaction = {
    selectedId: null, hoveredId: null, activeAbilityId: null, dragging: false, dossierId: null, notesRequested: false, tabletOpen: false,
};

type Event =
    | { type: "hover" | "select" | "aim"; id: string | null }
    | { type: "dossier" | "notes"; id: string }
    | { type: "drag"; active: boolean }
    | { type: "minimize" | "reset" | "resume" }
    | { type: "sync"; ids: Set<string> };

export function interaction(state: Interaction, event: Event): Interaction {
    switch (event.type) {
        case "reset": return initialInteraction;
        case "sync": {
            const valid = (id: string | null) => id && event.ids.has(id) ? id : null;
            const selectedId = valid(state.selectedId);
            const hoveredId = valid(state.hoveredId);
            const dossierId = valid(state.dossierId);
            if (selectedId === state.selectedId && hoveredId === state.hoveredId && dossierId === state.dossierId) return state;
            return { ...state, hoveredId, selectedId, dossierId, notesRequested: Boolean(dossierId) && state.notesRequested, activeAbilityId: selectedId ? state.activeAbilityId : null };
        }
        case "drag": return { ...state, dragging: event.active, hoveredId: null };
        case "hover": return state.dragging || state.tabletOpen ? state : { ...state, hoveredId: event.id };
        case "aim": return { ...state, activeAbilityId: event.id };
        case "resume": return state.activeAbilityId ? state : { ...state, tabletOpen: true, dossierId: null, notesRequested: false, hoveredId: null };
        case "minimize": return { ...state, tabletOpen: false, dossierId: null, notesRequested: false, hoveredId: null };
        case "notes":
            if (state.dragging || state.activeAbilityId) return state;
            return { ...state, hoveredId: null, tabletOpen: true, dossierId: event.id, notesRequested: true };
        case "select":
        case "dossier":
            if (state.dragging || state.activeAbilityId) return state;
            return { ...state, selectedId: event.id, hoveredId: null, tabletOpen: event.type === "dossier", notesRequested: false, dossierId: event.type === "dossier" ? event.id : null };
    }
}

export function canTakeNotes(token: Pick<Token, "ownerId">, userId: string | null) {
    return Boolean(userId && token.ownerId && token.ownerId !== userId);
}

export function visibleOnTable(token: Token, isGm: boolean) {
    return isGm || !token.ownerId || token.isOnline;
}

export function inspect(state: Interaction, tokens: Token[], userId: string | null, abilities?: Abilities, isGm = false) {
    const find = (id: string | null) => tokens.find(t => t.id === id && visibleOnTable(t, isGm));
    const selected = find(state.selectedId);
    const hovered = find(state.hoveredId);
    const cards = selected && userId && selected.ownerId === userId
        ? abilities?.list(selected.id).filter(a => !a.passive) ?? [] : [];
    const active = cards.find(card => card.id === state.activeAbilityId);
    const counter = active && selected && hovered ? abilities?.counter(hovered.id, selected.id) : undefined;
    return { selected, hovered, dossier: find(state.dossierId), cards, active, counter };
}
