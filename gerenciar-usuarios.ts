// Edge Function "gerenciar-usuarios": cadastro de usuários do app de frota.
// Só quem tem app_metadata.role = 'admin' pode usar. A chave service_role fica só aqui
// (o Supabase já fornece SUPABASE_URL, SUPABASE_ANON_KEY e SUPABASE_SERVICE_ROLE_KEY às funções).
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const URL_ = Deno.env.get("SUPABASE_URL")!;
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(URL_, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });

const BAN = "876000h"; // ~100 anos = desativado

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);

  // Quem está chamando?
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: who, error: whoErr } = await admin.auth.getUser(token);
  if (whoErr || !who?.user) return json({ error: "Faça login novamente" }, 401);
  if (who.user.app_metadata?.role !== "admin") return json({ error: "Apenas administradores podem gerenciar usuários" }, 403);

  let b: Record<string, string>;
  try { b = await req.json(); } catch { return json({ error: "JSON inválido" }, 400); }
  const perfilOk = (p: string) => (p === "admin" ? "admin" : "motorista");

  try {
    switch (b.acao) {
      case "listar": {
        const { data, error } = await admin.auth.admin.listUsers({ page: 1, perPage: 1000 });
        if (error) throw error;
        const usuarios = data.users.map((u) => ({
          id: u.id,
          email: u.email,
          nome: u.user_metadata?.nome || "",
          perfil: u.app_metadata?.role === "admin" ? "admin" : "motorista",
          ultimo_acesso: u.last_sign_in_at,
          ativo: !(u.banned_until && new Date(u.banned_until) > new Date()),
        }));
        return json({ usuarios });
      }
      case "criar": {
        if (!b.email || !b.senha || String(b.senha).length < 6) return json({ error: "Informe e-mail e senha (mín. 6 caracteres)" }, 400);
        const { data, error } = await admin.auth.admin.createUser({
          email: String(b.email).trim().toLowerCase(),
          password: String(b.senha),
          email_confirm: true,
          user_metadata: { nome: String(b.nome || "").trim() },
          app_metadata: { role: perfilOk(b.perfil) },
        });
        if (error) throw error;
        return json({ ok: true, id: data.user?.id });
      }
      case "senha": {
        if (!b.id || !b.senha || String(b.senha).length < 6) return json({ error: "Senha deve ter no mínimo 6 caracteres" }, 400);
        const { error } = await admin.auth.admin.updateUserById(b.id, { password: String(b.senha) });
        if (error) throw error;
        return json({ ok: true });
      }
      case "perfil": {
        if (b.id === who.user.id) return json({ error: "Você não pode alterar o próprio perfil" }, 400);
        const { error } = await admin.auth.admin.updateUserById(b.id, { app_metadata: { role: perfilOk(b.perfil) } });
        if (error) throw error;
        return json({ ok: true });
      }
      case "desativar":
      case "ativar": {
        if (b.id === who.user.id) return json({ error: "Você não pode desativar a si mesmo" }, 400);
        const { error } = await admin.auth.admin.updateUserById(b.id, { ban_duration: b.acao === "desativar" ? BAN : "none" });
        if (error) throw error;
        return json({ ok: true });
      }
      default:
        return json({ error: "Ação desconhecida" }, 400);
    }
  } catch (e) {
    return json({ error: (e as Error).message || String(e) }, 400);
  }
});
