import "dotenv/config";
import { auth } from "../src/server/auth";
import { db } from "../src/server/db";

/** ADMIN_EMAIL=... ADMIN_PASSWORD=... npm run admin:create */
async function main() {
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email) throw new Error("Set ADMIN_EMAIL");
  const existing = await db.user.findUnique({ where: { email } });
  // Emails are not verified at sign-up, so a stranger may have registered this one.
  if (existing && process.env.ADMIN_PROMOTE !== "yes")
    throw new Error(`${email} already has an account. If it is really yours, run again with ADMIN_PROMOTE=yes`);
  if (!existing) {
    if (!password || password.length < 10) throw new Error("Set ADMIN_PASSWORD (10 characters or more)");
    await auth().api.signUpEmail({ body: { name: process.env.ADMIN_NAME ?? "Admin", email, password } });
  }
  await db.user.update({ where: { email }, data: { role: "ADMIN", disabled: false } });
  console.log(existing ? `${email} is now an admin (password unchanged).` : `Admin ${email} created.`);
}

main()
  .catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
