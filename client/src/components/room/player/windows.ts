export interface Desktop {
    active: string;
    history: string[];
    windows: string[];
}

export const home: Desktop = { active: "home", history: [], windows: [] };

type Navigation =
    | { type: "show"; key: string }
    | { type: "close"; key: string }
    | { type: "back" }
    | { type: "refresh"; available: Set<string> };

function system(key: string) {
    return key === "home" || key === "windows";
}

export function navigate(state: Desktop, event: Navigation): Desktop {
    const { active, windows, history } = state;
    if (event.type === "show") {
        const { key } = event;
        if (key === active) return state;
        return {
            active: key,
            windows: system(key) || windows.includes(key) ? windows : [...windows, key],
            history: [...history.filter(id => id !== active && id !== key), active],
        };
    }
    if (event.type === "back") {
        return { ...state, active: history.at(-1) ?? "home", history: history.slice(0, -1) };
    }
    const keep = (id: string) => system(id) || (event.type === "close" ? id !== event.key : event.available.has(id));
    const remaining = windows.filter(keep);
    if (remaining.length === windows.length) return state;
    const previous = history.filter(keep);
    return {
        active: keep(active) ? active : previous.pop() ?? "home",
        windows: remaining,
        history: previous,
    };
}
