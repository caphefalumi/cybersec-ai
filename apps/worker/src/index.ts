import { Hono } from "hono";
import { cors } from "hono/cors";
import { swaggerUI } from "@hono/swagger-ui";
import type { Env } from "./types";
import authRoutes from "./routes/auth";
import profileRoutes from "./routes/profile";
import predictionRoutes from "./routes/predictions";
import chatbotRoutes from "./routes/chatbot";
import { openapiSpec } from "./openapi";

const app = new Hono<{ Bindings: Env }>();

// Allow any origin because the Worker is a public API consumed by a
// separately-hosted SPA; credentials are controlled by JWT, not cookies.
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

// Explicit OPTIONS handler to ensure preflight requests short-circuit before
// reaching authenticated route handlers.
app.options("*", () => {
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

// Swagger UI served at /docs; the raw spec is at /openapi.json so external
// tools like Postman can import it directly.
app.get("/docs", swaggerUI({ url: "/openapi.json" }));
app.get("/openapi.json", (c) => c.json(openapiSpec));

export default app;
