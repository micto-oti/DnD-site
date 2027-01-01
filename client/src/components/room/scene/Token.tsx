import { useEffect, useState } from "react";
import { Circle, Group, Image as KonvaImage, Text } from "react-konva";

import { pawnPortraitUrl, BASE_TOKEN_SIZE_PX, DEFAULT_SCENE_WIDTH, DEFAULT_SCENE_HEIGHT, type Token as TokenType } from "@gm-table/shared";

import { visibleOnTable } from "../player/interaction.js";
import type { PlayerInteraction } from "../player/usePlayerInteraction.js";

import HpBar from "./HpBar.js";
import SpBar from "./SpBar.js";

import { useRoomStore } from "@/store/room.store.js";
import { useTokenStatusUi } from "@/store/token-status-ui.store.js";
import { useUiStore } from "@/store/ui.store.js";

const API_URL = import.meta.env.VITE_API_URL;

interface TokenProps
{
    token: TokenType;
    statusHighlight: boolean;
    scale: number;
    isOwn: boolean;
    isGm: boolean;
    editor?: { move: boolean; select: (id: string) => void };
    player?: PlayerInteraction["canvas"];
    onMove: (tokenId: string, xPercent: number, yPercent: number) => void;
    onContextMenu: (tokenId: string, x: number, y: number) => void;
}

/**
 * Один токен на сцене.
 * Слоистая структура: цветной кружок + аватар (если есть).
 * Сверху — имя, снизу — HP/SP бары.
 */
function Token({
    token,
    statusHighlight,
    scale,
    isOwn,
    isGm,
    player,
    editor,
    onMove,
    onContextMenu,
}: TokenProps): React.JSX.Element | null
{
    const [avatarImage, setAvatarImage] = useState<HTMLImageElement | null>(null);

    const avatar = pawnPortraitUrl(token);
    // Загружаем аватар
    useEffect(() =>
    {
        if (!avatar)
        {
            setAvatarImage(null);

            return;
        }

        const img = new Image();

        img.crossOrigin = "anonymous";

        img.onload = () => setAvatarImage(img);
        img.onerror = () => setAvatarImage(null);

        setAvatarImage(null);
        img.src = `${API_URL}${avatar}`;
        return () => { img.onload = null; img.onerror = null; };
    }, [avatar]);

    const cropSize = avatarImage ? Math.min(avatarImage.naturalWidth, avatarImage.naturalHeight) : 0;

    // Размеры в пикселях
    const radius = (BASE_TOKEN_SIZE_PX * token.size * scale) / 2;
    const x = (token.x / 100) * (DEFAULT_SCENE_WIDTH * scale);
    const y = (token.y / 100) * (DEFAULT_SCENE_HEIGHT * scale);

    // Прозрачность: свой токен — 100%, чужой — 60%, GM-видит всё
    const opacity = isOwn || isGm ? 1 : 0.6;

    // Размер шрифта имени — адаптивный (пропорционален размеру токена)
    const nameFontSize = Math.max(10, radius * 0.4);
    const nameOffsetY = -radius - nameFontSize - 4;

    // Обводка для аватара
    const innerRadius = radius - 3 * scale;
    const activeTool = useUiStore((s) => s.activeTool);
    const definitions = useRoomStore((state) => state.statuses);
    const openStatus = useTokenStatusUi((state) => state.open);
    const canDrag = editor ? editor.move : (isOwn || isGm) && activeTool === null && !player?.targeting;
    

    // Токен игрока, который оффлайн — не показываем
    if (!visibleOnTable(token, isGm))
    {
        return null;
    }

    const chipSize = Math.max(22, 32 * scale);
    const statusY = radius + (token.hpCurrent !== null ? 12 * scale : 0) + (token.spCurrent !== null ? 12 * scale : 0) + chipSize / 2 + 8;

    return (
        <Group
            x={x}
            y={y}
            opacity={opacity}
            draggable={canDrag}
            dragBoundFunc={(pos) =>
            {
                // pos — координаты в АБСОЛЮТНЫХ пикселях Stage
                const scaledW = DEFAULT_SCENE_WIDTH * scale;
                const scaledH = DEFAULT_SCENE_HEIGHT * scale;

                return {
                    x: Math.max(0, Math.min(scaledW, pos.x)),
                    y: Math.max(0, Math.min(scaledH, pos.y)),
                };
            }}

            onMouseEnter={() => player?.hover(token.id)}
            onMouseLeave={() => player?.hover(null)}
            onClick={event => {
                if (event.evt.button !== 0 || (!editor && (!player || activeTool))) return;
                event.cancelBubble = true;
                if (editor) editor.select(token.id);
                else player?.click(token.id, event.evt.shiftKey);
            }}
            onTap={event => {
                if (!editor && (!player || activeTool)) return;
                event.cancelBubble = true;
                if (editor) editor.select(token.id);
                else player?.click(token.id);
            }}
            onContextMenu={(e) =>
            {
                e.evt.preventDefault();

                // Если активен инструмент — не открываем меню токена
                if (activeTool !== null || player?.targeting)
                {
                    return;
                }

                e.cancelBubble = true;   // остановить всплытие на Stage

                onContextMenu(token.id, e.evt.clientX, e.evt.clientY);
            }}
            
            onDragStart={() =>
            {
                editor?.select(token.id);
                player?.drag(true);
                // Курсор "grabbing" во время перетаскивания
                if (typeof document !== "undefined")
                {
                    document.body.style.cursor = "grabbing";
                }
            }}
            
            onDragEnd={(e) =>
            {
                if (typeof document !== "undefined")
                {
                    document.body.style.cursor = "default";
                }

                player?.drag(false);
                const node = e.target;
                const newX = node.x();
                const newY = node.y();

                // Конвертируем пиксели обратно в проценты
                const xPercent = (newX / (DEFAULT_SCENE_WIDTH * scale)) * 100;
                const yPercent = (newY / (DEFAULT_SCENE_HEIGHT * scale)) * 100;

                const clampedX = Math.max(0, Math.min(100, xPercent));
                const clampedY = Math.max(0, Math.min(100, yPercent));

                // Если clamp изменил позицию — вернуть Konva-узел на место
                if (clampedX !== xPercent || clampedY !== yPercent)
                {
                    node.position({
                        x: (clampedX / 100) * (DEFAULT_SCENE_WIDTH * scale),
                        y: (clampedY / 100) * (DEFAULT_SCENE_HEIGHT * scale),
                    });
                }

                onMove(token.id, clampedX, clampedY);
            }}
        >
            {player?.selectedId === token.id && <Circle radius={radius + 7 * scale} stroke="#8dc9ff" strokeWidth={3} listening={false} />}
            {statusHighlight && <Circle radius={radius + 6} stroke="#83e9ff" strokeWidth={3} listening={false} />}
            {/* Цветной кружок */}
            <Circle radius={radius} fill={token.color} />

            {/* Аватар с белой обводкой */}
            {avatarImage && (
                <>
                    <Circle radius={innerRadius + 2 * scale} fill="white" />
                    <Group
                        clipFunc={(ctx) =>
                        {
                            ctx.beginPath();
                            ctx.arc(0, 0, innerRadius, 0, Math.PI * 2, false);
                            ctx.closePath();
                        }}
                    >
                        <KonvaImage
                            image={avatarImage}
                            crop={{
                                x: (avatarImage.naturalWidth - cropSize) / 2,
                                y: (avatarImage.naturalHeight - cropSize) / 2,
                                width: cropSize, height: cropSize,
                            }}
                            x={-innerRadius}
                            y={-innerRadius}
                            width={innerRadius * 2}
                            height={innerRadius * 2}
                        />
                    </Group>
                </>
            )}

            {/* Имя над токеном */}
            <Text
                text={token.name}
                fontSize={nameFontSize}
                fontFamily="system-ui, sans-serif"
                fill="#e8e8e8"
                y={nameOffsetY}
                width={radius * 4}
                x={-radius * 2}
                align="center"
                listening={false}
            />

            {/* HP бар */}
            {token.hpCurrent !== null && token.hpMax !== null && (
                <HpBar
                    current={token.hpCurrent}
                    max={token.hpMax}
                    radius={radius}
                    scale={scale}
                    yOffset={radius + 4 * scale}
                />
            )}

            {/* SP бар */}
            {token.spCurrent !== null && token.spMax !== null && (
                <SpBar
                    current={token.spCurrent}
                    max={token.spMax}
                    radius={radius}
                    scale={scale}
                    yOffset={radius + (token.hpCurrent !== null ? 12 * scale : 4 * scale)}
                />
            )}
            {token.statuses.map((effect, index) => {
                const definition = definitions.find((d) => d.id === effect.id);
                const label = `${definition?.name ?? "Эффект"}: сила ${effect.stacks}${effect.count !== null ? `, счётчик ${effect.count}` : ""}`;
                const columns = Math.min(4, token.statuses.length);
                return <Group key={effect.id} x={(index % 4 - (columns - 1) / 2) * (chipSize + 5)} y={statusY + Math.floor(index / 4) * (chipSize + 18)}
                    onMouseDown={(e) => { e.cancelBubble = true; }} onTouchStart={(e) => { e.cancelBubble = true; }}
                    onClick={(e) => { e.cancelBubble = true; openStatus(token.id, effect.id); }}
                    onTap={(e) => { e.cancelBubble = true; openStatus(token.id, effect.id); }}
                    onDblClick={(e) => { e.cancelBubble = true; }} onDblTap={(e) => { e.cancelBubble = true; }}
                    onMouseEnter={(e) => { const element = e.target.getStage()?.container(); if (element) { element.title = label; element.style.cursor = "pointer"; } }}
                    onMouseLeave={(e) => { const element = e.target.getStage()?.container(); if (element) { element.title = ""; element.style.cursor = "default"; } }}>
                    <Circle radius={chipSize / 2} fill="#23232b" stroke={definition?.color ?? "#aaa"} strokeWidth={2} />
                    <Text text={definition?.icon ?? "?"} x={-chipSize / 2} y={-chipSize / 2 + 2} width={chipSize} align="center" fontSize={chipSize - 5} />
                    <Text text={`${effect.stacks}${effect.count !== null ? ` / ${effect.count}` : ""}`} x={-chipSize} y={chipSize / 2 + 2} width={chipSize * 2} align="center" fill="white" fontSize={10} />
                </Group>;
            })}
        </Group>
    );
}

export default Token;