// Jornada completa no navegador (modo demonstração, com config.js de demonstração servido pelo teste), no computador (1366 px) e no celular (390 px).
// Uso: npm run test:e2e   (precisa do Playwright com Chromium instalado na máquina; não roda na CI).
// Capturas: defina CAPTURAS=<pasta> para salvar uma imagem de cada etapa.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const RAIZ = process.cwd();
let mostrarLigacoes = false; // como no config.js do site: tela 7 oculta; a última rodada liga a chave
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const servidor = createServer(async (req, res) => {
  const caminho = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  // Nunca o banco de produção: a jornada roda sempre em modo demonstração.
  if (caminho === "/config.js") { res.writeHead(200, { "content-type": TIPOS[".js"] }); return res.end(`window.EP_CONFIG = { firebase: null, colecao: "grupos", mostrarLigacoes: ${mostrarLigacoes} };`); }
  try {
    const arquivo = join(RAIZ, caminho.endsWith("/") ? caminho + "index.html" : caminho);
    const corpo = await readFile(arquivo);
    res.writeHead(200, { "content-type": TIPOS[extname(arquivo)] || "application/octet-stream" });
    res.end(corpo);
  } catch { res.writeHead(404); res.end("404"); }
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const URL_BASE = `http://127.0.0.1:${servidor.address().port}/`;
const CAPTURAS = process.env.CAPTURAS;
if (CAPTURAS) await mkdir(CAPTURAS, { recursive: true });

const navegador = await chromium.launch();
let falhas = 0;

async function jornada(nome, contexto, matriz = false) {
  mostrarLigacoes = matriz;
  const pagina = await navegador.newPage(contexto);
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
  const foto = async (arquivo) => { if (CAPTURAS) await pagina.screenshot({ path: join(CAPTURAS, `${nome}-${arquivo}.png`), fullPage: true }); };
  const passo = async (descricao, fn) => {
    try { await fn(); console.log(`  ✓ ${descricao}`); }
    catch (e) { falhas++; console.error(`  ✗ ${descricao}\n    ${e.message.split("\n")[0]}`); }
  };
  console.log(`\n${nome}`);
  await pagina.goto(URL_BASE);

  await passo("etapa 1: instrução, modo demonstração e etapas travadas", async () => {
    assert.match(await pagina.locator("h2#t1").textContent(), /Atividade/);
    assert.match(await pagina.locator("#modo").textContent(), /demonstração/);
    assert.equal(await pagina.locator(".etapa").count(), matriz ? 7 : 6);
    assert.equal(await pagina.locator(".etapa:disabled").count(), matriz ? 6 : 5);
    assert.ok(await pagina.locator("img.logo-esquerda").evaluate((i) => i.complete && i.naturalWidth > 0));
    assert.ok(await pagina.locator("img.logo-direita").evaluate((i) => i.complete && i.naturalWidth > 0));
  });
  await foto("1-instrucao");

  await passo("nome vazio mostra erro", async () => {
    await pagina.click("#btn-comecar");
    assert.match(await pagina.locator("#erro-grupo").textContent(), /Digite/);
  });

  await passo("etapa 2: cadeia com 8 macroprocessos e 25 processos", async () => {
    await pagina.fill("#nome-grupo", "Grupo <b>Teste</b>");
    await pagina.click("#btn-comecar");
    await pagina.waitForSelector('section[data-etapa="2"]:not([hidden])');
    assert.equal(await pagina.locator("#cadeia-ver .macro").count(), 8);
    assert.equal(await pagina.locator("#cadeia-ver .processo").count(), 25);
    assert.equal(await pagina.locator("#grupo-atual").textContent(), "Grupo: Grupo <b>Teste</b>");
    assert.equal(await pagina.locator("#grupo-atual b").count(), 0);
  });
  await foto("2-cadeia");

  await passo("etapa 3: mapa com 4 perspectivas e 26 metas", async () => {
    await pagina.click("#btn-avancar");
    assert.equal(await pagina.locator("#mapa-ver .perspectiva").count(), 4);
    assert.equal(await pagina.locator("#mapa-ver .meta").count(), 26);
  });
  await foto("3-mapa");

  await passo("etapa 4: abrir M1, marcar 2 processos e confirmar", async () => {
    await pagina.click("#btn-avancar");
    assert.match(await pagina.locator("#progresso-texto").textContent(), /^0 de 26/);
    await pagina.click('#mapa-ligar [data-meta="M1"]');
    await pagina.waitForSelector("#dlg-ligar[open]");
    assert.match(await pagina.locator("#dlg-ligar-titulo").textContent(), /M1 · Ocorrências de APH/);
    assert.equal(await pagina.locator("#cadeia-selecionar .processo-botao").count(), 25);
    await pagina.click('#cadeia-selecionar [data-processo="P08"]');
    await pagina.click('#cadeia-selecionar [data-processo="P14"]');
    assert.equal(await pagina.locator('#cadeia-selecionar [aria-pressed="true"]').count(), 2);
    assert.match(await pagina.locator("#dlg-contagem").textContent(), /2 processos/);
  });
  await foto("4b-ligar-dialogo");

  await passo("confirmar fecha o diálogo, conta a meta e salva", async () => {
    await pagina.click("#btn-confirmar");
    await pagina.waitForFunction(() => !document.getElementById("dlg-ligar").open);
    assert.match(await pagina.locator("#progresso-texto").textContent(), /^1 de 26/);
    const m1 = pagina.locator('#mapa-ligar [data-meta="M1"]');
    assert.equal(await m1.getAttribute("data-marca"), "✓✓");
    assert.match(await m1.textContent(), /✓✓$/);
    assert.doesNotMatch(await m1.textContent(), /processo|a fazer/);
    await pagina.waitForFunction(() => /Salvo/.test(document.getElementById("salvamento").textContent));
  });

  await passo("reabrir M1 mostra as marcas; cancelar não altera", async () => {
    await pagina.click('#mapa-ligar [data-meta="M1"]');
    assert.equal(await pagina.locator('#cadeia-selecionar [aria-pressed="true"]').count(), 2);
    await pagina.click('#cadeia-selecionar [data-processo="P08"]');
    await pagina.click("#btn-cancelar");
    assert.equal(await pagina.locator('#mapa-ligar [data-meta="M1"]').getAttribute("data-marca"), "✓✓");
  });

  await passo("mais metas: M2 (P01, P02), M5 (P02), M14 sem processo", async () => {
    for (const [meta, procs] of [["M2", ["P01", "P02"]], ["M5", ["P02"]], ["M14", []]]) {
      await pagina.click(`#mapa-ligar [data-meta="${meta}"]`);
      for (const p of procs) await pagina.click(`#cadeia-selecionar [data-processo="${p}"]`);
      await pagina.click("#btn-confirmar");
    }
    assert.match(await pagina.locator("#progresso-texto").textContent(), /^4 de 26/);
    assert.equal(await pagina.locator('#mapa-ligar [data-meta="M14"]').getAttribute("data-marca"), "✓");
    assert.match(await pagina.locator('#mapa-ligar [data-meta="M14"]').textContent(), /✓$/);
    assert.equal(await pagina.locator('#mapa-ligar [data-meta="M2"]').getAttribute("data-marca"), "✓✓");
    assert.equal(await pagina.locator('#mapa-ligar [data-meta="M3"]').getAttribute("data-marca"), "");
    assert.equal(await pagina.locator('#mapa-ligar [data-meta="M3"] .meta-marca').count(), 0);
    assert.equal(await pagina.locator("#mapa-ligar").getByText("a fazer").count(), 0);
  });
  await foto("4-ligar-mapa");

  await passo("ver resultados vai direto à etapa 5, sem tela de confirmação", async () => {
    await pagina.click("#btn-avancar");
    assert.equal(await pagina.locator("dialog[open]").count(), 0);
  });

  await passo("etapa 5: 23 metas sem processo em destaque", async () => {
    await pagina.waitForSelector('section[data-etapa="5"]:not([hidden])');
    assert.equal(await pagina.locator("#mapa-destaque .meta.destaque").count(), 23);
    assert.equal(await pagina.locator('#mapa-destaque .meta.apagado').count(), 3);
    assert.equal(await pagina.locator('#mapa-destaque [data-meta="M14"].destaque').count(), 1);
  });
  await foto("5-metas-sem-processo");

  await passo("etapa 6: 21 processos sem meta e 5 macroprocessos sem processo ligado", async () => {
    await pagina.click("#btn-avancar");
    assert.equal(await pagina.locator("#cadeia-destaque .processo.destaque").count(), 21);
    assert.equal(await pagina.locator("#cadeia-destaque .processo.apagado").count(), 4);
    assert.equal(await pagina.locator("#cadeia-destaque .macro-sem").count(), 5);
  });
  await foto("6-processos-sem-meta");

  if (!matriz) await passo("tela 7 oculta: a tela 6 é a última, sem botão de avançar", async () => {
    assert.ok(await pagina.locator('section[data-etapa="6"]').isVisible());
    assert.equal(await pagina.locator("#btn-avancar").isVisible(), false);
    assert.equal(await pagina.locator(".etapa", { hasText: "Ligações" }).count(), 0);
    assert.equal(await pagina.locator('section[data-etapa="7"]').isVisible(), false);
  });
  if (matriz) await passo("etapa 7: matriz com 5 ligações nos lugares certos", async () => {
    await pagina.click("#btn-avancar");
    assert.equal(await pagina.locator("#matriz td.ligado").count(), 5);
    for (const [m, p] of [["M1", "P08"], ["M1", "P14"], ["M2", "P01"], ["M2", "P02"], ["M5", "P02"]]) {
      assert.equal(await pagina.locator(`#matriz tr[data-meta="${m}"] td[data-processo="${p}"].ligado`).count(), 1, `${m}×${p}`);
    }
    assert.equal(await pagina.locator("#matriz td.geral").textContent(), "5");
  });
  if (matriz) await foto("7-matriz");

  await passo("recarregar retoma o grupo e as respostas", async () => {
    await pagina.reload();
    await pagina.waitForSelector('section[data-etapa="4"]:not([hidden])');
    assert.match(await pagina.locator("#progresso-texto").textContent(), /^4 de 26/);
  });

  await passo("trocar de grupo e entrar de novo com o nome em outra caixa retoma as respostas", async () => {
    await pagina.click("#btn-trocar");
    assert.ok(await pagina.locator('section[data-etapa="1"]').isVisible());
    await pagina.fill("#nome-grupo", "GRUPO b  teste b");
    await pagina.click("#btn-comecar");
    await pagina.waitForSelector('section[data-etapa="4"]:not([hidden])');
    assert.match(await pagina.locator("#progresso-texto").textContent(), /^4 de 26/);
  });

  await passo("facilitador: lista o grupo com progresso, ligações e situação", async () => {
    await pagina.click("#btn-facilitador");
    await pagina.waitForSelector("#tela-facilitador:not([hidden]) .lista-grupos");
    assert.equal(await pagina.locator("#btn-trocar").isVisible(), false);
    const linha = pagina.locator('.lista-grupos tr[data-grupo="grupo-b-teste-b"]');
    assert.equal(await linha.locator(".grupo-nome").textContent(), "Grupo <b>Teste</b>");
    assert.match(await linha.textContent(), /4\/26/);
    assert.match(await linha.locator('[data-rotulo="Ligações"]').textContent(), /^5$/);
    assert.match(await linha.textContent(), /livre/);
    assert.match(await pagina.locator("#facilitador-status").textContent(), /1 grupo/);
  });
  await foto("8-facilitador");

  await passo("facilitador: resultados do grupo só para ver", async () => {
    await pagina.click('.lista-grupos [data-acao="resultados"]');
    await pagina.waitForSelector('section[data-etapa="5"]:not([hidden])');
    assert.equal(await pagina.locator("#mapa-destaque .meta.destaque").count(), 23);
    assert.ok(await pagina.locator("#aviso-leitura.facilitador").isVisible());
    assert.match(await pagina.locator("#grupo-atual").textContent(), /só ver/);
    if (matriz) {
      await pagina.click('.etapa >> text="Ligações"');
      assert.equal(await pagina.locator("#matriz td.ligado").count(), 5);
    } else {
      assert.equal(await pagina.locator(".etapa", { hasText: "Ligações" }).count(), 0);
      await pagina.click('.etapa >> text="Processos sem meta"');
      assert.equal(await pagina.locator("#cadeia-destaque .processo.destaque").count(), 21);
    }
  });

  await passo("facilitador: telas do grupo sem poder alterar", async () => {
    await pagina.click("#btn-voltar-facilitador");
    await pagina.click('.lista-grupos [data-acao="abrir"]');
    await pagina.waitForSelector('section[data-etapa="4"]:not([hidden])');
    await pagina.click('#mapa-ligar [data-meta="M1"]');
    await pagina.waitForSelector("#dlg-ligar[open]");
    assert.equal(await pagina.locator('#cadeia-selecionar [aria-pressed="true"]').count(), 2);
    assert.equal(await pagina.locator("#cadeia-selecionar .processo-botao:disabled").count(), 25);
    assert.equal(await pagina.locator("#btn-confirmar").isVisible(), false);
    assert.equal(await pagina.locator("#btn-cancelar").textContent(), "Fechar");
  });
  await foto("9-facilitador-so-ver");

  let copia;
  await passo("facilitador: exportar baixa a cópia em JSON com o grupo", async () => {
    await pagina.click("#btn-cancelar");
    await pagina.click("#btn-voltar-facilitador");
    await pagina.waitForSelector(".lista-grupos");
    const [baixado] = await Promise.all([pagina.waitForEvent("download"), pagina.click("#btn-exportar")]);
    assert.match(baixado.suggestedFilename(), /^estrategia-processo-grupos-\d{4}-\d{2}-\d{2}-\d{4}\.json$/);
    copia = await baixado.path();
    const arq = JSON.parse(await readFile(copia, "utf8"));
    assert.equal(arq.app, "estrategia-processo");
    assert.equal(arq.grupos.length, 1);
    assert.equal(arq.grupos[0].nome, "Grupo <b>Teste</b>");
    assert.equal(arq.grupos[0].ligacoes.length, 5);
    assert.match(await pagina.locator("#facilitador-status").textContent(), /Cópia baixada/);
  });

  await passo("facilitador: apagar exige digitar o nome e apaga de vez", async () => {
    await pagina.click('.lista-grupos [data-acao="apagar"]');
    await pagina.waitForSelector("#dlg-apagar[open]");
    assert.ok(await pagina.locator("#btn-apagar-confirmar").isDisabled());
    await pagina.fill("#confirmar-nome", "outro grupo");
    assert.ok(await pagina.locator("#btn-apagar-confirmar").isDisabled());
    await pagina.fill("#confirmar-nome", "grupo b teste b");
    assert.ok(await pagina.locator("#btn-apagar-confirmar").isEnabled());
    await foto("10-apagar");
    await pagina.click("#btn-apagar-confirmar");
    await pagina.waitForFunction(() => !document.getElementById("dlg-apagar").open);
    await pagina.waitForSelector(".lista-vazia");
    assert.match(await pagina.locator("#facilitador-status").textContent(), /apagado/);
  });

  await passo("facilitador: importar arquivo errado avisa e não grava", async () => {
    await pagina.setInputFiles("#arquivo-importar", { name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"app":"outro"}') });
    await pagina.waitForFunction(() => /não é uma cópia/.test(document.getElementById("facilitador-status").textContent));
    assert.equal(await pagina.locator("#dlg-importar[open]").count(), 0);
  });

  await passo("facilitador: importar a cópia devolve o grupo apagado", async () => {
    await pagina.setInputFiles("#arquivo-importar", copia);
    await pagina.waitForSelector("#dlg-importar[open]");
    assert.match(await pagina.locator("#dlg-importar-texto").textContent(), /Será gravado 1 grupo: 1 novo\./);
    await foto("11-importar");
    await pagina.click("#btn-importar-confirmar");
    await pagina.waitForFunction(() => /Importados: 1 grupo/.test(document.getElementById("facilitador-status").textContent));
    assert.match(await pagina.locator('.lista-grupos tr[data-grupo="grupo-b-teste-b"]').textContent(), /4\/26/);
    await pagina.click('.lista-grupos [data-acao="resultados"]');
    assert.equal(await pagina.locator("#mapa-destaque .meta.destaque").count(), 23);
    await pagina.click("#btn-voltar-facilitador");
    await pagina.click('.lista-grupos [data-acao="apagar"]');
    await pagina.fill("#confirmar-nome", "grupo b teste b");
    await pagina.click("#btn-apagar-confirmar");
    await pagina.waitForSelector(".lista-vazia");
  });

  await passo("depois de apagado, o mesmo nome começa do zero", async () => {
    await pagina.click("#btn-sair-facilitador");
    await pagina.fill("#nome-grupo", "Grupo <b>Teste</b>");
    await pagina.click("#btn-comecar");
    await pagina.waitForSelector('section[data-etapa="2"]:not([hidden])');
    assert.equal(await pagina.locator("#aviso-leitura").isVisible(), false);
  });

  await passo("sem erros no console", async () => { assert.deepEqual(erros, []); });
  await pagina.close();
}

try {
  await jornada("computador", { viewport: { width: 1366, height: 800 } });
  await jornada("celular", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await jornada("computador-tela7", { viewport: { width: 1366, height: 800 } }, true);
} finally {
  await navegador.close();
  servidor.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : "\n✓ jornada completa sem falhas");
process.exit(falhas ? 1 : 0);
