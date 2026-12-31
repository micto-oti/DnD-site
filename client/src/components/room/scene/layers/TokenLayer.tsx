import type { PlayerInteraction } from "../../player/usePlayerInteraction.js";
import { Layer } from "react-konva";

import type { Token as TokenType } from "@gm-table/shared";

import Token from "../Token.js";

interface TokenLayerProps
{
    tokens: TokenType[];
    statusTarget: string | null;
    scale: number;
    myUserId: string | null;
    isGm: boolean;
    player?: PlayerInteraction["canvas"];
    onMove: (tokenId: string, xPercent: number, yPercent: number) => void;
    onContextMenu: (tokenId: string, x: number, y: number) => void;
}

function TokenLayer({
    tokens,
    statusTarget,
    scale,
    myUserId,
    isGm,
    player,
    onMove,
    onContextMenu,
}: TokenLayerProps): React.JSX.Element
{
    return (
        <Layer>
            {tokens.map((token) => (
                <Token
                    key={token.id}
                    token={token}
                    statusHighlight={token.id === statusTarget}
                    scale={scale}
                    isOwn={myUserId !== null && token.ownerId === myUserId}
                    isGm={isGm}
                    player={player}
                    onMove={onMove}
                    onContextMenu={onContextMenu}
                />
            ))}
        </Layer>
    );
}

export default TokenLayer;