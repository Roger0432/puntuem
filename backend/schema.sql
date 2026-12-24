CREATE TABLE IF NOT EXISTS games (
    id text PRIMARY KEY,
    position integer NOT NULL,
    details jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS players (
    id text PRIMARY KEY,
    name text NOT NULL,
    avatar text NOT NULL,
    revision integer NOT NULL DEFAULT 1
);

ALTER TABLE players ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE TABLE IF NOT EXISTS player_photos (
    player_id text PRIMARY KEY REFERENCES players(id) ON DELETE CASCADE,
    image bytea NOT NULL CHECK (octet_length(image) BETWEEN 5 AND 358400)
);

CREATE TABLE IF NOT EXISTS library_games (
    id text PRIMARY KEY,
    name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 80),
    revision integer NOT NULL DEFAULT 1
);

ALTER TABLE library_games ADD COLUMN IF NOT EXISTS cover_image bytea;
ALTER TABLE library_games ADD COLUMN IF NOT EXISTS cover_type text;

CREATE UNIQUE INDEX IF NOT EXISTS library_game_name_idx ON library_games (lower(name));

CREATE TABLE IF NOT EXISTS library_owners (
    game_id text NOT NULL REFERENCES library_games(id) ON DELETE CASCADE,
    player_id text NOT NULL REFERENCES players(id) ON DELETE CASCADE,
    PRIMARY KEY (game_id, player_id)
);

CREATE TABLE IF NOT EXISTS matches (
    game_id text NOT NULL REFERENCES games(id),
    id text NOT NULL,
    created_at timestamptz NOT NULL,
    player_ids text[] NOT NULL CHECK (cardinality(player_ids) >= 2),
    rounds jsonb NOT NULL,
    finished boolean NOT NULL,
    winner_ids text[] NOT NULL,
    revision integer NOT NULL DEFAULT 1,
    PRIMARY KEY (game_id, id)
);

ALTER TABLE matches ADD COLUMN IF NOT EXISTS deleted_at timestamptz;

CREATE INDEX IF NOT EXISTS matches_created_at_idx ON matches (created_at DESC);

CREATE OR REPLACE VIEW player_game_statistics AS
SELECT m.game_id, participant.player_id,
    count(*) FILTER (WHERE m.finished)::integer AS played,
    count(*) FILTER (WHERE participant.player_id = ANY(m.winner_ids))::integer AS wins
FROM matches AS m
CROSS JOIN LATERAL unnest(m.player_ids) AS participant(player_id)
JOIN players AS p ON p.id = participant.player_id
WHERE m.deleted_at IS NULL AND p.deleted_at IS NULL
GROUP BY m.game_id, participant.player_id;
