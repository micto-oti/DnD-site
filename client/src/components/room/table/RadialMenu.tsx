import TableIcon from "./TableIcon.js";
import { sections, type Section } from "./ToolWindow.js";

const items = ["draw", "assets", "scenes", "statuses", "notes"] as const;

function point(degrees: number, radius: number) {
    const angle = degrees * Math.PI / 180;
    return { left: 160 - radius * Math.cos(angle), top: 160 - radius * Math.sin(angle) };
}

function sector(index: number) {
    const angle = index * 36;
    const a = point(angle + 0.6, 159);
    const b = point(angle + 35.4, 159);
    const c = point(angle + 34.8, 80);
    const d = point(angle + 1.2, 80);
    return "path('M" + a.left + " " + a.top + " A159 159 0 0 1 " + b.left + " " + b.top
        + " L" + c.left + " " + c.top + " A80 80 0 0 0 " + d.left + " " + d.top + "Z')";
}

interface Props {
    anchor: { x: number; y: number } | null;
    active: Section | null;
    onSelect: (section: Section) => void;
    onToggle: () => void;
}

export default function RadialMenu({ anchor, active, onSelect, onToggle }: Props) {
    return <div className="table-radial" style={anchor ? { left: anchor.x, bottom: "auto", top: anchor.y - 160 } : undefined}>
        {anchor && <div className="table-fan">
            {items.map((item, index) => <button key={item} aria-label={sections[item]} aria-pressed={active === item}
                style={{ clipPath: sector(index) }} onClick={() => onSelect(item)}>
                <span style={point(index * 36 + 18, 119)}><TableIcon name={item} /></span>
            </button>)}
        </div>}
        <button className="table-trigger" onClick={onToggle} aria-label="Меню инструментов" aria-expanded={Boolean(anchor)} aria-keyshortcuts="Q">
            <TableIcon name={anchor ? "close" : "tools"} />
        </button>
    </div>;
}
