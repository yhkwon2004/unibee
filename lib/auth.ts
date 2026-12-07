import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function secretsMatch(expected: string, actual: string) {
  const hash = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(hash(expected), hash(actual));
}

export const managerCookie = "contest-radar-manager";
export const managerSessionSeconds = 4 * 60 * 60;

export function managerSigningKey() {
  const password = process.env.ADMIN_SECRET;
  const secret = process.env.ADMIN_SESSION_SECRET ?? (process.env.VERCEL ? undefined : password);
  return password && secret ? createHmac("sha256", secret).update(password).digest("hex") : undefined;
}

function sessionSignature(key: string, expires: string) {
  return createHmac("sha256", key).update(`contest-radar/manager/${expires}`).digest("hex");
}

export function createManagerSession(key: string) {
  const expires = String(Math.floor(Date.now() / 1000) + managerSessionSeconds);
  return `${expires}.${sessionSignature(key, expires)}`;
}

export function validManagerSession(key: string | undefined, session: string | undefined) {
  if (!key || !session || !/^\d{10,12}\.[a-f0-9]{64}$/.test(session)) return false;
  const [expires, signature] = session.split(".");
  return Number(expires) > Date.now() / 1000 && secretsMatch(sessionSignature(key, expires), signature);
}
