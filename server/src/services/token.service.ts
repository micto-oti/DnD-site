import type { Prisma } from "@prisma/client";

import {
    DOSSIER_FIELDS, DEFAULT_TOKEN_COLOR, COLOR_PALETTE,
    type CreateTokenInput, type Token, type TokenStatus, type UpdateTokenInput,
} from "@gm-table/shared";

import { portraitSchema } from "./portrait.js";

import { prisma } from "@/db/prisma.js";

/**
 * Смещение для новых токенов, чтобы не накладывались в центре.
 * Каждый новый токен сдвигается на N% по диагонали.
 */
const SPAWN_OFFSET_STEP = 3;

/**
 * Ошибка сервиса токенов.
 */
export class TokenError extends Error
{
    constructor(
        public code: string,
        message: string,
    )
    {
        super(message);
        this.name = "TokenError";
    }
}

// REST and Socket.IO use the same service. Empty strings clear optional profile fields.
function profileText(value: string | null | undefined): string | null {
    if (value === null || value === undefined) return null;
    if (typeof value !== "string" || value.trim().length > 100) {
        throw new TokenError("INVALID_PROFILE", "Фракция и должность должны быть не длиннее 100 символов");
    }
    return value.trim() || null;
}

/**
 * Создаёт токен.
 */
export async function createToken(
    roomId: string,
    input: CreateTokenInput,
): Promise<Token>
{
    // Если задан assetId — подтягиваем данные ассета
    let asset: {
        id: string;
        name: string;
        imageUrl: string | null;
        color: string;
        size: number;
        hpCurrent: number | null;
        hpMax: number | null;
        spCurrent: number | null;
        spMax: number | null;
        level: number | null;
        experience: number | null;
    } | null = null;

    if (input.assetId)
    {
        asset = await prisma.asset.findUnique({
            where: { id: input.assetId, roomId },
            select: {
                id: true,
                name: true,
                imageUrl: true,
                color: true,
                size: true,
                hpCurrent: true,
                hpMax: true,
                spCurrent: true,
                spMax: true,
                level: true,
                experience: true,
            },
        });

        if (!asset)
        {
            throw new TokenError("ASSET_NOT_FOUND", "Ассет не найден");
        }
    }

    // Имя: из input, из ассета, или дефолтное
    const name = input.name ?? asset?.name ?? "Токен";

    // Позиция
    let x = input.x;
    let y = input.y;

    if (x === undefined || y === undefined)
    {
        const count = await prisma.token.count({ where: { roomId } });
        const offset = count * SPAWN_OFFSET_STEP;

        x = x ?? Math.min(50 + offset, 90);
        y = y ?? Math.min(50 + offset, 90);
    }

    // Цвет: из input, из ассета, или случайный
    const color =
        input.color ??
        asset?.color ??
        COLOR_PALETTE[Math.floor(Math.random() * COLOR_PALETTE.length)] ??
        DEFAULT_TOKEN_COLOR;

    const data = {
        roomId,
        assetId: input.assetId ?? null,
        name,
        faction: profileText(input.faction),
        factionRole: profileText(input.factionRole),
        imageUrl: input.imageUrl ?? asset?.imageUrl ?? null,
        x,
        y,
        size: input.size ?? asset?.size ?? 1.0,
        color,
        ownerId: input.ownerId ?? null,
        isMain: input.isMain ?? false,
        isOnline: true,
        hpCurrent: input.hpCurrent ?? asset?.hpCurrent ?? null,
        hpMax: input.hpMax ?? asset?.hpMax ?? null,
        spCurrent: input.spCurrent ?? asset?.spCurrent ?? null,
        spMax: input.spMax ?? asset?.spMax ?? null,
        level: input.level ?? asset?.level ?? null,
        experience: input.experience ?? asset?.experience ?? null,
        statuses: [],
    };
    const { ownerId } = data;
    if (ownerId && data.isMain) {
        // Both HTTP and Socket.IO can submit the same character concurrently.
        // Lock only this membership, without imposing a new constraint on old saves.
        return prisma.$transaction(async tx => {
            const locked = await tx.$queryRaw<unknown[]>`SELECT 1 FROM room_members
                WHERE room_id = ${roomId}::uuid AND user_id = ${ownerId}::uuid FOR UPDATE`;
            if (!locked.length) throw new TokenError("NOT_A_MEMBER", "Владелец не состоит в комнате");
            const existing = await tx.token.findFirst({ where: { roomId, ownerId, isMain: true }, select: { id: true } });
            if (existing) throw new TokenError("ALREADY_EXISTS", "У вас уже есть главный токен в этой комнате");
            return toTokenDto(await tx.token.create({ data }));
        });
    }
    const token = await prisma.token.create({ data });
    return toTokenDto(token);
}

/**
 * Обновляет токен (PATCH).
 */
export async function updateToken(
    tokenId: string,
    input: UpdateTokenInput,
    isGm = false,
    condition?: Prisma.TokenWhereInput,
): Promise<Token>
{
    const data: Record<string, unknown> = {};

    if (input.portrait !== undefined) {
        const portrait = portraitSchema.safeParse(input.portrait);
        if (!portrait.success) throw new TokenError("INVALID_PORTRAIT", "Проверьте состояния портрета");
        data.portrait = portrait.data;
    }
    if (input.hiddenFields !== undefined) {
        if (!isGm || !Array.isArray(input.hiddenFields) || input.hiddenFields.length > DOSSIER_FIELDS.length ||
            !input.hiddenFields.every(field => DOSSIER_FIELDS.includes(field))) {
            throw new TokenError("INVALID_VISIBILITY", "Недопустимые настройки видимости");
        }
        data.hiddenFields = [...new Set(input.hiddenFields)];
    }
    if (input.faction !== undefined) data.faction = profileText(input.faction);
    if (input.factionRole !== undefined) data.factionRole = profileText(input.factionRole);
    if (input.name !== undefined) data.name = input.name;
    if (input.imageUrl !== undefined) data.imageUrl = input.imageUrl;
    if (input.x !== undefined) data.x = input.x;
    if (input.y !== undefined) data.y = input.y;
    if (input.size !== undefined) data.size = input.size;
    if (input.color !== undefined) data.color = input.color;
    if (input.ownerId !== undefined) data.ownerId = input.ownerId;
    if (input.hpCurrent !== undefined) data.hpCurrent = input.hpCurrent;
    if (input.hpMax !== undefined) data.hpMax = input.hpMax;
    if (input.spCurrent !== undefined) data.spCurrent = input.spCurrent;
    if (input.spMax !== undefined) data.spMax = input.spMax;
    if (input.level !== undefined) data.level = input.level;
    if (input.experience !== undefined) data.experience = input.experience;
    if (input.statuses !== undefined) throw new TokenError("INVALID_STATUS_UPDATE", "Используйте отдельное действие для изменения эффекта");

    if (condition) {
        const [updated] = await prisma.token.updateManyAndReturn({ where: { ...condition, id: tokenId }, data });
        if (!updated) throw new TokenError("TOKEN_CONFLICT", "Досье изменилось. Проверьте правки и повторите сохранение");
        return toTokenDto(updated);
    }

    const token = await prisma.token.update({
        where: { id: tokenId },
        data,
    });

    return toTokenDto(token);
}

/**
 * Удаляет токен.
 */
export async function deleteToken(tokenId: string): Promise<void>
{
    const token = await prisma.token.findUnique({
        where: { id: tokenId },
    });

    if (!token)
    {
        throw new TokenError("TOKEN_NOT_FOUND", "Токен не найден");
    }

    await prisma.token.delete({ where: { id: tokenId } });
}

/**
 * Возвращает токены комнаты.
 */
export async function getTokensByRoom(roomId: string): Promise<Token[]>
{
    const tokens = await prisma.token.findMany({
        where: { roomId },
        orderBy: { createdAt: "asc" },
    });

    return tokens.map(toTokenDto);
}

/**
 * Получить токен по id.
 */
export async function getTokenById(tokenId: string): Promise<Token | null>
{
    const token = await prisma.token.findUnique({
        where: { id: tokenId },
    });

    return token ? toTokenDto(token) : null;
}

/**
 * Найти главный токен игрока в комнате.
 */
export async function findMainToken(
    roomId: string,
    userId: string,
): Promise<Token | null>
{
    const token = await prisma.token.findFirst({
        where: {
            roomId,
            ownerId: userId,
            isMain: true,
        },
    });

    return token ? toTokenDto(token) : null;
}

/**
 * Установить isOnline для всех токенов игрока в комнате.
 */
export async function setUserOnline(
    roomId: string,
    userId: string,
    isOnline: boolean,
): Promise<Token[]>
{
    const tokens = await prisma.token.updateManyAndReturn({
        where: { roomId, ownerId: userId },
        data: { isOnline },
    });
    return tokens.map(toTokenDto);
}

/**
 * Переместить все токены в центр со смещением.
 * Возвращает обновлённые токены.
 */
export async function recenterAllTokens(roomId: string): Promise<Token[]>
{
    const tokens = await prisma.token.findMany({
        where: { roomId },
        orderBy: { createdAt: "asc" },
    });

    const updated: Token[] = [];

    for (let i = 0; i < tokens.length; i += 1)
    {
        const token = tokens[i]!;
        const offset = i * SPAWN_OFFSET_STEP;
        const x = Math.min(50 + offset, 90);
        const y = Math.min(50 + offset, 90);

        const result = await prisma.token.update({
            where: { id: token.id },
            data: { x, y },
        });

        updated.push(toTokenDto(result));
    }

    return updated;
}

/**
 * Переместить все токены конкретного игрока в центр.
 * Только главный токен и токены с `ownerId = userId`.
 */
export async function recenterUserTokens(
    roomId: string,
    userId: string,
): Promise<Token[]>
{
    const tokens = await prisma.token.findMany({
        where: { roomId, ownerId: userId },
        orderBy: { createdAt: "asc" },
    });

    const updated: Token[] = [];

    for (let i = 0; i < tokens.length; i += 1)
    {
        const token = tokens[i]!;
        const offset = i * SPAWN_OFFSET_STEP;
        const x = Math.min(50 + offset, 90);
        const y = Math.min(50 + offset, 90);

        const result = await prisma.token.update({
            where: { id: token.id },
            data: { x, y },
        });

        updated.push(toTokenDto(result));
    }

    return updated;
}

/**
 * Prisma Token → DTO.
 */
export function toTokenDto(token: {
    id: string;
    roomId: string;
    assetId: string | null;
    name: string;
    hiddenFields: string[];
    portrait?: unknown;
    faction: string | null;
    factionRole: string | null;
    imageUrl: string | null;
    x: number;
    y: number;
    size: number;
    color: string;
    ownerId: string | null;
    isMain: boolean;
    isOnline: boolean;
    hpCurrent: number | null;
    hpMax: number | null;
    spCurrent: number | null;
    spMax: number | null;
    level: number | null;
    experience: number | null;
    statuses: unknown;
    createdAt: Date;
    updatedAt: Date;
}): Token
{
    return {
        id: token.id,
        roomId: token.roomId,
        assetId: token.assetId,
        name: token.name,
        hiddenFields: DOSSIER_FIELDS.filter(field => token.hiddenFields?.includes(field)),
        faction: token.faction ?? null,
        factionRole: token.factionRole ?? null,
        imageUrl: token.imageUrl,
        portrait: token.portrait ? portraitSchema.safeParse(token.portrait).data : undefined,
        x: token.x,
        y: token.y,
        size: token.size,
        color: token.color,
        ownerId: token.ownerId,
        isMain: token.isMain,
        isOnline: token.isOnline,
        hpCurrent: token.hpCurrent,
        hpMax: token.hpMax,
        spCurrent: token.spCurrent,
        spMax: token.spMax,
        level: token.level,
        experience: token.experience,
        statuses: (token.statuses as TokenStatus[]) ?? [],
        createdAt: token.createdAt.toISOString(),
        updatedAt: token.updatedAt.toISOString(),
    };
}