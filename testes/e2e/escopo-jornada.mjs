// Jornada completa de "Do escopo à avaliação" no navegador, em modo demonstração (config.js de demonstração servido
// pelo teste): vários grupos e o facilitador em abas do mesmo navegador, no computador (1366 px) e no celular (390 px).
// Uso: npm run test:e2e   (Playwright com Chromium; não roda na CI). Capturas: CAPTURAS=<pasta>.
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const RAIZ = process.cwd();
const TIPOS = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml" };
const servidor = createServer(async (req, res) => {
  const caminho = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^(\.\.[/\\])+/, "");
  // Nunca o banco de produção: a jornada roda sempre em modo demonstração.
  if (caminho === "/config.js") { res.writeHead(200, { "content-type": TIPOS[".js"] }); return res.end('window.EP_CONFIG = { firebase: null, colecao: "grupos" };'); }
  try {
    const arquivo = join(RAIZ, caminho.endsWith("/") ? caminho + "index.html" : caminho);
    const corpo = await readFile(arquivo);
    res.writeHead(200, { "content-type": TIPOS[extname(arquivo)] || "application/octet-stream" });
    res.end(corpo);
  } catch { res.writeHead(404); res.end("404"); }
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const URL_PAINEL = `http://127.0.0.1:${servidor.address().port}/escopo-avaliacao/`;
const CAPTURAS = process.env.CAPTURAS;
if (CAPTURAS) await mkdir(CAPTURAS, { recursive: true });

const navegador = await chromium.launch();
let falhas = 0;

const P1 = { escopo: "Dentro: base temporária com 2 viaturas.\nFora: obra definitiva.", cronograma: "Mês 1: requisitos. Mês 3: contratação. Mês 6: base pronta.", riscos: "1) atraso na licitação\n2) falta de efetivo\n3) acesso por estrada de terra" };
const P2 = { ambiguo: "Qual região exatamente? Quantas pessoas por turno?", cronograma: "Ignorou o prazo legal da licitação.", risco: "Rotatividade do efetivo na temporada." };

async function jornada(nome, contexto) {
  const ctx = await navegador.newContext(contexto);
  ctx.setDefaultTimeout(8000);
  const erros = [];
  const abrir = async () => {
    const p = await ctx.newPage();
    p.on("pageerror", (e) => erros.push(e.message));
    p.on("console", (m) => { if (m.type() === "error") erros.push(m.text()); });
    // Com várias abas no celular emulado, a aba em segundo plano não desenha e o Playwright espera para sempre:
    // cada ação traz a aba para a frente, como uma pessoa faria.
    for (const metodo of ["click", "fill", "reload"]) {
      const original = p[metodo].bind(p);
      p[metodo] = async (...args) => { await p.bringToFront(); return original(...args); };
    }
    await p.goto(URL_PAINEL);
    return p;
  };
  const foto = async (p, arquivo) => { if (CAPTURAS) await p.screenshot({ path: join(CAPTURAS, `escopo-${nome}-${arquivo}.png`), fullPage: true }); };
  const passo = async (descricao, fn) => {
    try { await fn(); console.log(`  ✓ ${descricao}`); }
    catch (e) { falhas++; console.error(`  ✗ ${descricao}\n    ${e.message.split("\n")[0]}`); }
  };
  const visivel = (p, etapa) => p.waitForSelector(`section[data-etapa="${etapa}"]:not([hidden])`, { timeout: 5000 });
  const salvo = (p) => p.waitForFunction(() => /Salvo/.test(document.getElementById("salvamento").textContent), null, { timeout: 10000 });
  async function entrar(p, nomeGrupo) {
    await p.fill("#nome-grupo", nomeGrupo);
    await p.click("#btn-comecar");
    await visivel(p, 2);
  }
  async function preencher(p, parte, dados) {
    for (const [campo, texto] of Object.entries(dados)) await p.fill(`textarea[data-parte="${parte}"][data-campo="${campo}"]`, texto);
    await salvo(p);
  }
  async function concluir(p, parte) {
    await p.click(`#btn-concluir-${parte}`);
    await p.waitForSelector("#dlg-concluir[open]");
    await p.click("#btn-concluir-sim");
  }
  console.log(`\n${nome}`);

  const f = await abrir();
  const g1 = await abrir();
  const g2 = await abrir();
  const g3 = await abrir();

  await passo("introdução: texto do slide, logos, modo demonstração e só a etapa 1 liberada", async () => {
    assert.match(await g1.locator("h2#t1").textContent(), /Atividade/);
    assert.match(await g1.locator(".caixa-projeto").textContent(), /base de resposta temporária.*10 meses/s);
    assert.match(await g1.locator(".faixa-parte").first().textContent(), /Parte 1 · Papel: gerente do projeto/);
    assert.match(await g1.locator("#modo").textContent(), /demonstração/);
    assert.equal(await g1.locator(".etapa:disabled").count(), 4);
    assert.ok(await g1.locator("img.logo-esquerda").evaluate((i) => i.complete && i.naturalWidth > 0));
    assert.ok(await g1.locator("img.logo-direita").evaluate((i) => i.complete && i.naturalWidth > 0));
    assert.ok(await g1.locator("#btn-facilitador").isVisible());
  });
  await foto(g1, "1-introducao");

  await passo("facilitador: entra pelo link discreto; sem grupos, sorteio desligado", async () => {
    await f.click("#btn-facilitador");
    await f.waitForSelector('section[data-vista="facilitador"]:not([hidden])');
    assert.ok(await f.locator("#facil-vazio").isVisible());
    assert.ok(await f.locator("#btn-sortear").isDisabled());
    assert.ok(await f.locator("#nav-etapas").isHidden());
    assert.match(f.url(), /#facilitador$/);
  });

  await passo("nome vazio mostra erro; nome com HTML aparece como texto", async () => {
    await g1.click("#btn-comecar");
    assert.match(await g1.locator("#erro-grupo").textContent(), /Digite/);
    await entrar(g1, "Grupo <b>1</b>");
    assert.equal(await g1.locator("#grupo-atual").textContent(), "Grupo: Grupo <b>1</b>");
    assert.equal(await g1.locator("#grupo-atual b").count(), 0);
  });

  await passo("parte 1: Concluído com campos vazios lista o que falta", async () => {
    await g1.fill('textarea[data-campo="escopo"][data-parte="1"]', P1.escopo);
    await g1.click("#btn-concluir-1");
    assert.match(await g1.locator("#erro-parte1").textContent(), /Cronograma resumido; Principais riscos/);
    assert.ok(!(await g1.locator("#dlg-concluir").evaluate((d) => d.open)));
  });

  await passo("parte 1: salva sozinho e volta igual ao recarregar", async () => {
    await preencher(g1, 1, P1);
    await g1.reload();
    await visivel(g1, 2);
    assert.equal(await g1.locator('textarea[data-campo="riscos"][data-parte="1"]').inputValue(), P1.riscos);
  });
  await foto(g1, "2-parte1");

  await passo("facilitador vê o grupo novo na hora, preenchendo a parte 1", async () => {
    await f.waitForSelector('#facil-grupos tr[data-grupo="grupo-b-1-b"]', { timeout: 5000 });
    assert.match(await f.locator('#facil-grupos tr[data-grupo="grupo-b-1-b"]').textContent(), /Preenchendo a parte 1/);
    assert.equal(await f.locator('#facil-grupos tr[data-grupo="grupo-b-1-b"] th b').count(), 0);
  });

  await passo("parte 1: concluir pede confirmação, trava e leva à espera", async () => {
    await concluir(g1, 1);
    await visivel(g1, 3);
    await g1.locator(".etapa", { hasText: "Parte 1" }).click();
    await visivel(g1, 2);
    assert.ok(await g1.locator('textarea[data-parte="1"][data-campo="escopo"]').evaluate((t) => t.readOnly));
    assert.ok(await g1.locator("#aviso-parte1").isVisible());
    assert.ok(await g1.locator("#btn-concluir-1").isHidden());
    await g1.locator(".etapa", { hasText: "Aguardando" }).click();
    await visivel(g1, 3);
  });
  await foto(g1, "3-espera");

  await passo("com 1 grupo pronto, o sorteio continua desligado", async () => {
    await f.waitForFunction(() => /agora: 1/.test(document.getElementById("sorteio-texto").textContent), null, { timeout: 5000 });
    assert.ok(await f.locator("#btn-sortear").isDisabled());
  });

  await passo("grupos 2 e 3 entram; o 2 conclui, o 3 fica na parte 1", async () => {
    await entrar(g2, "Grupo 2");
    await preencher(g2, 1, { ...P1, escopo: "Proposta do grupo 2" });
    await concluir(g2, 1);
    await visivel(g2, 3);
    await entrar(g3, "Grupo 3");
    await preencher(g3, 1, { escopo: "rascunho do 3" });
  });

  await passo("facilitador: andamento e resumo; sorteio liga com 2 prontos", async () => {
    await f.waitForFunction(() => !document.getElementById("btn-sortear").disabled, null, { timeout: 5000 });
    assert.match(await f.locator("#sorteio-texto").textContent(), /^2 grupos com a parte 1 concluída/);
    assert.deepEqual(await f.locator("#facil-resumo strong").allTextContents(), ["3", "2", "0", "0"]);
    assert.match(await f.locator('#facil-grupos tr[data-grupo="grupo-3"]').textContent(), /Preenchendo a parte 1/);
    assert.ok(await f.locator('#facil-grupos tr[data-grupo="grupo-3"] button').isDisabled());
  });
  await foto(f, "4-facilitador-antes");

  await passo("sortear: confirmação, pares trocados e grupos vão sozinhos para a instrução da parte 2", async () => {
    await f.click("#btn-sortear");
    await f.waitForSelector("#dlg-sortear[open]");
    assert.match(await f.locator("#dlg-sortear-texto").textContent(), /Entram 2 grupos: Grupo <b>1<\/b>, Grupo 2/);
    await f.click("#btn-sortear-sim");
    await visivel(g1, 4);
    await visivel(g2, 4);
    assert.equal(await g1.locator("#nome-alvo-instrucao").textContent(), "Grupo 2");
    assert.equal(await g2.locator("#nome-alvo-instrucao").textContent(), "Grupo <b>1</b>");
    await f.waitForFunction(() => document.querySelectorAll("#facil-grupos .s-parte2").length === 2, null, { timeout: 5000 });
    assert.equal(await f.locator("#btn-sortear").textContent(), "Sortear atrasados");
    assert.ok(await f.locator("#btn-sortear").isDisabled());
  });
  await foto(g1, "5-instrucao-parte2");

  await passo("parte 2: proposta do outro grupo ao lado, só leitura", async () => {
    await g1.click("#btn-avancar-parte2");
    await visivel(g1, 5);
    assert.equal(await g1.locator("#nome-alvo").textContent(), "Grupo 2");
    assert.match(await g1.locator("#proposta-alvo").textContent(), /Proposta do grupo 2/);
    assert.equal(await g1.locator("#proposta-alvo textarea").count(), 0);
  });

  await passo("parte 2: preencher, concluir e continuar na mesma tela, travada", async () => {
    await preencher(g1, 2, P2);
    await concluir(g1, 2);
    await g1.waitForSelector("#aviso-parte2:not([hidden])");
    assert.ok(await g1.locator('section[data-etapa="5"]').isVisible());
    assert.ok(await g1.locator('textarea[data-parte="2"][data-campo="risco"]').evaluate((t) => t.readOnly));
    assert.ok(await g1.locator("#btn-concluir-2").isHidden());
    assert.match(await g1.locator("#proposta-alvo").textContent(), /Proposta do grupo 2/);
  });
  await foto(g1, "6-parte2-concluida");

  await passo("recarregar depois da parte 2 volta à mesma tela", async () => {
    await g1.reload();
    await visivel(g1, 5);
    assert.ok(await g1.locator("#aviso-parte2").isVisible());
    assert.equal(await g1.locator('textarea[data-parte="2"][data-campo="ambiguo"]').inputValue(), P2.ambiguo);
  });

  await passo("atrasados: com 1, espera; com 2, sorteia só entre eles", async () => {
    await preencher(g3, 1, P1);
    await concluir(g3, 1);
    await visivel(g3, 3);
    await f.waitForFunction(() => /É preciso esperar outro atrasado/.test(document.getElementById("sorteio-texto").textContent), null, { timeout: 5000 });
    assert.ok(await f.locator("#btn-sortear").isDisabled());
    const g4 = await abrir();
    await entrar(g4, "Grupo 4");
    await preencher(g4, 1, P1);
    await concluir(g4, 1);
    await f.waitForFunction(() => !document.getElementById("btn-sortear").disabled, null, { timeout: 5000 });
    await f.click("#btn-sortear");
    await f.waitForSelector("#dlg-sortear[open]");
    assert.match(await f.locator("#dlg-sortear-texto").textContent(), /Entram 2 grupos: Grupo 3, Grupo 4/);
    await f.click("#btn-sortear-sim");
    await visivel(g3, 4);
    await visivel(g4, 4);
    assert.equal(await g3.locator("#nome-alvo-instrucao").textContent(), "Grupo 4");
    await g4.close();
  });

  await passo("facilitador: ver a dupla mostra a proposta e a avaliação lado a lado", async () => {
    await f.waitForFunction(() => document.querySelectorAll("#facil-grupos .s-concluida").length === 1, null, { timeout: 5000 });
    await f.click('#facil-grupos tr[data-grupo="grupo-2"] button');
    await f.waitForSelector("#dlg-dupla[open]");
    assert.equal(await f.locator("#dlg-dupla-titulo").textContent(), "Proposta de: Grupo 2");
    assert.match(await f.locator("#dlg-dupla-sub").textContent(), /Avaliada por: Grupo <b>1<\/b>\. Avaliação concluída/);
    const corpo = await f.locator("#dlg-dupla-corpo").textContent();
    assert.match(corpo, /Proposta do grupo 2/);
    assert.match(corpo, /Rotatividade do efetivo/);
  });
  await foto(f, "7-facilitador-dupla");

  await passo("exportar PDF: uma página por proposta concluída", async () => {
    await f.click("#btn-dupla-fechar");
    await f.evaluate(() => { window.__impressoes = 0; window.print = () => { window.__impressoes++; }; });
    await f.click("#btn-exportar");
    assert.equal(await f.evaluate(() => window.__impressoes), 1);
    assert.equal(await f.locator("#impressao .pagina").count(), 4);
    assert.match(await f.locator("#impressao").textContent(), /Rotatividade do efetivo/);
    await f.emulateMedia({ media: "print" });
    await foto(f, "8-pdf");
    assert.ok(await f.locator("#impressao").isVisible());
    assert.ok(await f.locator("main").isHidden());
    await f.emulateMedia({ media: "screen" });
  });
  await foto(f, "8-facilitador-depois");

  await passo("nova rodada: lista vazia, grupos abertos voltam para a introdução, nomes livres de novo", async () => {
    await f.click("#btn-nova-rodada");
    await f.waitForSelector("#dlg-nova-rodada[open]");
    await f.click("#btn-rodada-sim");
    await f.waitForFunction(() => document.querySelectorAll("#facil-grupos tr").length === 0, null, { timeout: 5000 });
    assert.ok(await f.locator("#facil-vazio").isVisible());
    await visivel(g3, 1);
    assert.match(await g3.locator("#erro-grupo").textContent(), /nova rodada/);
    assert.ok(await g3.locator("#grupo-atual").isHidden());
    const g5 = await abrir();
    await entrar(g5, "Grupo 2");
    assert.equal(await g5.locator('textarea[data-parte="1"][data-campo="escopo"]').inputValue(), "");
    await f.waitForSelector('#facil-grupos tr[data-grupo="grupo-2"]', { timeout: 5000 });
    assert.match(await f.locator('#facil-grupos tr[data-grupo="grupo-2"]').textContent(), /Preenchendo a parte 1/);
    await g5.close();
  });

  await passo("grupo da rodada antiga que recarrega volta para a introdução", async () => {
    await g2.reload();
    await visivel(g2, 1);
    assert.equal(await g2.locator("#nome-grupo").inputValue(), "");
  });

  await passo("voltar para a tela dos grupos", async () => {
    await f.click("#btn-voltar-grupos");
    await visivel(f, 1);
    assert.doesNotMatch(f.url(), /#facilitador/);
  });

  await passo("sem erros no console", async () => { assert.deepEqual(erros, []); });
  await ctx.close();
}

try {
  await jornada("computador", { viewport: { width: 1366, height: 800 } });
  await jornada("celular", { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
} finally {
  await navegador.close();
  servidor.close();
}
console.log(falhas ? `\n${falhas} falha(s)` : "\n✓ jornada completa sem falhas");
process.exit(falhas ? 1 : 0);
