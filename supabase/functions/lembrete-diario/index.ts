// RotinaLab - lembrete diario ("Faltam 3 pra fechar o dia: ...").
// Quem chama:
//  1) o relogio do banco (header x-lembrete = senha que so existe na tabela ritual_config): {acao:"rodar"}
//  2) o app, com login: {acao:"chave"} devolve a chave publica; {acao:"teste"} manda um de teste.
// Precisa estar com "Verify JWT" DESLIGADO: o relogio nao tem login, e o login do app e conferido aqui.
import { createClient } from "npm:@supabase/supabase-js@2";
import webpush from "npm:web-push@3";
import { Buffer } from "node:buffer";

const SITE = "https://rotinalab.edilainesantos.com";
const CORS = {
  "Access-Control-Allow-Origin": SITE,
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-region, x-retry-count, traceparent, tracestate, baggage",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const db = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "");
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { ...CORS, "Content-Type": "application/json" } });

async function config(chave: string): Promise<string | null> {
  const { data } = await db.from("ritual_config").select("valor").eq("chave", chave).maybeSingle();
  return data?.valor ?? null;
}
// cria as chaves na primeira vez e guarda no banco; depois usa sempre as mesmas
async function chaves() {
  let texto = await config("vapid");
  if (!texto) {
    await db.from("ritual_config").upsert({ chave: "vapid", valor: JSON.stringify(webpush.generateVAPIDKeys()) }, { onConflict: "chave", ignoreDuplicates: true });
    texto = await config("vapid");
  }
  if (!texto) throw new Error("sem chaves");
  return JSON.parse(texto) as { publicKey: string; privateKey: string };
}
async function mandar(userId: string, titulo: string, corpo: string) {
  const k = await chaves();
  webpush.setVapidDetails(SITE, k.publicKey, k.privateKey);
  const { data } = await db.from("ritual_push").select("*").eq("user_id", userId);
  let enviados = 0;
  for (const a of data ?? []) {
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, Buffer.from(JSON.stringify({ titulo, corpo, url: "./?dia=1#hoje" }), "utf8"), { TTL: 3 * 3600 });
      enviados++;
    } catch (e: any) {
      // aparelho que cancelou: tira da lista
      if (e?.statusCode === 404 || e?.statusCode === 410) await db.from("ritual_push").delete().eq("id", a.id);
      else console.error("push", e?.statusCode, e?.body ?? e?.message);
    }
  }
  return enviados;
}
const agoraSP = () => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()).map((x) => [x.type, x.value]));
  return { dia: `${p.year}-${p.month}-${p.day}`, hora: `${p.hour}:${p.minute}` };
};
function frase(faltas: { curto: string }[]) {
  const n = faltas.length, l = faltas.map((f) => f.curto), m = l.slice(0, 4);
  const lista = n > 4 ? `${m.join(", ")} e mais ${n - 4}` : n > 1 ? `${m.slice(0, -1).join(", ")} e ${m[n - 1]}` : m[0];
  return `${n === 1 ? "Falta 1" : `Faltam ${n}`} pra fechar o dia: ${lista}.`;
}

async function rodar() {
  const { dia, hora } = agoraSP();
  const { data } = await db.from("ritual_perfil").select("user_id, lembrete_hora").eq("lembrete_ativo", true).lte("lembrete_hora", hora).or(`lembrete_enviado.is.null,lembrete_enviado.neq.${dia}`);
  let enviados = 0;
  for (const p of data ?? []) {
    // marca antes de mandar: se o relogio chamar duas vezes, nao repete o aviso
    const { data: pego } = await db.from("ritual_perfil").update({ lembrete_enviado: dia }).eq("user_id", p.user_id).or(`lembrete_enviado.is.null,lembrete_enviado.neq.${dia}`).select("user_id");
    if (!pego?.length) continue;
    const { data: itens, error } = await db.rpc("ritual_dia", { p_user: p.user_id, p_data: dia });
    if (error) { console.error("ritual_dia", error.message); continue; }
    const faltas = (itens ?? []).filter((i: any) => !i.feito);
    if (faltas.length) enviados += await mandar(p.user_id, "RotinaLab", frase(faltas));
  }
  return enviados;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  try {
    const corpo = await req.json().catch(() => ({})) as { acao?: string };
    const senha = req.headers.get("x-lembrete");
    if (senha) {
      if (senha !== (await config("lembrete_senha"))) return json({ erro: "Nao autorizado" }, 401);
      return json({ enviados: await rodar() });
    }
    const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
    const { data } = jwt ? await db.auth.getUser(jwt) : { data: null };
    if (!data?.user) return json({ erro: "Nao autorizado" }, 401);
    if (corpo.acao === "chave") return json({ chave: (await chaves()).publicKey });
    if (corpo.acao === "teste") {
      const { data: itens } = await db.rpc("ritual_dia", { p_user: data.user.id, p_data: agoraSP().dia });
      const faltas = (itens ?? []).filter((i: any) => !i.feito);
      return json({ enviados: await mandar(data.user.id, "RotinaLab · teste", faltas.length ? frase(faltas) : "Tudo feito hoje. É assim que o lembrete vai chegar.") });
    }
    return json({ erro: "Acao desconhecida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ erro: "Falha no servidor" }, 500);
  }
});
