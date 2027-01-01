import { useLayoutEffect, useRef, useState } from "react";
import { Layer, Line, Rect, Stage } from "react-konva";

import { BASE_TOKEN_SIZE_PX, DEFAULT_SCENE_WIDTH as W, DEFAULT_SCENE_HEIGHT as H, type Token } from "@gm-table/shared";

import BackgroundLayer from "../scene/layers/BackgroundLayer.js";
import Pawn from "../scene/Token.js";

interface Props {
    image: string | null;
    tokens: Token[];
    selected?: Token;
    select: (id?: string) => void;
    onMove: (id: string, x: number, y: number) => void;
    onMenu: (id: string, x: number, y: number) => void;
}

const gridStep = 72;
const lines: number[][] = [];
for (let x = gridStep; x < W; x += gridStep) lines.push([x, 0, x, H]);
for (let y = gridStep; y < H; y += gridStep) lines.push([0, y, W, y]);

export default function EditorMap({ image, tokens, selected, select, onMove, onMenu }: Props) {
    const [move, setMove] = useState(false);
    const [grid, setGrid] = useState(true);
    const [zoom, setZoom] = useState(100);
    const viewport = useRef<HTMLDivElement>(null);
    const [fit, setFit] = useState(0);
    const scale = fit * zoom / 100;
    const side = selected ? (BASE_TOKEN_SIZE_PX * selected.size + 16) * scale : 0;
    useLayoutEffect(() => {
        const node = viewport.current;
        if (!node) return;
        const observer = new ResizeObserver(() => {
            setFit(Math.min(node.offsetWidth / W, node.offsetHeight / H));
        });
        observer.observe(node);
        return () => observer.disconnect();
    }, []);
    useLayoutEffect(() => {
        const node = viewport.current;
        if (!node) return;
        node.scrollLeft = (node.scrollWidth - node.clientWidth) / 2;
        node.scrollTop = (node.scrollHeight - node.clientHeight) / 2;
    }, [scale]);

    return <>
        <main className="editor-map" ref={viewport}>
            {scale > 0 && <Stage width={W * scale} height={H * scale}
                onClick={e => { if (e.evt.button === 0) select(); }} onTap={() => select()}>
                <BackgroundLayer width={W * scale} height={H * scale}
                    imageUrl={image ? (import.meta.env.VITE_API_URL ?? "") + image : null} />
                {grid && <Layer listening={false} scaleX={scale} scaleY={scale}>
                    {lines.map((points, index) => <Line key={index} points={points} stroke="#ffffff26" strokeWidth={1} strokeScaleEnabled={false} />)}
                </Layer>}
                <Layer>
                    {tokens.map(token => <Pawn key={token.id} token={token} isGm isOwn={false} scale={scale}
                        statusHighlight={false} editor={{ move, select }} onMove={onMove} onContextMenu={onMenu} />)}
                    {selected && <Rect listening={false} x={selected.x / 100 * W * scale - side / 2}
                        y={selected.y / 100 * H * scale - side / 2} width={side} height={side}
                        stroke="#8dc9ff" strokeWidth={2} cornerRadius={8 * scale} />}
                </Layer>
            </Stage>}
        </main>
        <footer>
            <button aria-pressed={!move} onClick={() => setMove(false)}>Выделение</button>
            <button aria-pressed={move} onClick={() => setMove(true)}>Перемещение</button>
            <button aria-pressed={grid} onClick={() => setGrid(!grid)}>Сетка</button>
            <div className="editor-zoom">
                <button aria-label="Уменьшить" disabled={zoom <= 50} onClick={() => setZoom(zoom - 25)}>−</button>
                <button aria-label="Сбросить масштаб" onClick={() => setZoom(100)}>{zoom} %</button>
                <button aria-label="Увеличить" disabled={zoom >= 200} onClick={() => setZoom(zoom + 25)}>+</button>
            </div>
        </footer>
    </>;
}
