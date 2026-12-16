import pg from "pg";

const globalForPg = globalThis;
function makePool() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant");
  const local = /localhost|127\.0\.0\.1/.test(url);
  return new pg.Pool({ connectionString: url, max: 5, ssl: local ? false : { rejectUnauthorized: false } });
}
export function pool() { return (globalForPg.__mgPool ||= makePool()); }

const SCHEMA = `
CREATE TABLE IF NOT EXISTS clubs (
  id serial PRIMARY KEY, name text NOT NULL, per_group int NOT NULL DEFAULT 4, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS members (
  id serial PRIMARY KEY, club_id int NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  name text NOT NULL, job text NOT NULL DEFAULT '', is_tl boolean NOT NULL DEFAULT false, active boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS users (
  id serial PRIMARY KEY, email text UNIQUE NOT NULL, name text NOT NULL DEFAULT '',
  role text NOT NULL CHECK (role IN ('super','admin','tl')),
  club_id int REFERENCES clubs(id) ON DELETE CASCADE, member_id int REFERENCES members(id) ON DELETE SET NULL,
  password_hash text, invite_token text UNIQUE, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS groups (
  id serial PRIMARY KEY, club_id int NOT NULL REFERENCES clubs(id) ON DELETE CASCADE, month text NOT NULL,
  tl_member_id int NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  date text NOT NULL DEFAULT '', place text NOT NULL DEFAULT '', status text NOT NULL DEFAULT 'prevu',
  UNIQUE (club_id, month, tl_member_id));
CREATE TABLE IF NOT EXISTS group_members (
  group_id int NOT NULL REFERENCES groups(id) ON DELETE CASCADE,
  member_id int NOT NULL REFERENCES members(id) ON DELETE CASCADE,
  absent boolean NOT NULL DEFAULT false, PRIMARY KEY (group_id, member_id));
CREATE TABLE IF NOT EXISTS unavailable (
  club_id int NOT NULL REFERENCES clubs(id) ON DELETE CASCADE, month text NOT NULL,
  member_id int NOT NULL REFERENCES members(id) ON DELETE CASCADE, PRIMARY KEY (club_id, month, member_id));
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS crm_club_code text;
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS last_sync_at timestamptz;
ALTER TABLE clubs ADD COLUMN IF NOT EXISTS last_sync_note text;
ALTER TABLE members ADD COLUMN IF NOT EXISTS crm_id uuid;
ALTER TABLE members ADD COLUMN IF NOT EXISTS crm_status text;
ALTER TABLE members ADD COLUMN IF NOT EXISTS club_role text;
ALTER TABLE members ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE groups ADD COLUMN IF NOT EXISTS time text NOT NULL DEFAULT '';
ALTER TABLE group_members ADD COLUMN IF NOT EXISTS attendance text NOT NULL DEFAULT 'prevu';
ALTER TABLE members ADD COLUMN IF NOT EXISTS club_role_manual boolean NOT NULL DEFAULT false;
CREATE UNIQUE INDEX IF NOT EXISTS members_club_crm ON members(club_id, crm_id) WHERE crm_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS app_state (key text PRIMARY KEY, value text NOT NULL);
`;


export async function ensureSchema() {
  if (!globalForPg.__mgSchema) {
    globalForPg.__mgSchema = pool().query(SCHEMA).catch((e) => { globalForPg.__mgSchema = null; throw e; });
  }
  return globalForPg.__mgSchema;
}
export async function q(text, params) {
  await ensureSchema();
  return pool().query(text, params);
}
export async function tx(fn) {
  await ensureSchema();
  const c = await pool().connect();
  try {
    await c.query("BEGIN");
    const r = await fn((t, p) => c.query(t, p));
    await c.query("COMMIT");
    return r;
  } catch (e) { await c.query("ROLLBACK"); throw e; } finally { c.release(); }
}
