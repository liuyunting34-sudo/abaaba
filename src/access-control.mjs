import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const COOKIE_NAME = "nightg_session";
const SESSION_SECONDS = 30 * 24 * 60 * 60;

function equalText(left, right) {
  const a = Buffer.from(String(left ?? ""));
  const b = Buffer.from(String(right ?? ""));
  return a.length === b.length && timingSafeEqual(a, b);
}

function cookies(request) {
  return Object.fromEntries(
    String(request.headers.cookie ?? "")
      .split(";")
      .map((entry) => entry.trim())
      .filter(Boolean)
      .map((entry) => {
        const separator = entry.indexOf("=");
        return separator < 0
          ? [entry, ""]
          : [entry.slice(0, separator), decodeURIComponent(entry.slice(separator + 1))];
      }),
  );
}

export function isSafeBindHost(host) {
  const normalized = String(host ?? "").trim().toLowerCase().replace(/^\[|\]$/g, "");
  if (["127.0.0.1", "localhost", "::1"].includes(normalized)) return true;
  const octets = normalized.split(".").map(Number);
  if (
    octets.length === 4 &&
    octets.every((value) => Number.isInteger(value) && value >= 0 && value <= 255)
  ) {
    return octets[0] === 100 && octets[1] >= 64 && octets[1] <= 127;
  }
  return normalized.startsWith("fd7a:115c:a1e0:");
}

export function assertSafeBindHost(host) {
  if (!isSafeBindHost(host)) {
    throw new Error(
      `refusing to bind ${host}: use loopback or this device's Tailscale address, never a wildcard/public interface`,
    );
  }
}

export class AccessControl {
  constructor({ token, tokenPath, secureCookie = false, now = () => Date.now() }) {
    this.token = token;
    this.tokenPath = tokenPath;
    this.secureCookie = secureCookie;
    this.now = now;
  }

  static async create({ runtimeDir, token, secureCookie = false, now } = {}) {
    const tokenPath = path.join(runtimeDir, "access-token.txt");
    let resolved = String(token ?? "").trim();
    let generated = false;
    if (!resolved) {
      try {
        resolved = (await readFile(tokenPath, "utf8")).trim();
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        resolved = randomBytes(24).toString("base64url");
        await writeFile(tokenPath, `${resolved}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
        generated = true;
      }
    }
    if (resolved.length < 24) throw new Error("NIGHTG_ACCESS_TOKEN must contain at least 24 characters");
    const access = new AccessControl({ token: resolved, tokenPath, secureCookie, now });
    access.generated = generated;
    return access;
  }

  #signature(value) {
    return createHmac("sha256", this.token).update(value).digest("base64url");
  }

  issueCookie() {
    const expires = Math.floor(this.now() / 1000) + SESSION_SECONDS;
    const value = `v1.${expires}.${randomBytes(16).toString("base64url")}`;
    const signed = `${value}.${this.#signature(value)}`;
    return `${COOKIE_NAME}=${encodeURIComponent(signed)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_SECONDS}${this.secureCookie ? "; Secure" : ""}`;
  }

  clearCookie() {
    return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${this.secureCookie ? "; Secure" : ""}`;
  }

  validToken(candidate) {
    return equalText(candidate, this.token);
  }

  authenticated(request) {
    const signed = cookies(request)[COOKIE_NAME];
    if (!signed) return false;
    const parts = signed.split(".");
    if (parts.length !== 4 || parts[0] !== "v1") return false;
    const [version, expiresText, nonce, signature] = parts;
    const expires = Number(expiresText);
    if (!Number.isFinite(expires) || expires <= Math.floor(this.now() / 1000)) return false;
    return equalText(signature, this.#signature(`${version}.${expiresText}.${nonce}`));
  }
}

export function sameOrigin(request) {
  const origin = request.headers.origin;
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.host;
  } catch {
    return false;
  }
}
