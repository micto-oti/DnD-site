import TableIcon from "./TableIcon.js";

import { useUiStore, type ActiveTool, type ToolCategory } from "@/store/ui.store.js";

const tools: [ToolCategory, ActiveTool, string][] = [
    ["draw", "freehand", "Карандаш"],
    ["line", "arrow", "Стрелка"],
    ["shape", "circle", "Фигура"],
    ["text", "text", "Текст"],
    ["eraser", "eraser", "Ластик"],
];

interface Props {
    disabled?: boolean;
    onActivate?: (category: ToolCategory) => void;
}

export default function MarkupButtons({ disabled, onActivate }: Props) {
    const category = useUiStore(state => state.activeCategory);
    const reset = useUiStore(state => state.resetTool);
    const activate = useUiStore(state => state.setActiveTool);

    return tools.map(([key, tool, title]) => (
        <button key={key} aria-label={title} aria-pressed={category === key} disabled={disabled}
            onClick={() => {
                if (category === key) reset();
                else {
                    activate(tool, key);
                    onActivate?.(key);
                }
            }}>
            <TableIcon name={key} />
        </button>
    ));
}
