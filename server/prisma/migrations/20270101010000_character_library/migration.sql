CREATE TABLE "library_characters" (
    "id" UUID NOT NULL PRIMARY KEY,
    "user_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "name" TEXT NOT NULL,
    "image_url" TEXT,
    "color" TEXT NOT NULL,
    "size" DOUBLE PRECISION NOT NULL,
    "faction" VARCHAR(100),
    "faction_role" VARCHAR(100),
    "hp_current" INTEGER,
    "hp_max" INTEGER,
    "sp_current" INTEGER,
    "sp_max" INTEGER,
    "level" INTEGER,
    "experience" INTEGER
);

CREATE INDEX "library_characters_user_id_created_at_idx" ON "library_characters"("user_id", "created_at");
