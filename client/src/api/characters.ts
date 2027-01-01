import type { LibraryCharacter } from "@gm-table/shared";

import { apiFetch } from "./client.js";

export function getCharacters(signal: AbortSignal) {
    return apiFetch<LibraryCharacter[]>("/api/characters", { signal });
}

export function saveCharacter(tokenId: string) {
    return apiFetch<LibraryCharacter>("/api/characters", {
        method: "POST", body: JSON.stringify({ tokenId }),
    });
}
