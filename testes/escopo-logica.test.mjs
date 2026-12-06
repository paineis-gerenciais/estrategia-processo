// Testes da lógica de "Do escopo à avaliação" (escopo-avaliacao/js/logica.js). Sem dependências: node --test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { runInThisContext } from "node:vm";

runInThisContext(readFileSync("escopo-avaliacao/js/logica.js", "utf8"), { filename: "escopo-avaliacao/js/logica.js" });
const L = globalThis.EA_LOGICA;

// Sequência fixa de números em [0, 1) para sorteios reproduzíveis.
const sequencia = (...nums) => { let i = 0; return () => nums[i++ % nums.length]; };

function grupo(nome, extra = {}) {
  return { ...L.grupoVazio(nome), ...extra };
}
const cheia1 = { escopo: "Dentro: base. Fora: obra.", cronograma: "Mês 1 a 10", riscos: "1, 2, 3" };
const cheia2 = { ambiguo: "a", cronograma: "b", risco: "c" };

test("nome e id do grupo: iguais ao painel principal", () => {
  assert.equal(L.limparNomeGrupo("  Grupo   3 "), "Grupo 3");
  assert.equal(L.limparNomeGrupo("Grupo\u200B \u202E2\u0007"), "Grupo 2", "sem caracteres invisíveis ou de controle");
  assert.equal(L.limparNomeGrupo("Grupo Três 🔥"), "Grupo Três 🔥");
  assert.equal(L.idGrupo("Grupo Três!"), "grupo-tres");
  assert.equal(L.idGrupo("grupo  tres"), "grupo-tres");
  assert.equal(L.idGrupo("   "), "");
  assert.equal(L.idGrupo("!!!"), "");
  assert.ok(L.idGrupo("x".repeat(200)).length <= 60);
  // corte no limite não pode deixar hífen no fim (as regras recusam)
  assert.match(L.idGrupo("a".repeat(59) + " b"), /^[a-z0-9]+(-[a-z0-9]+)*$/);
});

test("texto: limita a 3000 caracteres e normaliza quebras de linha", () => {
  assert.equal(L.limparTexto("x".repeat(3500)).length, 3000);
  assert.equal(L.limparTexto("a\r\nb\rc"), "a\nb\nc");
  assert.equal(L.limparTexto(null), "");
});

test("serializar: formato exato do banco (versaoDados 1), sem campos extras", () => {
  const g = grupo("Grupo 1", { parte1: { ...cheia1, extra: "x" }, parte1Concluida: true, lixo: 1 });
  assert.deepEqual(L.serializar(g), {
    nome: "Grupo 1", parte1: cheia1, parte1Concluida: true,
    parte2: { ambiguo: "", cronograma: "", risco: "" }, parte2Concluida: false, versaoDados: 1
  });
});

test("desserializar: tolera documento ausente, incompleto ou com lixo", () => {
  assert.deepEqual(L.desserializar(null, "Grupo 2"), L.grupoVazio("Grupo 2"));
  const g = L.desserializar({ nome: "Grupo 2", parte1: { escopo: 5, riscos: "r" }, parte1Concluida: "sim", parte2Concluida: true }, "x");
  assert.equal(g.parte1.escopo, "5");
  assert.equal(g.parte1.cronograma, "");
  assert.equal(g.parte1Concluida, false);
  assert.equal(g.parte2Concluida, false, "parte 2 não fica concluída sem a parte 1");
});

test("campos vazios: espaços não contam como preenchido", () => {
  assert.deepEqual(L.camposVazios(grupo("g"), 1), ["escopo", "cronograma", "riscos"]);
  assert.deepEqual(L.camposVazios(grupo("g", { parte1: { ...cheia1, riscos: "  \n " } }), 1), ["riscos"]);
  assert.deepEqual(L.camposVazios(grupo("g", { parte2: cheia2 }), 2), []);
});

test("etapas: introdução → parte 1 → espera → instrução da parte 2 → parte 2", () => {
  assert.equal(L.etapaMaxima(null, false), 1);
  const g = grupo("g");
  assert.equal(L.etapaMaxima(g, false), 2);
  assert.equal(L.etapaInicial(g, false), 2);
  const feito = grupo("g", { parte1: cheia1, parte1Concluida: true });
  assert.equal(L.etapaMaxima(feito, false), 3);
  assert.equal(L.etapaInicial(feito, false), 3);
  assert.equal(L.etapaMaxima(feito, true), 5);
  assert.equal(L.etapaInicial(feito, true), 4, "sorteado e sem nada da parte 2: vê a instrução");
  assert.equal(L.etapaInicial({ ...feito, parte2: { ...feito.parte2, risco: "x" } }, true), 5, "parte 2 começada: vai direto");
});

function conferirSorteio(ids, pares) {
  assert.equal(pares.length, ids.length);
  assert.deepEqual(pares.map((p) => p.avaliador).sort(), [...ids].sort(), "cada grupo avalia uma proposta");
  assert.deepEqual(pares.map((p) => p.alvo).sort(), [...ids].sort(), "cada proposta tem um avaliador");
  for (const p of pares) assert.notEqual(p.avaliador, p.alvo, "ninguém avalia a própria proposta");
}

test("sorteio: 2 grupos trocam entre si", () => {
  const pares = L.sortear(["a", "b"], sequencia(0.3));
  conferirSorteio(["a", "b"], pares);
});

test("sorteio: válido para 2 a 30 grupos, com qualquer sequência aleatória", () => {
  for (let n = 2; n <= 30; n++) {
    const ids = Array.from({ length: n }, (_, i) => "g" + i);
    for (let r = 0; r < 25; r++) conferirSorteio(ids, L.sortear(ids, Math.random));
    conferirSorteio(ids, L.sortear(ids, sequencia(0)));
    conferirSorteio(ids, L.sortear(ids, sequencia(0.999999)));
  }
});

test("sorteio: menos de 2 grupos não sorteia; ids repetidos contam uma vez", () => {
  assert.deepEqual(L.sortear([], Math.random), []);
  assert.deepEqual(L.sortear(["a"], Math.random), []);
  assert.deepEqual(L.sortear(["a", "a"], Math.random), []);
  conferirSorteio(["a", "b", "c"], L.sortear(["a", "b", "a", "c"], Math.random));
});

test("sorteio: todas as ordens aparecem (não é sempre o mesmo par)", () => {
  const vistos = new Set();
  for (let i = 0; i < 400; i++) vistos.add(JSON.stringify(L.sortear(["a", "b", "c", "d"], Math.random).map((p) => p.avaliador + ">" + p.alvo).sort()));
  assert.equal(vistos.size, 6, "4 grupos em ciclo: 3! = 6 ciclos possíveis");
});

test("prontos para sortear: parte 1 concluída e sem par; atrasados depois do primeiro sorteio", () => {
  const grupos = {
    a: grupo("A", { parte1Concluida: true }), b: grupo("B", { parte1Concluida: true }),
    c: grupo("C"), d: grupo("D", { parte1Concluida: true })
  };
  assert.deepEqual(L.prontosParaSortear(grupos, []), ["a", "b", "d"]);
  const pares = [{ avaliador: "a", alvo: "b" }, { avaliador: "b", alvo: "a" }];
  assert.deepEqual(L.prontosParaSortear(grupos, pares), ["d"], "só o atrasado; com 1, espera outro");
  grupos.c.parte1Concluida = true;
  assert.deepEqual(L.prontosParaSortear(grupos, pares), ["c", "d"]);
  const segundo = L.sortear(L.prontosParaSortear(grupos, pares), Math.random);
  conferirSorteio(["c", "d"], segundo);
  assert.deepEqual(L.prontosParaSortear(grupos, pares.concat(segundo)), []);
});

test("andamento e resumo para o facilitador", () => {
  const grupos = {
    "grupo-10": grupo("Grupo 10"),
    "grupo-2": grupo("Grupo 2", { parte1Concluida: true }),
    "grupo-1": grupo("Grupo 1", { parte1Concluida: true, parte2Concluida: true }),
    "grupo-3": grupo("Grupo 3", { parte1Concluida: true })
  };
  const pares = [{ avaliador: "grupo-1", alvo: "grupo-3" }, { avaliador: "grupo-3", alvo: "grupo-1" }];
  const a = L.andamento(grupos, pares);
  assert.deepEqual(a.map((l) => l.nome), ["Grupo 1", "Grupo 2", "Grupo 3", "Grupo 10"], "ordem natural dos números");
  assert.deepEqual(a.map((l) => l.situacao), ["parte2-concluida", "aguardando", "parte2", "parte1"]);
  assert.equal(a[0].avalia, "grupo-3");
  assert.equal(a[0].avaliadoPor, "grupo-3");
  assert.equal(a[1].avalia, null);
  assert.deepEqual(L.resumo(grupos, pares), { grupos: 4, parte1: 3, sorteados: 2, parte2: 1 });
});

test("id da rodada: formato aceito pelas regras e diferente a cada vez", () => {
  const id = L.novoIdRodada(Date.UTC(2026, 11, 6), Math.random);
  assert.match(id, /^r[a-z0-9]{6,30}$/);
  assert.notEqual(L.novoIdRodada(Date.now(), Math.random), L.novoIdRodada(Date.now(), Math.random));
});
