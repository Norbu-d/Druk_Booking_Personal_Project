-- Movies: films a cinema screens, reused across showtimes (title, synopsis and poster are copied onto each showtime).
CREATE TABLE "movies" (
    "id" UUID NOT NULL,
    "venue_id" UUID NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "synopsis" TEXT,
    "poster_url" TEXT,
    "runtime_minutes" INTEGER NOT NULL,
    "rating" VARCHAR(16),
    "language" VARCHAR(40),
    "archived_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "movies_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "movies_runtime_minutes_check" CHECK ("runtime_minutes" BETWEEN 1 AND 600)
);

CREATE INDEX "movies_venue_id_title_idx" ON "movies"("venue_id", "title");

ALTER TABLE "movies" ADD CONSTRAINT "movies_venue_id_fkey" FOREIGN KEY ("venue_id") REFERENCES "venues"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Showtimes link to the film they screen.
ALTER TABLE "schedules" ADD COLUMN "movie_id" UUID;

CREATE INDEX "schedules_movie_id_start_time_idx" ON "schedules"("movie_id", "start_time");

ALTER TABLE "schedules" ADD CONSTRAINT "schedules_movie_id_fkey" FOREIGN KEY ("movie_id") REFERENCES "movies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
