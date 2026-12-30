type AssetName = "logo" | "editor" | "gm" | "player" | "add" | "search" | "filters";

const paths = {
    more: <><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></>,
    pin: <><path d="M8 3h8l-1 6 3 4v2H6v-2l3-4z"/><path d="M12 15v6"/></>,
    info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
    trash: <><path d="M3 6h18m-14 0 1 15h8l1-15M9 6V3h6v3m-5 4v7m4-7v7"/></>,
    leave: <><path d="M11 4H4v16h7m3-12 4 4-4 4m-5-4h9"/></>,
    image: <><rect x="3" y="4" width="18" height="16" rx="2"/><path d="m4 17 6-6 4 4 2-2 4 4"/></>,
    check: <path d="m5 12 4 4L19 6"/>,
};

export function LobbyIcon({ name }: { name: AssetName | keyof typeof paths }): React.JSX.Element {
    if (name in paths) {
        return <svg className="lobby-icon" viewBox="0 0 24 24" width="20" height="20"
            fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"
            aria-hidden="true">{paths[name as keyof typeof paths]}</svg>;
    }

    return <img className="lobby-icon" src={`/lobby/${name}.svg`} alt="" />;
}
