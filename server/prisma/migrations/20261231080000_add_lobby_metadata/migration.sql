ALTER TABLE "rooms"
    ADD COLUMN "description" TEXT,
    ADD COLUMN "cover_url" TEXT;

ALTER TABLE "room_members"
    ADD COLUMN "pinned" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "last_visited_at" TIMESTAMP(3);
