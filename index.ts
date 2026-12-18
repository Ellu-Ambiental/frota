// Edge Function: recebe quadros do vídeo (JPEG em base64) + prompt e pergunta ao Google Gemini.
// A chave fica só aqui (segredo GEMINI_API_KEY), nunca no navegador.
// Deploy: supabase functions deploy analisar-video
// Segredos: supabase secrets set GEMINI_API_KEY=... [GEMINI_MODEL=gemini-3.5-flash]
// A verificação de JWT (padrão do Supabase) garante que só usuários logados chamam a função.

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return json({ error: "GEMINI_API_KEY não configurada no Supabase" }, 500);
  const model = Deno.env.get("GEMINI_MODEL") || "gemini-3.5-flash";

  let body: { prompt?: string; images?: string[] };
  try { body = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const prompt = String(body.prompt || "").slice(0, 8000);
  const images = (Array.isArray(body.images) ? body.images : []).slice(0, 12).filter((s) => typeof s === "string");
  if (!prompt || !images.length) return json({ error: "Envie prompt e images" }, 400);

  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{
        role: "user",
        parts: [
          { text: prompt },
          ...images.map((data) => ({ inline_data: { mime_type: "image/jpeg", data } })),
        ],
      }],
      generationConfig: { temperature: 0.2, responseMimeType: "application/json" },
    }),
  });

  const out = await r.json().catch(() => ({}));
  if (!r.ok) return json({ error: `Gemini ${r.status}: ${out?.error?.message || "erro"}` }, r.status === 429 ? 429 : 502);

  const text = (out?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
  try {
    return json(JSON.parse(text.replace(/^```(json)?|```$/g, "").trim()));
  } catch {
    return json({ error: "Resposta da IA fora do formato esperado" }, 502);
  }
});
