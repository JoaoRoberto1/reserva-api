CREATE TYPE "ResourceType" AS ENUM ('ROOM', 'EQUIPMENT');

CREATE TABLE "resources" (
    "id" UUID NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(100) NOT NULL,
    "type" "ResourceType" NOT NULL,
    "location" VARCHAR(120) NOT NULL,
    "description" VARCHAR(1000),
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "resources_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "resources_code_key" ON "resources"("code");
CREATE INDEX "resources_type_active_idx" ON "resources"("type", "active");
CREATE INDEX "resources_createdAt_id_idx" ON "resources"("createdAt", "id");
