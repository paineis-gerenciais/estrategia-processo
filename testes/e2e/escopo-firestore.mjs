// "Do escopo à avaliação" grava e lê do Firestore de verdade (emulador), pelo navegador, com as regras de firestore.rules:
// dois grupos, o facilitador sorteando e a parte 2. Uso: npm run test:e2e:firestore (Java + Playwright com Chromium).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, getDocs, collection } from "firebase/firestore";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PROJETO = "demo-estrategia-processo";
const EMULADOR = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const CONFIG = `window.EP_CONFIG = { firebase: { apiKey: "demo", projectId: "${PROJETO}", appId: "1:0:web:demo" }, colecao: "grupos", emulador: "${EMULADOR}" };`;
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };

const servidor = createServer(async (req, res) => {
  const caminho = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  if (caminho === "/config.js") { res.writeHead(200, { "content-type": TIPOS[".js"] }); return res.end(CONFIG); }
  try {
    const arquivo = join(process.cwd(), caminho.endsWith("/") ? caminho + "index.html" : caminho);
    res.writeHead(200, { "content-type": TIPOS[extname(arquivo)] || "application/octet-stream" });
    res.end(await readFile(arquivo));
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${servidor.address().port}/escopo-avaliacao/`;

const amb = await initializeTestEnvironment({ projectId: PROJETO, firestore: { rules: await readFile("firestore.rules", "utf8") } });
const navegador = await chromium.launch();
const comoAdmin = async (fn) => { let r; await amb.withSecurityRulesDisabled(async (c) => { r = await fn(c.firestore()); }); return r; };
const P1 = { escopo: "Dentro: base temporária. Fora: obra.", cronograma: "M1 requisitos; M6 base pronta", riscos: "1) licitação\n2) efetivo\n3) acesso" };
const P2 = { ambiguo: "Qual região?", cronograma: "Licitação ignorada", risco: "Rotatividade" };

try {
  await amb.clearFirestore();
  const erros = [];
  // Um perfil de navegador por participante, como na sala (cada grupo no seu aparelho). No mesmo perfil, as
  // conexões abertas do Firestore de várias abas esgotam o limite de 6 conexões por endereço e as gravações travam.
  const abrir = async (sufixo = "") => {
    const ctx = await navegador.newContext({ viewport: { width: 1366, height: 800 } });
    ctx.setDefaultTimeout(20000);
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(e.message));
    await p.goto(url + sufixo);
    return p;
  };
  const salvo = (p) => p.waitForFunction(() => document.getElementById("salvamento").textContent === "Salvo");

  async function grupoConclui(p, nome) {
    await p.fill("#nome-grupo", nome);
    await p.click("#btn-comecar");
    await p.waitForSelector('section[data-etapa="2"]:not([hidden])');
    for (const [c, t] of Object.entries(P1)) await p.fill(`textarea[data-parte="1"][data-campo="${c}"]`, t);
    await salvo(p);
    await p.click("#btn-concluir-1");
    await p.click("#btn-concluir-sim");
    await p.waitForSelector('section[data-etapa="3"]:not([hidden])');
  }

  const f = await abrir("#facilitador");
  await f.waitForSelector('section[data-vista="facilitador"]:not([hidden])');
  assert.match(await f.locator("#modo").textContent(), /banco/);
  const g1 = await abrir();
  const g2 = await abrir();
  await grupoConclui(g1, "Grupo Ação 1");
  await grupoConclui(g2, "Grupo 2");
  console.log("  ✓ dois grupos gravaram e concluíram a parte 1 pelo navegador");

  const rodada = await comoAdmin(async (db) => (await getDoc(doc(db, "escopo", "atual"))).data().rodada);
  assert.match(rodada, /^r[a-z0-9]{6,30}$/);
  const g1doc = await comoAdmin(async (db) => (await getDoc(doc(db, "escopoRodadas", rodada, "grupos", "grupo-acao-1"))).data());
  assert.equal(g1doc.nome, "Grupo Ação 1");
  assert.deepEqual(g1doc.parte1, P1);
  assert.equal(g1doc.parte1Concluida, true);
  assert.equal(g1doc.versaoDados, 1);
  assert.ok(g1doc.atualizadoEm);
  console.log("  ✓ documento do grupo no formato esperado, na rodada criada pelo app");

  await f.waitForFunction(() => !document.getElementById("btn-sortear").disabled);
  await f.click("#btn-sortear");
  await f.click("#btn-sortear-sim");
  await g1.waitForSelector('section[data-etapa="4"]:not([hidden])');
  await g2.waitForSelector('section[data-etapa="4"]:not([hidden])');
  const pares = await comoAdmin(async (db) => (await getDocs(collection(db, "escopoRodadas", rodada, "pares"))).docs.map((d) => [d.id, d.data().alvo]));
  assert.deepEqual(pares.sort(), [["grupo-2", "grupo-acao-1"], ["grupo-acao-1", "grupo-2"]]);
  console.log("  ✓ sorteio gravado pelas regras (pares e alvos) e os grupos foram para a parte 2 sozinhos");

  await g1.click("#btn-avancar-parte2");
  await g1.waitForSelector('section[data-etapa="5"]:not([hidden])');
  assert.match(await g1.locator("#proposta-alvo").textContent(), /Fora: obra/);
  for (const [c, t] of Object.entries(P2)) await g1.fill(`textarea[data-parte="2"][data-campo="${c}"]`, t);
  await salvo(g1);
  await g1.click("#btn-concluir-2");
  await g1.click("#btn-concluir-sim");
  await g1.waitForSelector("#aviso-parte2:not([hidden])");
  const g1final = await comoAdmin(async (db) => (await getDoc(doc(db, "escopoRodadas", rodada, "grupos", "grupo-acao-1"))).data());
  assert.deepEqual(g1final.parte2, P2);
  assert.equal(g1final.parte2Concluida, true);
  console.log("  ✓ parte 2 gravada e concluída");

  await f.waitForFunction(() => document.querySelectorAll("#facil-grupos .s-concluida").length === 1);
  await f.click("#btn-nova-rodada");
  await f.click("#btn-rodada-sim");
  await f.waitForFunction(() => document.querySelectorAll("#facil-grupos tr").length === 0);
  const nova = await comoAdmin(async (db) => (await getDoc(doc(db, "escopo", "atual"))).data().rodada);
  assert.notEqual(nova, rodada);
  const antigos = await comoAdmin(async (db) => (await getDocs(collection(db, "escopoRodadas", rodada, "grupos"))).size);
  assert.equal(antigos, 2, "nova rodada não apaga nada");
  await g2.waitForSelector('section[data-etapa="1"]:not([hidden])');
  assert.match(await g2.locator("#erro-grupo").textContent(), /nova rodada/);
  await f.waitForTimeout(1500);
  assert.equal(await f.locator("#erro-facil").textContent(), "", "facilitador sem aviso de erro depois da troca");
  console.log("  ✓ nova rodada: lista vazia, rodada antiga guardada e fechada; grupo aberto voltou para a introdução");

  // Outro navegador, mesmo nome, depois da troca de rodada: começa do zero.
  const g3 = await abrir();
  await g3.fill("#nome-grupo", "grupo acao 1");
  await g3.click("#btn-comecar");
  await g3.waitForSelector('section[data-etapa="2"]:not([hidden])');
  assert.equal(await g3.locator('textarea[data-parte="1"][data-campo="escopo"]').inputValue(), "");
  await f.waitForSelector('#facil-grupos tr[data-grupo="grupo-acao-1"]');
  console.log("  ✓ mesmo nome na rodada nova começa do zero e aparece para o facilitador");

  assert.deepEqual(erros, []);
  console.log("\n✓ Firestore pelo navegador sem falhas (escopo-avaliacao)");
} finally {
  await navegador.close(); await amb.cleanup(); servidor.close();
}
