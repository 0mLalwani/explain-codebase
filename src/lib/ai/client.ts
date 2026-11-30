import OpenAI from "openai";

/*
  The only place the AI client is constructed. OpenRouter speaks the OpenAI
  protocol, so the call shape is unchanged and the key is a paid account with a
  spend limit rather than a free tier that runs out mid-analysis.

  The model is pinned to one exact id and that id is part of every cache key.
  Pointing this at a different model re-asks the model rather than serving a
  paragraph written by the old one.

  The key is read when a call is made, not at module load, so the app still
  boots and builds without it.
*/
// export const AI_MODEL = "deepseek/deepseek-v4-flash-0731";
export const AI_MODEL = "mistralai/mistral-nemo";
const OPENROUTER_BASE_URL = "https://openrouter.ai/api/v1";

let client: OpenAI | null = null;

export function aiConfigured(): boolean {
  const key = process.env.OPENROUTER_API_KEY;
  return typeof key === "string" && key.trim() !== "";
}

export function aiClient(): OpenAI {
  const key = process.env.OPENROUTER_API_KEY;

  if (!key || key.trim() === "") {
    throw new Error(
      "Missing OPENROUTER_API_KEY. Add it to .env.local; explanations and file labelling need it.",
    );
  }

  client ??= new OpenAI({
    apiKey: key,
    baseURL: OPENROUTER_BASE_URL,
    maxRetries: 2,
    timeout: 120_000,
  });

  return client;
}
