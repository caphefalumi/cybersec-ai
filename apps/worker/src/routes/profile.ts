import { Hono } from "hono";
import { verifyAuth, generateToken } from "../middleware/auth";
import { ALLOWED_AVATAR_TYPES, MAX_AVATAR_SIZE } from "../config";
import type { Env } from "../types";

const profile = new Hono<{ Bindings: Env }>();

profile.post("/avatar", async (c) => {
  try {
    const authHeader = c.req.header("authorization") || "";
    const verified = await verifyAuth(authHeader);
    if (!verified) {
      return c.json({ error: "Missing or invalid authorization header" }, 401);
    }
    const { userId, payload } = verified;
    const tokenEmail = typeof payload.email === "string" ? payload.email : null;
    const tokenName = typeof payload.name === "string" ? payload.name : null;

    const formData = await c.req.formData();
    const file = formData.get("avatar") as File | null;

    if (!file) {
      return c.json({ error: "No avatar file provided (expected field name: avatar)" }, 400);
    }

    if (file.size > MAX_AVATAR_SIZE) {
      return c.json({ error: "File too large. Maximum size is 2MB" }, 400);
    }

    const mimeType = file.type.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_AVATAR_TYPES.includes(mimeType as (typeof ALLOWED_AVATAR_TYPES)[number])) {
      return c.json(
        { error: `Invalid file type: ${mimeType}. Allowed: JPEG, PNG, WebP, GIF` },
        400,
      );
    }

    const ext = mimeType.split("/")[1] || "png";
    const fileName = `avatar-${userId}-${Date.now()}.${ext}`;
    // Public route serves objects by this prefix convention.
    const key = `avatars/${fileName}`;
    const body = await file.arrayBuffer();

    await c.env.AVATARS.put(key, body, {
      httpMetadata: { contentType: mimeType },
      customMetadata: {
        userId,
        uploadedAt: new Date().toISOString(),
      },
    });

    const avatarUrl = `/api/profile/avatar/${fileName}`;

    const existingUser = await c.env.DB.prepare("SELECT id FROM users WHERE id = ?")
      .bind(userId)
      .first<{ id: string }>();

    if (existingUser) {
      const updateResult = await c.env.DB.prepare("UPDATE users SET avatar_url = ? WHERE id = ?")
        .bind(avatarUrl, userId)
        .run();

      if (!updateResult.meta?.changes) {
        return c.json({ error: "User no longer exists or avatar update failed" }, 500);
      }
    } else {
      if (!tokenEmail) {
        return c.json({ error: "Cannot create user without email in token" }, 400);
      }

      try {
        await c.env.DB.prepare(
          "INSERT INTO users (id, email, name, avatar_url) VALUES (?, ?, ?, ?)",
        )
          .bind(userId, tokenEmail, tokenName, avatarUrl)
          .run();
      } catch (error) {
        // Handle the race where another request creates the same user between
        // SELECT and INSERT.
        if (error instanceof Error && error.message.includes("UNIQUE constraint failed")) {
          const updateAfterConflictResult = await c.env.DB.prepare(
            "UPDATE users SET avatar_url = ? WHERE id = ?",
          )
            .bind(avatarUrl, userId)
            .run();

          if (!updateAfterConflictResult.meta?.changes) {
            return c.json({ error: "Avatar update failed after user conflict resolution" }, 500);
          }
        } else {
          throw error;
        }
      }
    }

    const persisted = await c.env.DB.prepare("SELECT avatar_url FROM users WHERE id = ?")
      .bind(userId)
      .first<{ avatar_url: string | null }>();

    // Verify persistence before token re-issue so downstream JWT picture claim
    // always matches database state.
    if (!persisted || persisted.avatar_url !== avatarUrl) {
      return c.json({ error: "Avatar uploaded but failed to persist profile avatar_url" }, 500);
    }

    // Generate new JWT token with updated avatar URL
    const newToken = await generateToken(
      userId,
      tokenEmail || payload.email || "",
      tokenName || payload.name || "",
      avatarUrl,
    );

    return c.json({ success: true, avatarUrl, key, token: newToken }, 201);
  } catch (error: unknown) {
    console.error("Avatar upload error:", error);
    return c.json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

profile.get("/avatar/:filename", async (c) => {
  try {
    const filename = c.req.param("filename");
    const key = `avatars/${filename}`;

    const object = await c.env.AVATARS.get(key);
    if (!object) {
      return c.json({ error: "Avatar not found" }, 404);
    }

    const headers = new Headers();
    headers.set("Content-Type", object.httpMetadata?.contentType || "image/jpeg");
    headers.set("Cache-Control", "public, max-age=31536000");
    headers.set("ETag", object.etag || "");

    return new Response(object.body, { headers });
  } catch (error: unknown) {
    console.error("Avatar fetch error:", error);
    return c.json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

profile.delete("/avatar", async (c) => {
  try {
    const authHeader = c.req.header("authorization") || "";
    const verified = await verifyAuth(authHeader);
    if (!verified) {
      return c.json({ error: "Missing or invalid authorization header" }, 401);
    }
    const { userId } = verified;

    const prefix = `avatars/avatar-${userId}-`;
    const objects = await c.env.AVATARS.list({ prefix });

    await Promise.all(objects.objects.map((obj) => c.env.AVATARS.delete(obj.key)));

    return c.json({ success: true, deleted: objects.objects.length });
  } catch (error: unknown) {
    console.error("Avatar delete error:", error);
    return c.json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

export default profile;
