import { z } from "zod";

import { MAX_PORTRAIT_VARIANTS } from "@gm-table/shared";

const uploadedImage = z.string().regex(/^\/uploads\/[\da-f-]{36}\.(png|jpg|webp|gif)$/i);

// The default portrait stays in imageUrl. Extra states belong to the room copy.
export const portraitSchema = z.object({
    active: z.number().int().nonnegative(),
    useForPawn: z.boolean(),
    pawnImageUrl: uploadedImage.optional(),
    variants: z.array(z.object({
        name: z.string().trim().min(1).max(50),
        imageUrl: uploadedImage,
    })).max(MAX_PORTRAIT_VARIANTS),
}).refine(({ variants, active }) => {
    const names = new Set(["обычное", ...variants.map(v => v.name.toLowerCase())]);
    return active <= variants.length && names.size === variants.length + 1;
});
