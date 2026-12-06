// O painel grava e lê do Firestore de verdade (emulador), pelo navegador.
// Uso: npm run test:e2e:firestore (precisa de Java, Playwright com Chromium e acesso a www.gstatic.com para o SDK).
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc } from "firebase/firestore";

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
const url = `http://127.0.0.1:${servidor.address().port}/`;

const amb = await initializeTestEnvironment({ projectId: PROJETO, firestore: { rules: await readFile("firestore.rules", "utf8") } });
const navegador = await chromium.launch();
try {
  await amb.clearFirestore();
  const p = await navegador.newPage({ viewport: { width: 1366, height: 800 } });
  const erros = [];
  p.on("pageerror", (e) => erros.push(e.message));
  await p.goto(url);
  assert.match(await p.locator("#modo").textContent(), /banco/);
  await p.fill("#nome-grupo", "Grupo Ação 7");
  await p.click("#btn-comecar");
  await p.waitForSelector('section[data-etapa="2"]:not([hidden])');
  await p.click("#btn-avancar"); await p.click("#btn-avancar");
  await p.click('#mapa-ligar [data-meta="M3"]');
  await p.click('#cadeia-selecionar [data-processo="P09"]');
  await p.click('#cadeia-selecionar [data-processo="P12"]');
  await p.click("#btn-confirmar");
  await p.waitForFunction(() => document.getElementById("salvamento").textContent === "Salvo", null, { timeout: 20000 });
  console.log("  ✓ gravou pelo navegador (mensagem: Salvo)");

  let gravado;
  await amb.withSecurityRulesDisabled(async (c) => { gravado = (await getDoc(doc(c.firestore(), "grupos", "grupo-acao-7"))).data(); });
  assert.equal(gravado.nome, "Grupo Ação 7");
  assert.deepEqual(gravado.ligacoes, ["M3:P09", "M3:P12"]);
  assert.deepEqual(gravado.confirmadas, ["M3"]);
  assert.equal(gravado.versaoDados, 1);
  assert.ok(gravado.atualizadoEm);
  console.log("  ✓ documento grupos/grupo-acao-7 no formato esperado");

  const p2 = await navegador.newPage({ viewport: { width: 390, height: 844 } });
  await p2.goto(url);
  await p2.fill("#nome-grupo", "grupo acao 7");
  await p2.click("#btn-comecar");
  await p2.waitForSelector('section[data-etapa="4"]:not([hidden])');
  assert.match(await p2.locator("#progresso-texto").textContent(), /^1 de 26/);
  assert.match(await p2.locator('#mapa-ligar [data-meta="M3"]').textContent(), /2 processos/);
  console.log("  ✓ outro navegador, mesmo nome: retomou do banco");
  assert.deepEqual(erros, []);
  console.log("\n✓ Firestore pelo navegador sem falhas");
} finally {
  await navegador.close(); await amb.cleanup(); servidor.close();
}
