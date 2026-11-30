// Smell Yeah! ERP — "ai" Edge Function (Supabase).
// Forwards the website's AI requests to Anthropic's Messages API so the API key never reaches the browser.
// Secret required: ANTHROPIC_API_KEY. Optional: AI_MODEL (default model), AI_MODEL_QUICK (fast model for barcode reading).

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);
  const key = Deno.env.get("ANTHROPIC_API_KEY");
  if (!key) return json({ error: "ANTHROPIC_API_KEY is not set on the ai function" }, 500);

  let body: { messages?: unknown[]; tools?: unknown[]; tier?: string; json?: boolean };
  try { body = await req.json(); } catch { return json({ error: "Bad JSON" }, 400); }
  const messages = Array.isArray(body.messages) ? body.messages : [];
  if (!messages.length) return json({ error: "No messages" }, 400);
  const size = JSON.stringify(messages).length;
  if (size > 400_000) return json({ error: "Request too large" }, 413);

  const model = body.tier === "quick"
    ? (Deno.env.get("AI_MODEL_QUICK") || "claude-haiku-5-5")
    : (Deno.env.get("AI_MODEL") || "claude-sonnet-5-5");

  const payload: Record<string, unknown> = {
    model,
    max_tokens: body.tier === "quick" ? 400 : 4000,
    messages,
    system: "You are built into Smell Yeah! Candles' ERP website (a student project for a fictional men's candle company)." +
      (body.json ? " The caller will machine-parse your final reply as JSON: reply with only the JSON value." : ""),
  };
  if (Array.isArray(body.tools) && body.tools.length) payload.tools = body.tools.slice(0, 16);

  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: (data as { error?: { message?: string } })?.error?.message || `Anthropic error ${r.status}` }, r.status === 429 ? 429 : 502);
  return json({ content: (data as { content?: unknown }).content, stop_reason: (data as { stop_reason?: string }).stop_reason });
});
