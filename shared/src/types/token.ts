export const DOSSIER_FIELDS = ["faction", "factionRole", "hp", "sp", "level", "experience"] as const;
export type DossierField = typeof DOSSIER_FIELDS[number];

export const MAX_PORTRAIT_VARIANTS = 32;

// State zero always uses the existing imageUrl, including on legacy tokens.
export interface PortraitSettings {
    active: number;
    useForPawn: boolean;
    pawnImageUrl?: string;
    variants: { name: string; imageUrl: string }[];
}

export function portraitUrl(token: Pick<Token, "imageUrl" | "portrait">): string | null {
    const portrait = token.portrait;
    return portrait?.variants[portrait.active - 1]?.imageUrl ?? token.imageUrl;
}

// An unlinked legacy pawn with no separate upload keeps its solid colour.
export function pawnPortraitUrl(token: Pick<Token, "imageUrl" | "portrait">): string | null {
    return token.portrait?.useForPawn === false ? token.portrait.pawnImageUrl ?? null : portraitUrl(token);
}

/**
 * Статус, наложенный на токен.
 * Хранится как массив в поле `statuses` токена.
 */
export interface TokenStatus
{
    id: string;         // ссылка на statuses_library.id
    stacks: number;     // количество стаков
    count: number | null;
}

/**
 * Токен — фишка на сцене.
 * Соответствует записи в таблице `tokens`.
 *
 * Токены живут в комнате и НЕ привязаны к сцене.
 * При смене сцены токены остаются на своих координатах.
 */
export interface Token
{
    portrait?: PortraitSettings;
    id: string;
    roomId: string;
    assetId: string | null;
    name: string;
    hiddenFields?: DossierField[];
    faction: string | null;
    factionRole: string | null;
    imageUrl: string | null;
    x: number;                          // проценты от ширины сцены (0–100)
    y: number;                          // проценты от высоты сцены (0–100)
    size: number;                       // множитель от BASE_TOKEN_SIZE_PX
    color: string;                      // для фона, если нет картинки
    ownerId: string | null;             // user_id владельца (или null)
    isMain: boolean;                    // главный токен игрока
    isOnline: boolean;                  // онлайн ли владелец
    hpCurrent: number | null;
    hpMax: number | null;
    spCurrent: number | null;
    spMax: number | null;
    level: number | null;
    experience: number | null;
    statuses: TokenStatus[];
    createdAt: string;
    updatedAt: string;
}

/**
 * Входные данные для создания токена.
 */
export interface CreateTokenInput
{
    faction?: string | null;
    factionRole?: string | null;
    name?: string;             // опционально, если есть assetId
    assetId?: string;
    imageUrl?: string;
    x?: number;
    y?: number;
    size?: number;
    color?: string;
    ownerId?: string | null;
    isMain?: boolean;
    hpCurrent?: number;
    hpMax?: number;
    spCurrent?: number;
    spMax?: number;
    level?: number;
    experience?: number;
}

/**
 * Входные данные для обновления токена.
 * Все поля опциональны — обновляем только переданные.
 */
export interface UpdateTokenInput
{
    portrait?: PortraitSettings;
    hiddenFields?: DossierField[];
    faction?: string | null;
    factionRole?: string | null;
    name?: string;
    imageUrl?: string | null;
    x?: number;
    y?: number;
    size?: number;
    color?: string;
    ownerId?: string | null;
    hpCurrent?: number | null;
    hpMax?: number | null;
    spCurrent?: number | null;
    spMax?: number | null;
    level?: number | null;
    experience?: number | null;
    statuses?: TokenStatus[];
}

/**
 * Команда на перемещение токена.
 * Отдельный тип — потому что это самое частое действие (drag-n-drop).
 */
export interface MoveTokenInput
{
    x: number;
    y: number;
}

/**
 * Изменение HP токена.
 * Может быть как установкой точного значения, так и дельтой (+/−).
 */
export interface ChangeHpInput
{
    current?: number;       // точное значение
    delta?: number;         // изменение (+5, −3)
}

/**
 * Изменение SP токена.
 */
export interface ChangeSpInput
{
    current?: number;
    delta?: number;
}

/** Данные личной библиотеки без привязки к комнате и состоянию стола. */
export type LibraryCharacter = Pick<Token,
    "id" | "name" | "imageUrl" | "color" | "size" | "faction" | "factionRole" |
    "hpCurrent" | "hpMax" | "spCurrent" | "spMax" | "level" | "experience"
>;
