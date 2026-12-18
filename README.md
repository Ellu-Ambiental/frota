# Frota – check list do veículo · Éllu Ambiental

App web para a vistoria dos veículos da frota (Fiat Strada 2026, Renault Kwid 2026, VW Saveiro 2027), no padrão do check list impresso: avarias por vista (frente, traseira, laterais, topo), os 10 itens de verificação e limpeza/organização. O motorista pode filmar a volta no carro e a IA (Google Gemini, plano gratuito) pré-preenche o que consegue ver.

**Tudo gratuito:** GitHub Pages (site) + Supabase Free (login, banco e fotos) + Gemini API Free (leitura do vídeo).

## Estrutura

| Arquivo | O que é |
|---|---|
| `index.html`, `app.js`, `img/` | O app (roda no GitHub Pages) |
| `config.js` | URL e anon key do Supabase — **preencher** |
| `supabase/schema.sql` | Tabelas, segurança (RLS) e bucket de fotos |
| `supabase/functions/analisar-video/index.ts` | Função que chama o Gemini com a chave escondida |

## Configuração (uma vez só)

### 1. Supabase (projeto novo)
1. Crie o projeto em https://supabase.com (plano Free).
2. **SQL Editor** → cole e rode `supabase/schema.sql`.
3. **Authentication → Sign In / Providers → Email**: desligue *Allow new users to sign up* (só a Qualidade cadastra os motoristas).
4. **Authentication → Users → Add user**: crie um usuário por motorista (e-mail + senha, marque *Auto Confirm*). Opcional: em *User Metadata* coloque `{"nome": "Nome do Motorista"}` para o nome vir preenchido.
5. **Project Settings → API**: copie *Project URL* e *anon public key* para o `config.js`.

### 2. Chave gratuita do Gemini (leitura do vídeo)
1. Acesse https://aistudio.google.com/apikey com uma conta Google e crie uma chave (não precisa de cartão).
2. No Supabase: **Edge Functions → Secrets** → adicione `GEMINI_API_KEY` com a chave.
   Opcional: `GEMINI_MODEL` (padrão `gemini-3.5-flash`).
3. **Edge Functions → Deploy a new function → Via Editor**, nome `analisar-video`, cole o conteúdo de `supabase/functions/analisar-video/index.ts` e faça o deploy (deixe *Verify JWT* ligado).
   Pela linha de comando: `supabase functions deploy analisar-video`.

> No plano gratuito o Google pode usar os dados enviados (os quadros do vídeo) para melhorar os produtos dele. Se isso for um problema, ative o faturamento no AI Studio (plano pago, centavos por vistoria) — o código não muda.
> Sem a chave, o app funciona normalmente com preenchimento manual.

### 3. GitHub Pages
**Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`**.
O app fica em https://ellu-ambiental.github.io/frota/

## Uso no celular
Abra o link, entre com e-mail e senha e use *Adicionar à tela inicial* para virar um ícone. O botão de vídeo abre a câmera traseira. Filme 30–60 s: volta lenta no carro, pneus, capô aberto e painel ligado.

## Regras
- Vistoria só salva com todos os itens marcados e com descrição em toda não conformidade (NC).
- Vistorias salvas não podem ser editadas nem apagadas pelo app (registro).
- 4 quadros do vídeo ficam guardados como fotos da vistoria (bucket privado `frota-fotos`).
