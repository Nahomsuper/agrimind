// Creates an administrator account. Credentials come from environment variables;
// nothing is hardcoded. Usage:
//   ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='...' ADMIN_NAME='Admin' npm run seed:admin
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

if (existsSync(resolve(process.cwd(), '.env'))) { try { process.loadEnvFile(); } catch { /* ignore */ } }

async function main(): Promise<void> {
  const { createUser, findUserByEmail } = await import('./auth.js');
  const { getDb, run } = await import('./db.js');
  getDb();
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;
  const name = process.env.ADMIN_NAME ?? 'Agrimind Admin';
  if (!email || !password) {
    console.error('Set ADMIN_EMAIL and ADMIN_PASSWORD environment variables.');
    process.exit(1);
  }
  if (password.length < 8) { console.error('ADMIN_PASSWORD must be at least 8 characters.'); process.exit(1); }
  const existing = findUserByEmail(email);
  if (existing) {
    run("UPDATE users SET role = 'admin', active = 1 WHERE id = ?", existing.id);
    console.log(`Existing user ${email} promoted to admin.`);
    return;
  }
  const user = createUser({ name, email, password, role: 'admin' });
  console.log(`Admin created: ${user.email}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
