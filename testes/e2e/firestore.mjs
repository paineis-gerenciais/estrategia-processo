// O painel grava e lê do Firestore de verdade (emulador), pelo navegador.
// Inclui a trava de edição (v1.1.0) com tempos curtos (validade 4 s, renovação 1 s) e a tela do facilitador.
// Uso: npm run test:e2e:firestore (precisa de Java e Playwright com Chromium; o SDK vem de vendor/).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc } from "firebase/firestore";

const ok = (texto) => console.log(`  ✓ ${texto}`);
const CAPTURAS = process.env.CAPTURAS; // pasta para salvar imagens das telas de trava (opcional)
const foto = async (pg, nome) => { if (CAPTURAS) await pg.screenshot({ path: `${CAPTURAS}/firestore-${nome}.png`, fullPage: false }); };

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const PROJETO = "demo-estrategia-processo";
const EMULADOR = process.env.FIRESTORE_EMULATOR_HOST || "127.0.0.1:8080";
const CONFIG = `window.EP_CONFIG = { firebase: { apiKey: "demo", projectId: "${PROJETO}", appId: "1:0:web:demo" }, colecao: "grupos", emulador: "${EMULADOR}", travaSegundos: 4, renovarSegundos: 1, pararOcultoSegundos: 2 };`;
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
const url = `http://127.0.0.1:${servidor.address().port}/`;

const amb = await initializeTestEnvironment({ projectId: PROJETO, firestore: { rules: await readFile("firestore.rules", "utf8") } });
const navegador = await chromium.launch();
try {
  await amb.clearFirestore();
  const erros = [];
  const abrir = async (viewport = { width: 1366, height: 800 }) => {
    const pg = await navegador.newPage({ viewport }); // contexto próprio: outra sessão, como outro computador
    pg.on("pageerror", (e) => erros.push(e.message));
    await pg.goto(url);
    return pg;
  };
  const entrar = async (pg, nome) => { await pg.fill("#nome-grupo", nome); await pg.click("#btn-comecar"); await pg.waitForSelector("section.tela:not([hidden]):not([data-etapa=\"1\"])"); };
  const ligar = async (pg, meta, procs) => {
    await pg.click(`#mapa-ligar [data-meta="${meta}"]`);
    for (const pr of procs) await pg.click(`#cadeia-selecionar [data-processo="${pr}"]`);
    await pg.click("#btn-confirmar");
    await pg.waitForFunction(() => document.getElementById("salvamento").textContent === "Salvo", null, { timeout: 20000 });
  };
  const lerBanco = async (colecao, id) => {
    let d;
    await amb.withSecurityRulesDisabled(async (c) => { d = (await getDoc(doc(c.firestore(), colecao, id))).data(); });
    return d;
  };
  const soVer = (pg) => pg.locator("#aviso-leitura").isVisible();

  // 1. Primeiro computador: edita e grava.
  const a = await abrir();
  assert.match(await a.locator("#modo").textContent(), /banco/);
  await entrar(a, "Grupo Ação 7");
  assert.equal(await soVer(a), false);
  await a.click("#btn-avancar"); await a.click("#btn-avancar");
  await ligar(a, "M3", ["P09", "P12"]);
  ok("primeiro computador edita e grava (mensagem: Salvo)");
  const gravado = await lerBanco("grupos", "grupo-acao-7");
  assert.equal(gravado.nome, "Grupo Ação 7");
  assert.deepEqual(gravado.ligacoes, ["M3:P09", "M3:P12"]);
  assert.deepEqual(gravado.confirmadas, ["M3"]);
  assert.equal(gravado.versaoDados, 1);
  assert.ok(gravado.atualizadoEm);
  const trava = await lerBanco("travas", "grupo-acao-7");
  assert.match(trava.sessao, /^[a-z0-9]{20}$/);
  ok("documentos grupos/grupo-acao-7 e travas/grupo-acao-7 no formato esperado");

  // 2. Segundo computador, mesmo grupo: só vê.
  const b = await abrir({ width: 390, height: 844 });
  await entrar(b, "grupo acao 7");
  await b.waitForSelector('section[data-etapa="4"]:not([hidden])');
  assert.ok(await soVer(b));
  assert.match(await b.locator("#grupo-atual").textContent(), /só ver/);
  assert.match(await b.locator("#progresso-texto").textContent(), /^1 de 26/);
  assert.equal(await b.locator('#mapa-ligar [data-meta="M3"]').getAttribute("data-marca"), "✓✓");
  await b.click('#mapa-ligar [data-meta="M3"]');
  assert.equal(await b.locator('#cadeia-selecionar [aria-pressed="true"]').count(), 2);
  assert.equal(await b.locator("#cadeia-selecionar .processo-botao:disabled").count(), 25);
  assert.equal(await b.locator("#btn-confirmar").isVisible(), false);
  await foto(b, "1-celular-so-ver-dialogo");
  await b.click("#btn-cancelar");
  await foto(b, "2-celular-so-ver");
  ok("segundo computador no mesmo grupo: vê as respostas, sem poder alterar");

  // 3. Tempo real: o que o primeiro grava aparece no segundo.
  await ligar(a, "M14", []);
  await b.waitForFunction(() => /^2 de 26/.test(document.getElementById("progresso-texto").textContent), null, { timeout: 10000 });
  assert.equal(await b.locator('#mapa-ligar [data-meta="M14"]').getAttribute("data-marca"), "✓");
  ok("o que o primeiro grava aparece no segundo em tempo real");

  // 4. O primeiro troca de grupo (solta a trava): o segundo assume na hora, com aviso.
  await a.click("#btn-trocar");
  await b.waitForFunction(() => /Agora você pode editar/.test(document.getElementById("salvamento").textContent), null, { timeout: 5000 });
  assert.equal(await soVer(b), false);
  await foto(b, "3-celular-assumiu");
  await ligar(b, "M5", ["P02"]);
  ok("o primeiro saiu do grupo: o segundo assumiu sozinho, com o aviso, e gravou");

  // 5. O primeiro volta: agora quem só vê é ele.
  await entrar(a, "Grupo Ação 7");
  assert.ok(await soVer(a));
  assert.match(await a.locator("#progresso-texto").textContent(), /^3 de 26/);
  await a.waitForTimeout(1500); // a trava antiga desta aba, guardada no cache, não pode dar a edição a ela
  assert.ok(await soVer(a));
  assert.doesNotMatch(await a.locator("#salvamento").textContent(), /assumiu|Agora você pode editar/);
  await foto(a, "4-computador-so-ver");
  ok("o primeiro voltou e ficou só vendo");

  // 6. O segundo fecha a página sem sair: a trava para e o primeiro assume depois da validade.
  const inicio = Date.now();
  await b.close();
  await a.waitForFunction(() => /Agora você pode editar/.test(document.getElementById("salvamento").textContent), null, { timeout: 20000 });
  const espera = (Date.now() - inicio) / 1000;
  assert.ok(espera >= 3, `assumiu cedo demais (${espera} s)`);
  assert.equal(await soVer(a), false);
  ok(`o segundo fechou a página: o primeiro assumiu depois de ${espera.toFixed(1)} s (validade de 4 s)`);

  // 6b. Aba escondida há muito tempo para de renovar; ao voltar, renova e continua editando.
  const esconder = (pg, oculta) => pg.evaluate((o) => {
    Object.defineProperty(document, "hidden", { value: o, configurable: true });
    Object.defineProperty(document, "visibilityState", { value: o ? "hidden" : "visible", configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
  }, oculta);
  const renovadaEm = async () => (await lerBanco("travas", "grupo-acao-7")).renovadaEm.toMillis();
  await esconder(a, true);
  await a.waitForTimeout(3000); // passa dos 2 s de aba escondida
  const parada = await renovadaEm();
  await a.waitForTimeout(2000);
  assert.equal(await renovadaEm(), parada, "a aba escondida continuou renovando");
  await esconder(a, false);
  await a.waitForTimeout(1500);
  assert.ok(await renovadaEm() > parada, "não renovou ao voltar");
  assert.equal(await soVer(a), false);
  ok("aba escondida há mais de 2 s parou de renovar; ao voltar, renovou e seguiu editando");

  // 6c. Escondida, outro computador assume; ao voltar, a aba fica só vendo, com aviso.
  await esconder(a, true);
  const b2 = await abrir();
  await entrar(b2, "Grupo Ação 7");
  assert.ok(await soVer(b2));
  await b2.waitForFunction(() => /Agora você pode editar/.test(document.getElementById("salvamento").textContent), null, { timeout: 20000 });
  await ligar(b2, "M7", ["P06"]);
  await esconder(a, false);
  await a.waitForFunction(() => /assumiu a edição/.test(document.getElementById("salvamento").textContent), null, { timeout: 10000 });
  assert.ok(await soVer(a));
  await a.waitForFunction(() => /^4 de 26/.test(document.getElementById("progresso-texto").textContent), null, { timeout: 10000 });
  ok("escondida, outro computador assumiu e gravou; ao voltar, a aba ficou só vendo, já com a gravação dele");
  await b2.close();
  await a.waitForFunction(() => /Agora você pode editar/.test(document.getElementById("salvamento").textContent), null, { timeout: 20000 });

  // 7. Dois computadores entram ao mesmo tempo num grupo novo: só um edita.
  const c = await abrir(), d = await abrir();
  await c.fill("#nome-grupo", "Grupo Novo"); await d.fill("#nome-grupo", "grupo novo");
  await Promise.all([c.click("#btn-comecar"), d.click("#btn-comecar")]);
  await Promise.all([c, d].map((pg) => pg.waitForSelector('section[data-etapa="2"]:not([hidden])')));
  const leitores = [await soVer(c), await soVer(d)];
  assert.deepEqual(leitores.sort(), [false, true]);
  ok("dois computadores entraram juntos num grupo novo: só um edita");
  await c.close(); await d.close();

  // 8. Facilitador: lista, vê resultados e apaga; quem estava no grupo é avisado.
  const f = await abrir();
  await f.click("#btn-facilitador");
  await f.waitForSelector('.lista-grupos tr[data-grupo="grupo-acao-7"]');
  const linha = f.locator('.lista-grupos tr[data-grupo="grupo-acao-7"]');
  assert.match(await linha.textContent(), /4\/26/);
  assert.match(await linha.textContent(), /em uso agora/);
  await foto(f, "5-facilitador-em-uso");
  ok("facilitador lista o grupo com 4/26 e 'em uso agora'");
  await linha.locator('[data-acao="resultados"]').click();
  await f.waitForSelector('section[data-etapa="5"]:not([hidden])');
  assert.equal(await f.locator("#mapa-destaque .meta.destaque").count(), 23);
  await ligar(a, "M20", ["P04"]);
  await f.waitForFunction(() => document.querySelectorAll("#mapa-destaque .meta.destaque").length === 22, null, { timeout: 10000 });
  ok("facilitador vê os resultados do grupo, atualizados em tempo real");
  await f.click("#btn-voltar-facilitador");
  await f.waitForSelector('.lista-grupos tr[data-grupo="grupo-acao-7"]');
  const [baixado] = await Promise.all([f.waitForEvent("download"), f.click("#btn-exportar")]);
  const copia = await baixado.path();
  const arq = JSON.parse(await readFile(copia, "utf8"));
  assert.deepEqual(arq.grupos.map((g) => g.id), ["grupo-acao-7"]);
  assert.deepEqual(arq.grupos[0].ligacoes, ["M3:P09", "M3:P12", "M5:P02", "M7:P06", "M20:P04"]);
  await f.setInputFiles("#arquivo-importar", copia);
  await f.waitForSelector("#dlg-importar[open]");
  assert.match(await f.locator("#dlg-importar-lista").textContent(), /fica de fora: em uso agora/);
  assert.ok(await f.locator("#btn-importar-confirmar").isDisabled());
  await f.click("#btn-importar-cancelar");
  ok("facilitador exportou a cópia; importar deixa de fora o grupo em uso");
  await f.click('.lista-grupos tr[data-grupo="grupo-acao-7"] [data-acao="apagar"]');
  assert.ok(await f.locator("#dlg-apagar-uso").isVisible());
  await f.fill("#confirmar-nome", "Grupo Ação 7");
  await f.click("#btn-apagar-confirmar");
  await f.waitForFunction(() => /apagado/.test(document.getElementById("facilitador-status").textContent), null, { timeout: 10000 });
  assert.equal(await lerBanco("grupos", "grupo-acao-7"), undefined);
  assert.equal(await lerBanco("travas", "grupo-acao-7"), undefined);
  await a.waitForFunction(() => /apagado pelo facilitador/.test(document.getElementById("salvamento").textContent), null, { timeout: 10000 });
  assert.ok(await a.locator('section[data-etapa="1"]').isVisible());
  await a.waitForTimeout(2500); // nenhuma gravação ou renovação atrasada recria o grupo
  assert.equal(await lerBanco("grupos", "grupo-acao-7"), undefined);
  ok("facilitador apagou de vez (grupo e trava); quem estava no grupo foi avisado");

  await f.setInputFiles("#arquivo-importar", copia);
  await f.waitForSelector("#dlg-importar[open]");
  assert.match(await f.locator("#dlg-importar-texto").textContent(), /1 novo/);
  await f.click("#btn-importar-confirmar");
  await f.waitForFunction(() => /Importados: 1 grupo/.test(document.getElementById("facilitador-status").textContent), null, { timeout: 10000 });
  const volta = await lerBanco("grupos", "grupo-acao-7");
  assert.equal(volta.nome, "Grupo Ação 7");
  assert.deepEqual(volta.ligacoes, arq.grupos[0].ligacoes);
  assert.deepEqual(volta.confirmadas, ["M3", "M5", "M7", "M14", "M20"]);
  ok("importar a cópia devolveu o grupo apagado ao banco, igual");

  // Importar por cima de um grupo existente com o nome digitado diferente: mantém o nome do banco (regras).
  const outra = JSON.parse(JSON.stringify(arq));
  outra.grupos[0].nome = "grupo acao 7";
  outra.grupos[0].ligacoes = ["M1:P01"]; outra.grupos[0].confirmadas = ["M1"];
  await f.setInputFiles("#arquivo-importar", { name: "c.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(outra)) });
  await f.waitForSelector("#dlg-importar[open]");
  assert.match(await f.locator("#dlg-importar-lista").textContent(), /substitui/);
  await f.click("#btn-importar-confirmar");
  await f.waitForFunction(() => /Importados/.test(document.getElementById("facilitador-status").textContent), null, { timeout: 10000 });
  const sub = await lerBanco("grupos", "grupo-acao-7");
  assert.equal(sub.nome, "Grupo Ação 7");
  assert.deepEqual(sub.ligacoes, ["M1:P01"]);
  ok("importar por cima substitui as respostas e mantém o nome gravado");

  assert.deepEqual(erros, []);
  console.log("\n✓ Firestore pelo navegador sem falhas");
} finally {
  await navegador.close(); await amb.cleanup(); servidor.close();
}
