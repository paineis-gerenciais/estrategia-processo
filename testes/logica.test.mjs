// Testes das regras da atividade (js/logica.js) sobre os dados reais (js/dados.js). Sem dependências: node --test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";

// Os scripts são do navegador (sem import/export): rodam no mesmo contexto e se publicam em globalThis.
runInThisContext(readFileSync("js/dados.js", "utf8"), { filename: "js/dados.js" });
runInThisContext(readFileSync("js/logica.js", "utf8"), { filename: "js/logica.js" });
const D = globalThis.EP_DADOS;
const L = globalThis.EP_LOGICA;

test("dados: 8 macroprocessos, 25 processos, 26 metas, 5 objetivos, 4 perspectivas", () => {
  assert.equal(D.cadeia.macroprocessos.length, 8);
  assert.equal(L.listarProcessos(D).length, 25);
  assert.equal(L.listarMetas(D).length, 26);
  assert.equal(D.mapa.perspectivas.length, 4);
  assert.equal(D.mapa.perspectivas.flatMap((p) => p.objetivos).length, 5);
  assert.deepEqual(D.mapa.perspectivas.map((p) => p.objetivos.reduce((s, o) => s + o.metas.length, 0)), [15, 5, 3, 3]);
  assert.deepEqual(D.cadeia.macroprocessos.map((m) => m.processos.length), [3, 4, 1, 5, 3, 2, 3, 4]);
});

test("dados: ids únicos e em sequência", () => {
  assert.deepEqual(L.listarMetas(D).map((m) => m.id), Array.from({ length: 26 }, (_, i) => "M" + (i + 1)));
  assert.deepEqual(L.listarProcessos(D).map((p) => p.id), Array.from({ length: 25 }, (_, i) => "P" + String(i + 1).padStart(2, "0")));
});

test("nome do grupo: limpa espaços e gera o mesmo id sem acento nem caixa", () => {
  assert.equal(L.limparNomeGrupo("  Grupo   3 "), "Grupo 3");
  assert.equal(L.idGrupo("Grupo Três!"), "grupo-tres");
  assert.equal(L.idGrupo("grupo  tres"), "grupo-tres");
  assert.equal(L.idGrupo("   "), "");
  assert.equal(L.idGrupo("!!!"), "");
  assert.ok(L.idGrupo("x".repeat(200)).length <= 60);
});

test("confirmar meta: grava os processos, marca como confirmada e não altera o estado anterior", () => {
  const e0 = L.estadoVazio("Grupo 1");
  const e1 = L.confirmarMeta(D, e0, "M5", ["P02", "P15"]);
  assert.deepEqual(L.processosDaMeta(e1, "M5"), ["P02", "P15"]);
  assert.ok(L.estaConfirmada(e1, "M5"));
  assert.deepEqual(e0.confirmadas, []);
  assert.deepEqual(e0.ligacoes, {});
});

test("confirmar meta sem processo conta como confirmada e sem ligação", () => {
  const e = L.confirmarMeta(D, L.estadoVazio("G"), "M17", []);
  assert.ok(L.estaConfirmada(e, "M17"));
  assert.deepEqual(L.processosDaMeta(e, "M17"), []);
  assert.ok(L.metasSemProcesso(D, e).includes("M17"));
});

test("reabrir e reconfirmar substitui a escolha, sem duplicar a meta", () => {
  let e = L.confirmarMeta(D, L.estadoVazio("G"), "M1", ["P08"]);
  e = L.confirmarMeta(D, e, "M1", ["P08", "P09"]);
  e = L.confirmarMeta(D, e, "M1", ["P09"]);
  assert.deepEqual(L.processosDaMeta(e, "M1"), ["P09"]);
  assert.deepEqual(e.confirmadas, ["M1"]);
});

test("ids de processo desconhecidos são ignorados e a ordem segue a cadeia", () => {
  const e = L.confirmarMeta(D, L.estadoVazio("G"), "M2", ["P99", "P03", "P01", "xx"]);
  assert.deepEqual(L.processosDaMeta(e, "M2"), ["P01", "P03"]);
});

test("progresso conta as confirmadas, em ordem de M1 a M26", () => {
  let e = L.estadoVazio("G");
  e = L.confirmarMeta(D, e, "M20", []);
  e = L.confirmarMeta(D, e, "M3", ["P12"]);
  assert.deepEqual(e.confirmadas, ["M3", "M20"]);
  assert.deepEqual({ ...L.progresso(D, e) }, { confirmadas: 2, total: 26, pendentes: 24 });
});

test("metas sem processo, processos sem meta e macroprocessos sem meta", () => {
  let e = L.estadoVazio("G");
  e = L.confirmarMeta(D, e, "M1", ["P08"]);           // Resgate
  e = L.confirmarMeta(D, e, "M2", ["P01", "P02"]);    // Incêndios
  e = L.confirmarMeta(D, e, "M5", ["P02"]);
  e = L.confirmarMeta(D, e, "M14", []);
  const semP = L.metasSemProcesso(D, e);
  assert.equal(semP.length, 23);
  assert.ok(!semP.includes("M1") && !semP.includes("M2") && !semP.includes("M5"));
  assert.ok(semP.includes("M14") && semP.includes("M26"));
  const semM = L.processosSemMeta(D, e);
  assert.equal(semM.length, 22);
  assert.ok(!semM.includes("P01") && !semM.includes("P02") && !semM.includes("P08"));
  assert.ok(semM.includes("P03"));
  const macros = L.macroprocessosSemMeta(D, e);
  assert.deepEqual(macros, ["MP2", "MP4", "MP5", "MP6", "MP7", "MP8"]);
  assert.deepEqual(L.metasDoProcesso(e, "P02"), ["M2", "M5"]);
  assert.equal(L.totalLigacoes(e), 4);
});

test("estado vazio: todas as metas e todos os processos sem ligação", () => {
  const e = L.estadoVazio("G");
  assert.equal(L.metasSemProcesso(D, e).length, 26);
  assert.equal(L.processosSemMeta(D, e).length, 25);
  assert.equal(L.macroprocessosSemMeta(D, e).length, 8);
});

test("serializar e desserializar preservam o estado", () => {
  let e = L.estadoVazio("Grupo Azul");
  e = L.confirmarMeta(D, e, "M4", ["P17", "P18"]);
  e = L.confirmarMeta(D, e, "M19", []);
  const doc = L.serializar(D, e);
  assert.deepEqual([...doc.ligacoes], ["M4:P17", "M4:P18"]);
  assert.deepEqual([...doc.confirmadas], ["M4", "M19"]);
  assert.equal(doc.versaoDados, 1);
  assert.equal(doc.nome, "Grupo Azul");
  const volta = L.desserializar(D, JSON.parse(JSON.stringify(doc)), "reserva");
  assert.equal(volta.nome, "Grupo Azul");
  assert.deepEqual(JSON.parse(JSON.stringify(volta)), JSON.parse(JSON.stringify(e)));
});

test("desserializar descarta lixo e completa confirmadas a partir das ligações", () => {
  const e = L.desserializar(D, {
    nome: 42,
    ligacoes: ["M1:P01", "M1:P01", "M99:P01", "M2:P77", "lixo", 7, "M3:P05:x", "M6:P04"],
    confirmadas: ["M1", "M1", "M50", null]
  }, "Grupo 9");
  assert.equal(e.nome, "Grupo 9");
  assert.deepEqual(JSON.parse(JSON.stringify(e.ligacoes)), { M1: ["P01"], M6: ["P04"] });
  assert.deepEqual([...e.confirmadas], ["M1", "M6"]);
  assert.deepEqual(JSON.parse(JSON.stringify(L.desserializar(D, null, "X"))), { nome: "X", ligacoes: {}, confirmadas: [] });
});

test("todas as 650 ligações possíveis cabem no limite das regras do Firestore", () => {
  let e = L.estadoVazio("G");
  const todos = L.listarProcessos(D).map((p) => p.id);
  L.listarMetas(D).forEach((m) => { e = L.confirmarMeta(D, e, m.id, todos); });
  const doc = L.serializar(D, e);
  assert.equal(doc.ligacoes.length, 650);
  assert.equal(doc.confirmadas.length, 26);
  const regras = readFileSync("firestore.rules", "utf8");
  assert.match(regras, /listaDe\(d\.ligacoes, paresValidos\(\), 650\)/);
  assert.match(regras, /listaDe\(d\.confirmadas, metasValidas\(\), 26\)/);
});

test("listas de valores válidos nas regras do Firestore batem com os dados", () => {
  const regras = readFileSync("firestore.rules", "utf8");
  const extrair = (funcao) => {
    const corpo = regras.split(`function ${funcao}()`)[1].split("];")[0];
    return [...corpo.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  };
  const pares = L.listarMetas(D).flatMap((m) => L.listarProcessos(D).map((p) => `${m.id}:${p.id}`));
  assert.deepEqual(extrair("paresValidos"), pares);
  assert.deepEqual(extrair("metasValidas"), L.listarMetas(D).map((m) => m.id));
});

test("marca da meta: nada, ✓ (sem processo) e ✓✓ (com processo)", () => {
  let e = L.estadoVazio("G");
  assert.equal(L.marcaMeta(e, "M1"), "");
  e = L.confirmarMeta(D, e, "M1", []);
  assert.equal(L.marcaMeta(e, "M1"), "✓");
  e = L.confirmarMeta(D, e, "M1", ["P08"]);
  assert.equal(L.marcaMeta(e, "M1"), "✓✓");
});

test("trava em uso só se renovada há menos que a validade", () => {
  assert.equal(L.travaEmUso(null, 1000, 60000), false);
  assert.equal(L.travaEmUso({ sessao: "a", renovadaEmMs: null }, 1000, 60000), false);
  assert.equal(L.travaEmUso({ sessao: "a", renovadaEmMs: 100000 }, 159999, 60000), true);
  assert.equal(L.travaEmUso({ sessao: "a", renovadaEmMs: 100000 }, 160000, 60000), false);
});

test("resumo do grupo para o facilitador e ordem por nome", () => {
  const doc = { nome: "Grupo 10", ligacoes: ["M1:P08", "M2:P01", "M2:P02"], confirmadas: ["M1", "M2", "M14"], versaoDados: 1 };
  const r = L.resumoGrupo(D, { id: "grupo-10", doc, atualizadoEmMs: 5, trava: { sessao: "x", renovadaEmMs: 1000 } }, 2000, 60000);
  assert.deepEqual({ ...r }, { id: "grupo-10", nome: "Grupo 10", confirmadas: 3, total: 26, ligacoes: 3, atualizadoEmMs: 5, emUso: true });
  const vazio = L.resumoGrupo(D, { id: "grupo-x", doc: null, trava: null }, 0, 60000);
  assert.equal(vazio.nome, "grupo-x");
  assert.equal(vazio.emUso, false);
  const ordem = L.ordenarResumos([{ nome: "Grupo 10" }, { nome: "grupo 2" }, { nome: "Azul" }]).map((x) => x.nome);
  assert.deepEqual(ordem, ["Azul", "grupo 2", "Grupo 10"]);
});

test("exportar e importar: o arquivo volta igual e passa pela limpeza", () => {
  const itens = [
    { id: "grupo-2", doc: { nome: "Grupo 2", ligacoes: ["M2:P01", "M1:P08", "lixo"], confirmadas: ["M1", "M2", "M14"], versaoDados: 1, atualizadoEm: { x: 1 } } },
    { id: "azul", doc: { nome: "Azul", ligacoes: [], confirmadas: [], versaoDados: 1 } }
  ];
  const arq = L.montarExportacao(D, itens, "2026-12-06T20:00:00.000Z");
  assert.equal(arq.app, "estrategia-processo");
  assert.equal(arq.versaoArquivo, 1);
  assert.deepEqual(arq.grupos.map((g) => g.id), ["azul", "grupo-2"]);
  assert.deepEqual([...arq.grupos[1].ligacoes], ["M1:P08", "M2:P01"]);
  assert.equal("atualizadoEm" in arq.grupos[1], false);
  const lido = L.lerExportacao(D, JSON.stringify(arq));
  assert.equal(lido.erro, undefined);
  assert.deepEqual(JSON.parse(JSON.stringify(lido.grupos)), [
    { id: "azul", doc: { nome: "Azul", ligacoes: [], confirmadas: [], versaoDados: 1 } },
    { id: "grupo-2", doc: { nome: "Grupo 2", ligacoes: ["M1:P08", "M2:P01"], confirmadas: ["M1", "M2", "M14"], versaoDados: 1 } }
  ]);
});

test("importar recusa arquivo estranho, id que não bate com o nome, repetido ou grande demais", () => {
  const base = { app: "estrategia-processo", versaoArquivo: 1, grupos: [] };
  const ler = (o) => L.lerExportacao(D, typeof o === "string" ? o : JSON.stringify(o));
  assert.match(ler("{x").erro, /JSON/);
  assert.match(ler({ ...base, app: "outro" }).erro, /não é uma cópia/);
  assert.match(ler({ ...base, versaoArquivo: 2 }).erro, /não é uma cópia/);
  assert.match(ler({ ...base, grupos: [{ id: "x", nome: "Grupo 1" }] }).erro, /inválido/);
  assert.match(ler({ ...base, grupos: [{ id: "../x", nome: "../x" }] }).erro, /inválido/);
  assert.match(ler({ ...base, grupos: [{ id: "g", nome: "" }] }).erro, /inválido/);
  assert.match(ler({ ...base, grupos: [{ id: "g", nome: "G" }, { id: "g", nome: "g" }] }).erro, /duas vezes/);
  assert.match(ler({ ...base, grupos: Array.from({ length: 201 }, (_, i) => ({ id: "g" + i, nome: "g" + i })) }).erro, /mais de 200/);
  const ok = ler({ ...base, grupos: [{ id: "grupo-1", nome: "Grupo 1", ligacoes: ["M99:P01", "M1:P01"], confirmadas: "x" }] });
  assert.equal(ok.erro, undefined);
  assert.deepEqual([...ok.grupos[0].doc.ligacoes], ["M1:P01"]);
  assert.deepEqual([...ok.grupos[0].doc.confirmadas], ["M1"]);
});
