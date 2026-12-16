// Usage : DATABASE_URL=... node scripts/create-super.mjs email@exemple.fr "Mot de passe"
import pg from "pg";
import bcrypt from "bcryptjs";
const [email, password, name = "Super administrateur"] = process.argv.slice(2);
if (!email || !password || password.length < 8) { console.error("Usage : node scripts/create-super.mjs email motdepasse [nom] (8 caractères minimum)"); process.exit(1); }
const url = process.env.DATABASE_URL; if (!url) { console.error("DATABASE_URL manquant"); process.exit(1); }
const local = /localhost|127\.0\.0\.1/.test(url);
const pool = new pg.Pool({ connectionString: url, ssl: local ? false : { rejectUnauthorized: false } });
// Le schéma est créé par l'appli au premier accès ; on s'assure qu'il existe ici aussi.
const { default: schemaSql } = await import("./schema.mjs");
await pool.query(schemaSql);
const hash = await bcrypt.hash(password, 10);
await pool.query(
  `INSERT INTO users(email, name, role, password_hash) VALUES($1,$2,'super',$3)
   ON CONFLICT (email) DO UPDATE SET password_hash=EXCLUDED.password_hash, role='super'`,
  [email.toLowerCase(), name, hash]);
console.log("Super administrateur prêt :", email.toLowerCase());
await pool.end();
