// GET /api/status → {ai, gemini, live, demo}. Lets the page hide AI-only features when no model is reachable, name
// Google Gemini when that is what answers,
// and tells it the live walker counter is reachable (the page falls back to offline estimates otherwise).
import { hasKey, json, warm } from './_lib.js';

export async function GET(): Promise<Response> {
  const ai = await hasKey();
  if (ai) warm();
  return json({ ai, gemini: !!process.env.GEMINI_API_KEY, live: true, demo: process.env.WAYFINDER_DEMO === '1' });
}
