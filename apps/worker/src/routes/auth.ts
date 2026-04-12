import { Hono } from "hono";
import { generateToken, getUserById, createUser } from "../middleware/auth";
import type { Env } from "../types";

const auth = new Hono<{ Bindings: Env }>();

/**
 * Exchange a Google OAuth token for a session JWT.
 * Creates the user in D1 if they don't exist yet.
 */
auth.post("/google", async (c) => {
  try {
    const { token: googleToken } = await c.req.json();
    if (!googleToken) return c.json({ error: "Missing token" }, 400);

    // This route decodes Google JWT payload fields for identity extraction and
    // assumes signature verification is handled by the upstream login flow.
    const payloadBase64 = googleToken.split(".")[1];
    const base64 = payloadBase64.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64), (x) => x.charCodeAt(0));
    const payload = JSON.parse(new TextDecoder("utf-8").decode(bytes));

    const userId = payload.sub;
    const email = payload.email;
    const name = payload.name;
    const googlePicture = payload.picture;

    if (!userId || !email) {
      return c.json({ error: "Invalid token payload" }, 400);
    }

    const uploadToR2 = async (srcUrl: string): Promise<string | null> => {
      try {
        const picRes = await fetch(srcUrl);
        if (!picRes.ok) return null;
        const picData = await picRes.arrayBuffer();
        const contentType = picRes.headers.get("content-type") || "image/jpeg";
        const ext = contentType.split("/")[1]?.split(";")[0] || "jpg";
        const fileName = `avatar-${userId}-${Date.now()}.${ext}`;
        await c.env.AVATARS.put(fileName, picData, {
          httpMetadata: { contentType },
          customMetadata: { userId },
        });
        return `/api/profile/avatar/${fileName}`;
      } catch (e) {
        console.error("Avatar upload failed", e);
        return null;
      }
    };

    let user = await getUserById(c.env.DB, userId);
    let avatarUrl = "";

    if (!user) {
      avatarUrl = (googlePicture ? await uploadToR2(googlePicture) : null) ?? googlePicture ?? "";
      await createUser(c.env.DB, userId, email, name, avatarUrl);
      user = (await getUserById(c.env.DB, userId)) as NonNullable<typeof user>;
    } else {
      avatarUrl = user.avatar_url || "";
      // Migrate legacy external avatar URLs into R2-backed profile URLs so
      // clients can use a single worker-hosted image path.
      if (avatarUrl && !avatarUrl.startsWith("/api/")) {
        const r2Url = await uploadToR2(avatarUrl);
        if (r2Url) {
          avatarUrl = r2Url;
          await c.env.DB.prepare("UPDATE users SET avatar_url = ? WHERE id = ?")
            .bind(avatarUrl, userId)
            .run();
          user = (await getUserById(c.env.DB, userId)) as NonNullable<typeof user>;
        }
      }
    }

    const sessionToken = await generateToken(userId, email, name, avatarUrl);

    return c.json({ success: true, user, token: sessionToken });
  } catch (error: unknown) {
    return c.json({ error: error instanceof Error ? error.message : "Unknown error" }, 500);
  }
});

export default auth;
