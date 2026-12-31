import type { Asset } from "@gm-table/shared";

import AssetItem from "./AssetItem.js";

interface AssetGridProps
{
    assets: Asset[];
    onEdit: (asset: Asset) => void;
}

function AssetGrid({ assets, onEdit }: AssetGridProps): React.JSX.Element
{
    if (assets.length === 0)
    {
        return (
            <div style={styles.empty}>
                Нет ассетов. Нажмите «+» чтобы создать.
            </div>
        );
    }

    return (
        <div style={styles.grid}>
            {assets.map((asset) => (
                <AssetItem key={asset.id} asset={asset} onEdit={onEdit} />
            ))}
        </div>
    );
}

const styles = {
    grid: {
        display: "grid",
        gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
        alignContent: "start",
        gap: "0.5rem",
        padding: "0 0 64px",
        height: "100%",
        overflowY: "auto" as const,
        alignItems: "center",
    },
    empty: {
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: "100%",
        color: "var(--gm-text-muted)",
        fontSize: "0.875rem",
    },
};

export default AssetGrid;