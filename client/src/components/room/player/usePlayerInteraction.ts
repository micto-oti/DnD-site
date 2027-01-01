import { useEffect, useReducer, useRef, useState } from "react";

import type { Token } from "@gm-table/shared";

import { initialInteraction, inspect, interaction, visibleOnTable, type Abilities } from "./interaction.js";

import { useUiStore } from "@/store/ui.store.js";

export function usePlayerInteraction(roomId: string | undefined, tokens: Token[], userId: string | null, isGm: boolean, abilities?: Abilities) {
    const [state, dispatch] = useReducer(interaction, initialInteraction);
    const [error, setError] = useState("");
    const [pending, setPending] = useState(false);
    const lock = useRef(false);
    const suppressUntil = useRef(0);
    const tool = useUiStore(s => s.activeTool);
    const view = inspect(state, tokens, userId, abilities, isGm);
    const { selected, active } = view;

    useEffect(() => {
        dispatch({ type: "reset" });
        useUiStore.getState().resetTool();
        setError("");
    }, [roomId]);

    useEffect(() => {
        if (roomId) dispatch({ type: "sync", ids: new Set(tokens.filter(t => visibleOnTable(t, isGm)).map(t => t.id)) });
    }, [roomId, tokens, isGm]);

    useEffect(() => {
        if (state.activeAbilityId && (!active || tool)) dispatch({ type: "aim", id: null });
        if (tool) dispatch({ type: "hover", id: null });
    }, [active, tool, state.activeAbilityId]);

    function aim(id: string | null) {
        if (lock.current) return;
        setError("");
        if (id && !view.cards.some(card => card.id === id)) return;
        useUiStore.getState().resetTool();
        dispatch({ type: "aim", id: id === active?.id ? null : id });
    }

    async function apply(target: string) {
        if (!abilities || !active || !selected || lock.current || !abilities.canTarget(selected.id, active.id, target)) return;
        lock.current = true;
        setPending(true);
        setError("");
        try {
            await abilities.apply(selected.id, active.id, target);
            dispatch({ type: "aim", id: null });
        } catch (reason) {
            setError(reason instanceof Error ? reason.message : "Не удалось применить способность");
        } finally {
            lock.current = false;
            setPending(false);
        }
    }

    function inputBlocked() {
        return tool || state.dragging || lock.current || performance.now() < suppressUntil.current;
    }

    function click(id: string | null, openDossier = false) {
        if (inputBlocked()) return;
        if (state.activeAbilityId) {
            if (id) {
                suppressUntil.current = performance.now() + 450;
                void apply(id);
            }
            return;
        }
        if (id && openDossier) dispatch({ type: "dossier", id });
        else dispatch({ type: "select", id });
    }

    return {
        ...view, userId, abilities, pending, error, aim,
        tabletOpen: state.tabletOpen,
        notesRequested: state.notesRequested,
        openNotes: (id: string) => dispatch({ type: "notes", id }),
        resume: () => dispatch({ type: "resume" }),
        minimize: () => dispatch({ type: "minimize" }),
        canvas: {
            selectedId: selected?.id,
            targeting: Boolean(active || pending),
            hover: (id: string | null) => { if (!tool) dispatch({ type: "hover", id }); },
            drag: (dragging: boolean) => dispatch({ type: "drag", active: dragging }),
            canMark: () => !inputBlocked() && !state.activeAbilityId,
            click,
        },
    };
}

export type PlayerInteraction = ReturnType<typeof usePlayerInteraction>;
