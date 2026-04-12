import { verify, sign } from "hono/jwt";
import { JWT_SECRET, JWT_EXPIRY_SECONDS } from "../config";
import type { JwtPayload, UserRow } from "../types";

/**
 * Verify a Bearer JWT token and return the user ID.
 * Returns null if the token is invalid or missing.
 */
export async function verifyAuth(
  authHeader: string,
): Promise<{ userId: string; payload: JwtPayload } | null> {
  if (!authHeader.startsWith("Bearer ")) {
    return null;
  }
  const token = authHeader.substring(7);
  try {
    const payload = (await verify(token, JWT_SECRET, "HS256")) as unknown as JwtPayload;
    // Accept both sub and user_id to remain compatible with tokens issued by
    // different versions of the auth route.
    const userId = (payload.sub || payload.user_id || "anonymous") as string;
    return { userId, payload };
  } catch {
    // Callers treat null as unauthorized and return route-specific responses.
    return null;
  }
}

/**
 * Generate a JWT token for an authenticated user.
 */
export async function generateToken(
  userId: string,
  email: string,
  name: string,
  picture: string,
): Promise<string> {
  const exp = Math.floor(Date.now() / 1000) + JWT_EXPIRY_SECONDS;
  return sign(
    {
      sub: userId,
      user_id: userId,
      email,
      name,
      picture,
      exp,
    },
    JWT_SECRET,
    "HS256",
  );
}

/**
 * Get user from DB by ID.
 */
export async function getUserById(db: D1Database, userId: string): Promise<UserRow | null> {
  const user = await db.prepare("SELECT * FROM users WHERE id = ?").bind(userId).first<UserRow>();
  return user ?? null;
}

/**
 * Create a new user in the database.
 */
export async function createUser(
  db: D1Database,
  userId: string,
  email: string,
  name: string,
  avatarUrl: string,
): Promise<void> {
  await db
    .prepare("INSERT INTO users (id, email, name, avatar_url) VALUES (?, ?, ?, ?)")
    .bind(userId, email, name, avatarUrl)
    .run();
}
