import { Hono } from "hono";
import { cors } from "hono/cors";
import type { Env } from "./types";
import authRoutes from "./routes/auth";
import profileRoutes from "./routes/profile";
import predictionRoutes from "./routes/predictions";
import chatbotRoutes from "./routes/chatbot";

const app = new Hono<{ Bindings: Env }>();

app.use(
  "*",
  cors({
    origin: "*",
    allowMethods: ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allowHeaders: ["Content-Type", "Authorization"],
    exposeHeaders: ["Content-Length"],
    maxAge: 86400,
  }),
);

app.options("*", (c) => {
  return new Response(null, { status: 204 });
});

app.get("/health", (c) => {
  return c.json({
    status: "healthy",
    service: "cybersecurity-worker",
    version: "2.0.0",
    timestamp: new Date().toISOString(),
  });
});

app.route("/api/auth", authRoutes);
app.route("/api/profile", profileRoutes);
app.route("/api/predictions", predictionRoutes);
app.route("/api/chatbot", chatbotRoutes);

export default app;
