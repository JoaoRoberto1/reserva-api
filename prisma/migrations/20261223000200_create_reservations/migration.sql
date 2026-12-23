CREATE EXTENSION IF NOT EXISTS "btree_gist";

CREATE TYPE "ReservationStatus" AS ENUM ('CONFIRMED', 'CANCELLED');

CREATE TABLE "reservations" (
    "id" UUID NOT NULL,
    "resourceId" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "requesterName" VARCHAR(100) NOT NULL,
    "startsAt" TIMESTAMPTZ(3) NOT NULL,
    "endsAt" TIMESTAMPTZ(3) NOT NULL,
    "status" "ReservationStatus" NOT NULL DEFAULT 'CONFIRMED',
    "cancelledAt" TIMESTAMPTZ(3),
    "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,
    CONSTRAINT "reservations_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reservations_resourceId_fkey"
      FOREIGN KEY ("resourceId") REFERENCES "resources"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "reservations_valid_period"
      CHECK (isfinite("startsAt") AND isfinite("endsAt") AND "endsAt" > "startsAt"),
    CONSTRAINT "reservations_cancellation_state"
      CHECK (("status" = 'CONFIRMED' AND "cancelledAt" IS NULL)
          OR ("status" = 'CANCELLED' AND "cancelledAt" IS NOT NULL)),
    CONSTRAINT "reservations_no_overlap"
      EXCLUDE USING GIST (
        "resourceId" WITH =,
        tstzrange("startsAt", "endsAt", '[)') WITH &&
      ) WHERE ("status" = 'CONFIRMED')
);

CREATE INDEX "reservations_resourceId_startsAt_idx" ON "reservations"("resourceId", "startsAt");
CREATE INDEX "reservations_status_startsAt_idx" ON "reservations"("status", "startsAt");
CREATE INDEX "reservations_createdAt_id_idx" ON "reservations"("createdAt", "id");
