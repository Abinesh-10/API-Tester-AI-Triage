import cors from "cors";
import express from "express";
import { config, triageEnabled } from "./config";
import { reportsRouter } from "./routes/reports";
import { scansRouter } from "./routes/scans";
import { statsRouter } from "./routes/stats";
import { targetsRouter } from "./routes/targets";

const app = express();

app.use(cors({ origin: config.frontendOrigin }));
app.use(express.json({ limit: "2mb" }));

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, triageEnabled: triageEnabled() });
});

app.use("/api/targets", targetsRouter);
app.use("/api/scans", scansRouter);
app.use("/api/scans", reportsRouter); // GET /api/scans/:id/report.pdf
app.use("/api/stats", statsRouter);

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error("[unhandled]", err);
  res.status(500).json({ error: err instanceof Error ? err.message : "internal error" });
});

app.listen(config.port, () => {
  console.log(`[api] listening on http://localhost:${config.port}`);
  console.log(`[api] triage ${triageEnabled() ? "ENABLED" : "DISABLED (set ANTHROPIC_API_KEY)"}`);
});
