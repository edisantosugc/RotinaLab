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
async function mandar(userId: string, titulo: string, corpo: string, url = "./?dia=1#hoje") {
  const k = await chaves();
  webpush.setVapidDetails(SITE, k.publicKey, k.privateKey);
  const { data } = await db.from("ritual_push").select("*").eq("user_id", userId);
  let enviados = 0;
  for (const a of data ?? []) {
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } }, Buffer.from(JSON.stringify({ titulo, corpo, url }), "utf8"), { TTL: 3 * 3600 });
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
type Item = { tipo: string; curto: string; copos?: number; feito: boolean };
// frases do lembrete: {n} = como ela quer ser chamada, {l} = o que falta. Troca uma por dia.
const FRASES: Record<string, [string, string][]> = {
  geral: [
    ["Ei, {n}! Bora fechar o dia? 💙", "Ainda falta marcar: {l}."],
    ["{n}, o dia não se fecha sozinho 👀", "Bora de check-in? Falta: {l}."],
    ["Bora de check-in, {n}? ✅", "Só falta me contar: {l}."],
    ["{n}, fez e esqueceu de marcar? 🫣", "Tá faltando: {l}."],
  ],
  pouco: [
    ["{n}, falta pouquinho ✨", "{l}, e o dia tá completo."],
    ["Ei, {n}! Quase lá 💙", "Só falta: {l}."],
  ],
  uma: [
    ["{n}, só falta uma coisinha 💙", "{l}. Marca e o dia tá feito!"],
    ["Ei, {n}, é só isso! ✨", "Falta {l} e fechou o dia."],
  ],
  agua: [
    ["{n}, só falta a aguinha 💧", "{l} e fecha o dia. Bora?"],
    ["Bora de água, {n}? 💧", "{l} e tá tudo feito!"],
  ],
  tudo: [
    ["{n}, falta tudo ainda! 😂", "Dia corrido? Me conta pelo menos o que você fez."],
    ["Eita, {n}... nadinha hoje? 🙈", "Aposto que fez e esqueceu de marcar. Bora de check-in?"],
    ["{n}, seu quadro tá em branco 👀", "Nem a água? Bora marcar o que rolou hoje."],
  ],
};
const maiuscula = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export function montar(itens: Item[], nome: string, dia: string): [string, string] {
  const faltas = itens.filter((i) => !i.feito), n = faltas.length, l = faltas.map((f) => f.curto.replace("copos", "copinhos").replace("copo ", "copinho "));
  const lista = n > 5 ? `${l.slice(0, 4).join(", ")} e mais ${n - 4}` : n > 1 ? `${l.slice(0, -1).join(", ")} e ${l[n - 1]}` : l[0] ?? "";
  // nada marcado no dia inteiro (nem um copo de agua)
  const nada = n > 2 && n === itens.length && !itens.some((i) => i.copos);
  const caso = nada ? "tudo" : n === 1 && faltas[0].tipo === "agua" ? "agua" : n === 1 ? "uma" : n <= 3 ? "pouco" : "geral";
  // com 2 ou 3 faltando, reveza tambem com as frases gerais
  const opcoes = caso === "pouco" ? [...FRASES.geral, ...FRASES.pouco] : FRASES[caso];
  const [t, c] = opcoes[Math.floor(Date.parse(dia + "T12:00:00Z") / 864e5) % opcoes.length];
  const por = (s: string) => s.replace("{n}", nome).replace("{l}", lista);
  return [maiuscula(por(nome ? t : t.replace(/, \{n\}|\{n\}, /, ""))), maiuscula(por(c))];
}

async function rodar() {
  const { dia, hora } = agoraSP();
  const { data } = await db.from("ritual_perfil").select("user_id, como_chamar").eq("lembrete_ativo", true).lte("lembrete_hora", hora).or(`lembrete_enviado.is.null,lembrete_enviado.neq.${dia}`);
  let enviados = 0;
  for (const p of data ?? []) {
    // marca antes de mandar: se o relogio chamar duas vezes, nao repete o aviso
    const { data: pego } = await db.from("ritual_perfil").update({ lembrete_enviado: dia }).eq("user_id", p.user_id).or(`lembrete_enviado.is.null,lembrete_enviado.neq.${dia}`).select("user_id");
    if (!pego?.length) continue;
    const { data: itens, error } = await db.rpc("ritual_dia", { p_user: p.user_id, p_data: dia });
    if (error) { console.error("ritual_dia", error.message); continue; }
    if ((itens ?? []).some((i: Item) => !i.feito)) enviados += await mandar(p.user_id, ...montar(itens, p.como_chamar ?? "", dia));
  }
  // outros avisos (ex.: desacelerar): o banco diz pra quem, o texto e a tela que abre
  const { data: avisos, error: erroAvisos } = await db.rpc("ritual_pegar_avisos");
  if (erroAvisos) console.error("ritual_pegar_avisos", erroAvisos.message);
  for (const a of avisos ?? []) enviados += await mandar(a.user_id, a.titulo, a.corpo, a.url);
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
      const { dia } = agoraSP();
      const { data: itens } = await db.rpc("ritual_dia", { p_user: data.user.id, p_data: dia });
      const { data: perfil } = await db.from("ritual_perfil").select("como_chamar").eq("user_id", data.user.id).maybeSingle();
      const falta = (itens ?? []).some((i: Item) => !i.feito);
      const [titulo, texto] = falta ? montar(itens, perfil?.como_chamar ?? "", dia) : ["Tudo feito hoje! 🎉", "Teste do lembrete: quando faltar algo, ele chega assim."];
      return json({ enviados: await mandar(data.user.id, titulo, texto) });
    }
    return json({ erro: "Acao desconhecida" }, 400);
  } catch (e) {
    console.error(e);
    return json({ erro: "Falha no servidor" }, 500);
  }
});
