const paths = {
    home: "M2 11l10-9 10 9v10h-7v-7H9v7H2z",
    windows: "M2 5h12v14H2zM18 5v14M22 5v14",
    person: "M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0M3 21v-2c0-7 18-7 18 0v2z",
    group: "M13 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21c0-9 14-9 14 0M16 4a4 4 0 0 1 0 8M18 15q4 1 4 6",
    settings: "M3 5h5m4 0h9M3 12h10m4 0h4M3 19h3m4 0h11M8 3h4v4H8zM13 10h4v4h-4zM6 17h4v4H6z",
    bag: "M4 21V10q0-5 5-5h6q5 0 5 5v11zM8 5V2h8v3M7 21v-7h10v7M8 10h8",
    draw: "M3 21l1-5L18 2l4 4L8 20z M15 5l4 4",
    line: "M3 21L21 3M5 3h16v16",
    shape: "M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0",
    text: "M2 6V3h20v3M12 3v18M8 21h8",
    eraser: "M3 14L15 2l7 7-12 12H9zM8 9l7 7M10 21h12",
    prev: "M15 5l-7 7 7 7",
    next: "M9 5l7 7-7 7",
    tools: "M9 3h6v17H9zM6 4l-4 2 4 13M18 4l4 2-4 13",
    assets: "M2 7l10-5 10 5v10l-10 5-10-5zM2 7l10 5 10-5M12 12v10",
    scenes: "M1 7l11-5 11 5-11 5zM1 12l11 5 11-5M1 17l11 5 11-5",
    statuses: "M14 1L3 14h8l-1 9 11-13h-8z",
    notes: "M2 2h20v14l-6 6H2zM16 22v-6h6M6 7h12M6 11h8",
    objects: "M12 6L2 2v16l10 4 10-4V2L12 6v16",
    play: "M6 3l15 9-15 9z",
    pause: "M8 4v16M16 4v16",
    close: "M5 5l14 14M5 19L19 5",
    minus: "M4 12h16",
    more: "M2 12h1m8.5 0h1m8.5 0h1",
    up: "M5 15l7-7 7 7",
    plus: "M12 3v18M3 12h18",
};

export default function TableIcon({ name }: { name: keyof typeof paths }) {
    return <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth={name === "more" || name === "pause" ? 3 : 1.65} strokeLinecap="round" strokeLinejoin="round">
        <path d={paths[name]} />
    </svg>;
}
