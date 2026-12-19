const { Pool } = require('pg')
const { migrate_builtin_modules_to_admin } = require('./seed/migrate_builtin_modules')

const pool = new Pool({
  host: process.env.DB_HOST || 'postgres',
  port: process.env.DB_PORT || 5432,
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'postgres_password',
  database: process.env.DB_NAME || 'statflow',
})

// Creates all application tables if they don't exist yet. Call once on startup.
async function init_db() {
  // Required by rag_chunks.embedding vector(1536) and user_modules UUID default.
  await pool.query(`CREATE EXTENSION IF NOT EXISTS vector`)
  await pool.query(`CREATE EXTENSION IF NOT EXISTS pgcrypto`)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id                  SERIAL PRIMARY KEY,
      email               TEXT UNIQUE NOT NULL,
      password_hash       TEXT NOT NULL,
      name                TEXT NOT NULL,
      learning_style      TEXT NOT NULL DEFAULT 'visual',
      explanation_mode    TEXT NOT NULL DEFAULT 'hints',
      study_time_per_day  INTEGER NOT NULL DEFAULT 30,
      difficult_topics    JSONB NOT NULL DEFAULT '[]',
      learning_history    JSONB NOT NULL DEFAULT '[]',
      onboarded           BOOLEAN NOT NULL DEFAULT FALSE,
      created_at          TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      role                TEXT NOT NULL DEFAULT 'student'
    )
  `)

  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'student'
  `)

  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check'
      ) THEN
        ALTER TABLE users ADD CONSTRAINT users_role_check
        CHECK (role IN ('admin', 'student'));
      END IF;
    END $$;
  `)

  // Legacy DB: iedereen kreeg 'student'; promoveer oudste account als er nog geen admin is.
  await pool.query(`
    UPDATE users u SET role = 'admin'
    WHERE u.id = (SELECT MIN(id) FROM users)
      AND NOT EXISTS (SELECT 1 FROM users WHERE role = 'admin')
  `)

  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS learning_history JSONB NOT NULL DEFAULT '[]'::jsonb
  `)

  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS level INTEGER NOT NULL DEFAULT 1
  `)
  await pool.query(`
    ALTER TABLE users
    ADD COLUMN IF NOT EXISTS xp_total INTEGER NOT NULL DEFAULT 0
  `)
  await pool.query(`
    COMMENT ON COLUMN users.level IS 'Huidige speelniveau (sync met beloningssysteem).'
  `)
  await pool.query(`
    COMMENT ON COLUMN users.xp_total IS 'Totaal verdiende XP (cumulatief); tussenstappen worden in de app afgeleid.'
  `)

  // learning_history is JSONB: een JSON-array in de database (niet platte tekst).
  await pool.query(`
    COMMENT ON COLUMN users.learning_history IS
      'JSONB-array van leerpunten (elk element: JSON-string of JSON-object, bv. samenvatting/onderwerp/niveau).'
  `)

  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'users_learning_history_jsonb_array'
      ) THEN
        ALTER TABLE users ADD CONSTRAINT users_learning_history_jsonb_array
        CHECK (jsonb_typeof(learning_history) = 'array');
      END IF;
    END $$;
  `)

  // Verwijder per ongeluk opgeslagen string "[object Object]" (n8n/JS typefout).
  await pool.query(`
    UPDATE users u
    SET learning_history = (
      SELECT COALESCE(jsonb_agg(elem), '[]'::jsonb)
      FROM jsonb_array_elements(u.learning_history) AS elem
      WHERE NOT (
        jsonb_typeof(elem) = 'string'
        AND (elem #>> '{}') = '[object Object]'
      )
    )
    WHERE EXISTS (
      SELECT 1 FROM jsonb_array_elements(u.learning_history) AS e
      WHERE jsonb_typeof(e) = 'string' AND (e #>> '{}') = '[object Object]'
    );
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_progress (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      module_id  INTEGER NOT NULL,
      score      INTEGER NOT NULL DEFAULT 0,
      completed  BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, module_id)
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS rag_documents (
      id          SERIAL PRIMARY KEY,
      filename    TEXT NOT NULL,
      mimetype    TEXT NOT NULL,
      content     TEXT NOT NULL,
      file_data   BYTEA NOT NULL,
      size        INTEGER NOT NULL,
      uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  // Add file_data column to existing tables that predate this change
  await pool.query(`
    ALTER TABLE rag_documents ADD COLUMN IF NOT EXISTS file_data BYTEA
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS rag_chunks (
      id         SERIAL PRIMARY KEY,
      chunk_text TEXT NOT NULL,
      embedding  vector(1536),
      metadata   JSONB,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_modules (
      id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      payload    JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_quizzes (
      module_id  UUID NOT NULL REFERENCES user_modules(id) ON DELETE CASCADE,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      payload    JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (module_id)
    )
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_progress_custom (
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      module_id  UUID NOT NULL REFERENCES user_modules(id) ON DELETE CASCADE,
      score      INTEGER NOT NULL,
      completed  BOOLEAN NOT NULL DEFAULT FALSE,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      PRIMARY KEY (user_id, module_id)
    )
  `)

  await pool.query(`
    ALTER TABLE user_progress
    ADD COLUMN IF NOT EXISTS xp_pending_claim INTEGER NOT NULL DEFAULT 0
  `)
  await pool.query(`
    ALTER TABLE user_progress_custom
    ADD COLUMN IF NOT EXISTS xp_pending_claim INTEGER NOT NULL DEFAULT 0
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_quiz_attempts (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      module_id  TEXT NOT NULL,
      quiz_title TEXT NOT NULL DEFAULT '',
      score      INTEGER NOT NULL,
      detail     JSONB NOT NULL DEFAULT '[]'::jsonb,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS user_quiz_attempts_user_id_idx
    ON user_quiz_attempts (user_id, created_at DESC)
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS aton_chat_messages (
      id         SERIAL PRIMARY KEY,
      user_id    INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      session_id TEXT NOT NULL,
      tab_label  TEXT,
      role       TEXT NOT NULL,
      content    TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT aton_chat_messages_role_check CHECK (role IN ('user', 'assistant'))
    )
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS aton_chat_messages_user_created_idx
    ON aton_chat_messages (user_id, created_at DESC)
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS quiz_attempt_summaries (
      id             SERIAL PRIMARY KEY,
      attempt_id     INTEGER NOT NULL REFERENCES user_quiz_attempts(id) ON DELETE CASCADE,
      summary        TEXT NOT NULL,
      suggested_next TEXT,
      model          TEXT,
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS quiz_attempt_summaries_attempt_idx
    ON quiz_attempt_summaries (attempt_id)
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS battle_invitations (
      id             SERIAL PRIMARY KEY,
      from_user_id   INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      mode           TEXT NOT NULL,
      status         TEXT NOT NULL DEFAULT 'pending',
      created_at     TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT battle_invitations_mode_check
        CHECK (mode IN ('1v1', 'team')),
      CONSTRAINT battle_invitations_status_check
        CHECK (status IN ('pending', 'accepted', 'declined', 'cancelled'))
    )
  `)
  await pool.query(`
    ALTER TABLE battle_invitations
    ADD COLUMN IF NOT EXISTS config JSONB NOT NULL DEFAULT '{}'::jsonb
  `)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS battle_sessions (
      id                     SERIAL PRIMARY KEY,
      invitation_id          INTEGER NOT NULL UNIQUE REFERENCES battle_invitations(id) ON DELETE CASCADE,
      created_by_user_id     INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      status                 TEXT NOT NULL DEFAULT 'active',
      topic                  TEXT NOT NULL DEFAULT 'Statistiek',
      questions              JSONB NOT NULL DEFAULT '[]'::jsonb,
      n_questions            INTEGER NOT NULL,
      question_types         TEXT NOT NULL DEFAULT 'mixed',
      per_question_seconds   INTEGER NOT NULL DEFAULT 120,
      battle_time_limit_minutes INTEGER,
      started_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      hard_end_at            TIMESTAMPTZ NOT NULL,
      soft_end_at            TIMESTAMPTZ,
      current_index          INTEGER NOT NULL DEFAULT 0,
      current_round_deadline TIMESTAMPTZ NOT NULL,
      ended_reason           TEXT,
      created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT battle_sessions_status_check
        CHECK (status IN ('active', 'ended')),
      CONSTRAINT battle_sessions_qtypes_check
        CHECK (question_types IN ('mcq', 'open', 'mixed')),
      CONSTRAINT battle_sessions_nq_check
        CHECK (n_questions >= 5 AND n_questions <= 50)
    )
  `)
  await pool.query(`
    UPDATE battle_sessions
    SET n_questions = GREATEST(5, LEAST(50, n_questions))
    WHERE n_questions < 5 OR n_questions > 50
  `)
  await pool.query(`
    DO $$
    BEGIN
      IF EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'battle_sessions_nq_check'
      ) THEN
        ALTER TABLE battle_sessions DROP CONSTRAINT battle_sessions_nq_check;
      END IF;
      ALTER TABLE battle_sessions
        ADD CONSTRAINT battle_sessions_nq_check
        CHECK (n_questions >= 5 AND n_questions <= 50);
    EXCEPTION
      WHEN duplicate_object THEN NULL;
    END $$
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS battle_sessions_status_idx
    ON battle_sessions (status, current_round_deadline)
  `)
  await pool.query(`
    CREATE TABLE IF NOT EXISTS battle_player_state (
      session_id    INTEGER NOT NULL REFERENCES battle_sessions(id) ON DELETE CASCADE,
      user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      correct_count INTEGER NOT NULL DEFAULT 0,
      answers       JSONB NOT NULL DEFAULT '[]'::jsonb,
      PRIMARY KEY (session_id, user_id)
    )
  `)
  await pool.query(`
    ALTER TABLE battle_player_state
    ADD COLUMN IF NOT EXISTS xp_pending_claim INTEGER NOT NULL DEFAULT 0
  `)
  await pool.query(`
    ALTER TABLE battle_sessions
    ADD COLUMN IF NOT EXISTS rewards_settled BOOLEAN NOT NULL DEFAULT FALSE
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS battle_invitations_from_idx
    ON battle_invitations (from_user_id, created_at DESC)
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS battle_invitation_targets (
      invitation_id INTEGER NOT NULL REFERENCES battle_invitations(id) ON DELETE CASCADE,
      user_id       INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      PRIMARY KEY (invitation_id, user_id)
    )
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS battle_invitation_targets_user_idx
    ON battle_invitation_targets (user_id)
  `)

  await pool.query(`
    ALTER TABLE battle_invitation_targets
    ADD COLUMN IF NOT EXISTS response TEXT NOT NULL DEFAULT 'pending'
  `)
  await pool.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_constraint WHERE conname = 'battle_inv_targets_response_check'
      ) THEN
        ALTER TABLE battle_invitation_targets
          ADD CONSTRAINT battle_inv_targets_response_check
          CHECK (response IN ('pending', 'accepted', 'declined'));
      END IF;
    END $$;
  `)

  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_notifications (
      id           SERIAL PRIMARY KEY,
      user_id      INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind         TEXT NOT NULL DEFAULT 'level_up',
      payload      JSONB NOT NULL DEFAULT '{}'::jsonb,
      seen_at      TIMESTAMPTZ,
      created_at   TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      CONSTRAINT user_notifications_kind_check
        CHECK (kind IN ('level_up'))
    )
  `)
  await pool.query(`ALTER TABLE user_notifications DROP CONSTRAINT IF EXISTS user_notifications_kind_check`)
  await pool.query(`
    ALTER TABLE user_notifications
      ADD CONSTRAINT user_notifications_kind_check
      CHECK (kind IN ('level_up', 'learning_history_unclaimed'))
  `)
  await pool.query(`
    CREATE INDEX IF NOT EXISTS user_notifications_user_unread_idx
    ON user_notifications (user_id, created_at DESC)
    WHERE seen_at IS NULL
  `)

  await pool.query(`
    CREATE OR REPLACE FUNCTION user_notifications_on_level_up()
    RETURNS TRIGGER AS $tg$
    BEGIN
      IF TG_OP = 'UPDATE' AND NEW.level > OLD.level THEN
        INSERT INTO user_notifications (user_id, kind, payload)
        VALUES (
          NEW.id,
          'level_up',
          jsonb_build_object('previous_level', OLD.level, 'new_level', NEW.level)
        );
      END IF;
      RETURN NEW;
    END;
    $tg$ LANGUAGE plpgsql
  `)
  await pool.query(`DROP TRIGGER IF EXISTS users_notify_level_up ON users`)
  await pool.query(`
    CREATE TRIGGER users_notify_level_up
    AFTER UPDATE OF level ON users
    FOR EACH ROW
    EXECUTE FUNCTION user_notifications_on_level_up()
  `)

  console.log('Database initialised')

  try {
    await migrate_builtin_modules_to_admin(pool)
  } catch (err) {
    console.error('Builtin-module migratie:', err.message)
  }
}

module.exports = { pool, init_db }
