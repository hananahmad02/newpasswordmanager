import crypto from "node:crypto";
import { query } from "./db.js";
import {
  hashPassword,
  verifyPassword,
  createSession,
  deleteSession,
  getSessionUser,
  setSessionCookie,
  clearSessionCookie,
} from "./auth.js";
import { analyzePassword, generatePassword } from "./password.js";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function sendJson(res, status, data) {
  res.statusCode = status;
  for (const [key, value] of Object.entries(NO_STORE)) res.setHeader(key, value);
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(data));
}

function bodyOf(req) {
  if (req.body && typeof req.body === "object") return req.body;
  return {};
}

function isSecureRequest(req) {
  const proto = req.headers["x-forwarded-proto"];
  if (proto) return String(proto).split(",")[0].trim() === "https";
  return req.socket?.encrypted === true;
}

function publicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    preferences: row.default_length === null || row.default_length === undefined ? null : {
      length: row.default_length,
      includeLowercase: row.include_lowercase,
      includeUppercase: row.include_uppercase,
      includeNumbers: row.include_numbers,
      includeSymbols: row.include_symbols,
      excludeAmbiguous: row.exclude_ambiguous,
    },
  };
}

export async function healthHandler(req, res) {
  try {
    await query("SELECT 1");
    sendJson(res, 200, { ok: true });
  } catch (error) {
    sendJson(res, 503, { ok: false, error: "Database unavailable" });
  }
}

export async function analyzeHandler(req, res) {
  const body = bodyOf(req);
  const password = typeof body.password === "string" ? body.password : "";
  if (password.length > 1024) {
    return sendJson(res, 413, { error: "Password is too long to analyze." });
  }
  sendJson(res, 200, { analysis: analyzePassword(password) });
}

export async function generateHandler(req, res) {
  const body = bodyOf(req);
  const options = {
    length: body.length,
    includeLowercase: body.includeLowercase !== false,
    includeUppercase: body.includeUppercase !== false,
    includeNumbers: body.includeNumbers !== false,
    includeSymbols: body.includeSymbols !== false,
    excludeAmbiguous: body.excludeAmbiguous === true,
  };
  try {
    const result = generatePassword(options);
    sendJson(res, 200, result);
  } catch (error) {
    sendJson(res, 400, { error: error.message });
  }
}

export async function registerHandler(req, res) {
  const body = bodyOf(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";

  if (!EMAIL_RE.test(email) || email.length > 254) {
    return sendJson(res, 400, { error: "Enter a valid email address." });
  }
  if (password.length < 8 || password.length > 128) {
    return sendJson(res, 400, { error: "Password must be 8-128 characters." });
  }

  const existing = await query("SELECT 1 FROM users WHERE email = $1", [email]);
  if (existing.rowCount > 0) {
    return sendJson(res, 409, { error: "An account with this email already exists." });
  }

  const passwordHash = await hashPassword(password);
  const result = await query(
    `INSERT INTO users (email, name, password_hash)
     VALUES ($1, $2, $3)
     RETURNING id, email, name`,
    [email, name || null, passwordHash]
  );
  const user = result.rows[0];

  await query(
    `INSERT INTO security_preferences (user_id) VALUES ($1)
     ON CONFLICT (user_id) DO NOTHING`,
    [user.id]
  );

  const token = await createSession(user.id);
  setSessionCookie(res, token, isSecureRequest(req));
  sendJson(res, 201, {
    user: publicUser({
      ...user,
      default_length: 20,
      include_lowercase: true,
      include_uppercase: true,
      include_numbers: true,
      include_symbols: true,
      exclude_ambiguous: false,
    }),
  });
}

export async function loginHandler(req, res) {
  const body = bodyOf(req);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  const result = await query(
    `SELECT u.id, u.email, u.name, u.password_hash,
            p.default_length, p.include_lowercase, p.include_uppercase,
            p.include_numbers, p.include_symbols, p.exclude_ambiguous
     FROM users u
     LEFT JOIN security_preferences p ON p.user_id = u.id
     WHERE u.email = $1`,
    [email]
  );
  const row = result.rows[0];
  const ok = row ? await verifyPassword(password, row.password_hash) : false;
  if (!ok) return sendJson(res, 401, { error: "Invalid email or password." });

  await query("DELETE FROM sessions WHERE expires_at < NOW()");
  const token = await createSession(row.id);
  setSessionCookie(res, token, isSecureRequest(req));
  sendJson(res, 200, { user: publicUser(row) });
}

export async function logoutHandler(req, res) {
  await deleteSession(req);
  clearSessionCookie(res);
  sendJson(res, 200, { ok: true });
}

export async function meHandler(req, res) {
  const row = await getSessionUser(req);
  if (!row) return sendJson(res, 200, { user: null });
  sendJson(res, 200, { user: publicUser(row) });
}

export async function preferencesHandler(req, res) {
  const user = await getSessionUser(req);
  if (!user) return sendJson(res, 401, { error: "Sign in required." });

  if (req.method === "GET") {
    const result = await query(
      `SELECT default_length, include_lowercase, include_uppercase,
              include_numbers, include_symbols, exclude_ambiguous
       FROM security_preferences WHERE user_id = $1`,
      [user.id]
    );
    const row = result.rows[0];
    return sendJson(res, 200, {
      preferences: row ? {
        length: row.default_length,
        includeLowercase: row.include_lowercase,
        includeUppercase: row.include_uppercase,
        includeNumbers: row.include_numbers,
        includeSymbols: row.include_symbols,
        excludeAmbiguous: row.exclude_ambiguous,
      } : null,
    });
  }

  if (req.method === "PUT") {
    const body = bodyOf(req);
    const prefs = body.preferences && typeof body.preferences === "object" ? body.preferences : body;
    const length = Number(prefs.length);
    if (!Number.isInteger(length) || length < 8 || length > 128) {
      return sendJson(res, 400, { error: "Length must be between 8 and 128." });
    }
    const toBool = (value, fallback) => (typeof value === "boolean" ? value : fallback);
    const values = [
      length,
      toBool(prefs.includeLowercase, true),
      toBool(prefs.includeUppercase, true),
      toBool(prefs.includeNumbers, true),
      toBool(prefs.includeSymbols, true),
      toBool(prefs.excludeAmbiguous, false),
      user.id,
    ];
    const result = await query(
      `INSERT INTO security_preferences
         (default_length, include_lowercase, include_uppercase,
          include_numbers, include_symbols, exclude_ambiguous, user_id)
       VALUES ($1,$2,$3,$4,$5,$6,$7)
       ON CONFLICT (user_id) DO UPDATE SET
         default_length = EXCLUDED.default_length,
         include_lowercase = EXCLUDED.include_lowercase,
         include_uppercase = EXCLUDED.include_uppercase,
         include_numbers = EXCLUDED.include_numbers,
         include_symbols = EXCLUDED.include_symbols,
         exclude_ambiguous = EXCLUDED.exclude_ambiguous,
         updated_at = NOW()
       RETURNING default_length, include_lowercase, include_uppercase,
                 include_numbers, include_symbols, exclude_ambiguous`,
      values
    );
    const row = result.rows[0];
    return sendJson(res, 200, {
      preferences: {
        length: row.default_length,
        includeLowercase: row.include_lowercase,
        includeUppercase: row.include_uppercase,
        includeNumbers: row.include_numbers,
        includeSymbols: row.include_symbols,
        excludeAmbiguous: row.exclude_ambiguous,
      },
    });
  }

  sendJson(res, 405, { error: "Method not allowed." });
}

export function withErrors(handler) {
  return async (req, res) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (!res.writableEnded) {
        sendJson(res, 500, { error: "Something went wrong. Please try again." });
      }
    }
  };
}
