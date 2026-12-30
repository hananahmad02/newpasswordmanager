import express from "express";
import {
  healthHandler,
  analyzeHandler,
  generateHandler,
  registerHandler,
  loginHandler,
  logoutHandler,
  meHandler,
  preferencesHandler,
  withErrors,
} from "./handlers.js";

export function createApp() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "100kb" }));

  app.use((req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
    next();
  });

  app.get("/api/health", withErrors(healthHandler));
  app.post("/api/analyze", withErrors(analyzeHandler));
  app.post("/api/generate", withErrors(generateHandler));
  app.post("/api/auth/register", withErrors(registerHandler));
  app.post("/api/auth/login", withErrors(loginHandler));
  app.post("/api/auth/logout", withErrors(logoutHandler));
  app.get("/api/auth/me", withErrors(meHandler));
  app.get("/api/preferences", withErrors(preferencesHandler));
  app.put("/api/preferences", withErrors(preferencesHandler));

  return app;
}
