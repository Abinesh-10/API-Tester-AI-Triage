import dotenv from "dotenv";

dotenv.config();

export const config = {
  databaseUrl:
    process.env.DATABASE_URL ??
    "postgres://apiscanner:apiscanner@localhost:5432/apiscanner",
  anthropicApiKey: process.env.ANTHROPIC_API_KEY ?? "",
  anthropicModel: process.env.ANTHROPIC_MODEL ?? "claude-opus-4-8",
  port: Number(process.env.PORT ?? 4000),
  frontendOrigin: process.env.FRONTEND_ORIGIN ?? "http://localhost:5173",
};

export const triageEnabled = (): boolean => config.anthropicApiKey.length > 0;
