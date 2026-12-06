// Regras do Firestore do painel "Do escopo à avaliação" (firestore.rules) no emulador. Rodar com: npm run test:regras.
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, serverTimestamp, Timestamp, writeBatch } from "firebase/firestore";

let amb, db;
const R = "rmiqx2k0abc123";       // rodada em uso
const R_VELHA = "rmiqx2k0zzz999"; // rodada antiga

before(async () => {
  amb = await initializeTestEnvironment({
    projectId: "demo-escopo-avaliacao", // projeto próprio: os arquivos de teste rodam em paralelo no mesmo emulador
    firestore: { rules: readFileSync("firestore.rules", "utf8") }
  });
  db = amb.unauthenticatedContext().firestore();
});
after(async () => { await amb.cleanup(); });
beforeEach(async () => {
  await amb.clearFirestore();
  await amb.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), "escopo", "atual"), { rodada: R, anterior: null, versaoDados: 1, atualizadoEm: Timestamp.now() });
  });
});

const vazio1 = { escopo: "", cronograma: "", riscos: "" };
const vazio2 = { ambiguo: "", cronograma: "", risco: "" };
const cheia1 = { escopo: "Dentro: base temporária. Fora: obra definitiva.", cronograma: "M1 contratação; M4 base pronta", riscos: "1) atraso\n2) chuva\n3) equipe" };
const cheia2 = { ambiguo: "Qual região?", cronograma: "Licitação ignorada", risco: "Rotatividade" };
const grupo = (extra = {}) => ({
  nome: "Grupo 1", parte1: vazio1, parte1Concluida: false, parte2: vazio2, parte2Concluida: false,
  versaoDados: 1, atualizadoEm: serverTimestamp(), ...extra
});
const refG = (id, r = R) => doc(db, "escopoRodadas", r, "grupos", id);
const refPar = (id, r = R) => doc(db, "escopoRodadas", r, "pares", id);
const refAlvo = (id, r = R) => doc(db, "escopoRodadas", r, "alvos", id);

// Grava sem regras (preparação dos cenários).
async function semRegras(fn) { await amb.withSecurityRulesDisabled(async (c) => fn(c.firestore())); }
async function gruposProntos(ids, r = R) {
  await semRegras(async (f) => {
    for (const id of ids) {
      await setDoc(doc(f, "escopoRodadas", r, "grupos", id), { ...grupo({ nome: id, parte1: cheia1, parte1Concluida: true }), atualizadoEm: Timestamp.now() });
    }
  });
}
function lotePares(pares, r = R) {
  const b = writeBatch(db);
  for (const p of pares) {
    b.set(refPar(p.avaliador, r), { alvo: p.alvo, criadoEm: serverTimestamp() });
    b.set(refAlvo(p.alvo, r), { avaliador: p.avaliador, criadoEm: serverTimestamp() });
  }
  return b.commit();
}

/* ---------- rodada ---------- */
const atual = (rodada, anterior, extra = {}) => ({ rodada, anterior, versaoDados: 1, atualizadoEm: serverTimestamp(), ...extra });

test("rodada: lê a atual e troca por outra válida informando a anterior (nova rodada); não apaga nem lista", async () => {
  await assertSucceeds(getDoc(doc(db, "escopo", "atual")));
  await assertFails(setDoc(doc(db, "escopo", "atual"), atual("rnovarodada1", "routra999999")), "anterior errada");
  await assertFails(setDoc(doc(db, "escopo", "atual"), atual("rnovarodada1", null)), "criar por cima de uma que existe");
  await assertSucceeds(setDoc(doc(db, "escopo", "atual"), atual("rnovarodada1", R)));
  await assertFails(setDoc(doc(db, "escopo", "atual"), atual("routra999999", R)), "segundo clique ao mesmo tempo: anterior já mudou");
  await assertFails(setDoc(doc(db, "escopo", "atual"), atual("rnovarodada1", "rnovarodada1")), "mesma rodada");
  await assertFails(setDoc(doc(db, "escopo", "atual"), atual("R MAIUSC", "rnovarodada1")));
  await assertFails(setDoc(doc(db, "escopo", "atual"), atual("routra12345", "rnovarodada1", { extra: 1 })));
  await assertFails(deleteDoc(doc(db, "escopo", "atual")));
  await assertFails(getDocs(collection(db, "escopo")));
  await assertFails(setDoc(doc(db, "escopo", "outro"), atual("routra12345", null)));
});

test("rodada: cria quando ainda não existe, só com anterior nula", async () => {
  await amb.clearFirestore();
  await assertFails(setDoc(doc(db, "escopo", "atual"), atual("rprimeira01", "rqualquer01")));
  await assertSucceeds(setDoc(doc(db, "escopo", "atual"), atual("rprimeira01", null)));
});

/* ---------- grupos ---------- */
test("grupo: cria vazio na rodada atual, lê, salva texto e a tela do facilitador lista", async () => {
  await assertSucceeds(setDoc(refG("grupo-1"), grupo()));
  await assertSucceeds(getDoc(refG("grupo-1")));
  await assertSucceeds(setDoc(refG("grupo-1"), grupo({ parte1: { ...vazio1, escopo: "rascunho" } })));
  await assertSucceeds(getDocs(collection(db, "escopoRodadas", R, "grupos")));
});

test("grupo: não cria em rodada antiga nem com id ou rodada fora do formato", async () => {
  await assertFails(setDoc(refG("grupo-1", R_VELHA), grupo()));
  await assertFails(setDoc(refG("Grupo 1"), grupo()));
  await assertFails(setDoc(refG("x".repeat(61)), grupo()));
  await assertFails(setDoc(refG("grupo-1", "RODADA"), grupo()));
});

test("grupo: não cria já concluído nem com parte 2", async () => {
  await assertFails(setDoc(refG("g"), grupo({ parte1: cheia1, parte1Concluida: true })));
  await assertFails(setDoc(refG("g"), grupo({ parte2: { ...vazio2, risco: "x" } })));
});

test("grupo: recusa campo a mais ou faltando, tipos errados e texto acima de 3000", async () => {
  await assertFails(setDoc(refG("g"), grupo({ extra: 1 })));
  const { versaoDados, ...sem } = grupo();
  await assertFails(setDoc(refG("g"), sem));
  await assertFails(setDoc(refG("g"), grupo({ versaoDados: 2 })));
  await assertFails(setDoc(refG("g"), grupo({ nome: "" })));
  await assertFails(setDoc(refG("g"), grupo({ nome: "x".repeat(61) })));
  await assertFails(setDoc(refG("g"), grupo({ parte1: { ...vazio1, extra: "" } })));
  await assertFails(setDoc(refG("g"), grupo({ parte1: { escopo: "", cronograma: "" } })));
  await assertFails(setDoc(refG("g"), grupo({ parte1: { ...vazio1, escopo: 7 } })));
  await assertFails(setDoc(refG("g"), grupo({ parte1: { ...vazio1, escopo: "x".repeat(3001) } })));
  await assertSucceeds(setDoc(refG("g"), grupo({ parte1: { ...vazio1, escopo: "x".repeat(3000) } })));
  await assertFails(setDoc(refG("g"), grupo({ parte1Concluida: "true" })));
  await assertFails(setDoc(refG("h"), grupo({ atualizadoEm: Timestamp.fromDate(new Date("2020-01-01")) })));
});

test("grupo: concluir a parte 1 exige os três campos preenchidos (espaços não contam)", async () => {
  await assertSucceeds(setDoc(refG("g"), grupo()));
  await assertFails(setDoc(refG("g"), grupo({ parte1: { ...cheia1, riscos: "  \n " }, parte1Concluida: true })));
  await assertSucceeds(setDoc(refG("g"), grupo({ parte1: cheia1, parte1Concluida: true })));
});

test("grupo: depois de concluída, a parte 1 não muda nem volta atrás; o nome nunca muda", async () => {
  await assertSucceeds(setDoc(refG("g"), grupo()));
  await assertFails(setDoc(refG("g"), grupo({ nome: "Outro" })));
  await assertSucceeds(setDoc(refG("g"), grupo({ parte1: cheia1, parte1Concluida: true })));
  await assertFails(setDoc(refG("g"), grupo({ parte1: { ...cheia1, escopo: "mudou" }, parte1Concluida: true })));
  await assertFails(setDoc(refG("g"), grupo({ parte1: cheia1, parte1Concluida: false })));
  await assertSucceeds(setDoc(refG("g"), grupo({ parte1: cheia1, parte1Concluida: true })), "salvar igual continua permitido");
});

test("grupo: parte 2 só com par sorteado; concluída, não muda", async () => {
  await gruposProntos(["a", "b"]);
  const a = (extra) => grupo({ nome: "a", parte1: cheia1, parte1Concluida: true, ...extra });
  await assertFails(setDoc(refG("a"), a({ parte2: { ...vazio2, risco: "antes do sorteio" } })));
  await assertSucceeds(lotePares([{ avaliador: "a", alvo: "b" }, { avaliador: "b", alvo: "a" }]));
  await assertSucceeds(setDoc(refG("a"), a({ parte2: { ...vazio2, risco: "rascunho" } })));
  await assertFails(setDoc(refG("a"), a({ parte2: { ...cheia2, risco: " " }, parte2Concluida: true })), "campo em branco");
  await assertSucceeds(setDoc(refG("a"), a({ parte2: cheia2, parte2Concluida: true })));
  await assertFails(setDoc(refG("a"), a({ parte2: { ...cheia2, risco: "mudou" }, parte2Concluida: true })));
  await assertFails(setDoc(refG("a"), a({ parte2: cheia2, parte2Concluida: false })));
});

test("grupo: parte 2 concluída exige parte 1 concluída", async () => {
  await assertSucceeds(setDoc(refG("g"), grupo()));
  await assertFails(setDoc(refG("g"), grupo({ parte2: cheia2, parte2Concluida: true })));
});

test("grupo: ninguém apaga", async () => {
  await gruposProntos(["a"]);
  await assertFails(deleteDoc(refG("a")));
});

/* ---------- sorteio ---------- */
test("sorteio: grava os pares em ciclo; facilitador e grupos leem", async () => {
  await gruposProntos(["a", "b", "c"]);
  await assertSucceeds(lotePares([{ avaliador: "a", alvo: "b" }, { avaliador: "b", alvo: "c" }, { avaliador: "c", alvo: "a" }]));
  await assertSucceeds(getDoc(refPar("a")));
  await assertSucceeds(getDocs(collection(db, "escopoRodadas", R, "pares")));
  await assertSucceeds(getDocs(collection(db, "escopoRodadas", R, "alvos")));
});

test("sorteio: 12 grupos em lotes de 4 pares cabem no limite de consultas das regras", async () => {
  const ids = Array.from({ length: 12 }, (_, i) => "grupo-" + (i + 1));
  await gruposProntos(ids);
  const pares = ids.map((id, i) => ({ avaliador: id, alvo: ids[(i + 1) % ids.length] }));
  for (let i = 0; i < pares.length; i += 4) await assertSucceeds(lotePares(pares.slice(i, i + 4)));
});

test("sorteio: ninguém avalia a própria proposta", async () => {
  await gruposProntos(["a"]);
  await assertFails(lotePares([{ avaliador: "a", alvo: "a" }]));
});

test("sorteio: os dois grupos precisam ter concluído a parte 1", async () => {
  await gruposProntos(["a"]);
  await semRegras(async (f) => setDoc(doc(f, "escopoRodadas", R, "grupos", "b"), { ...grupo({ nome: "b" }), atualizadoEm: Timestamp.now() }));
  await assertFails(lotePares([{ avaliador: "a", alvo: "b" }]));
  await assertFails(lotePares([{ avaliador: "b", alvo: "a" }]));
  await assertFails(lotePares([{ avaliador: "a", alvo: "inexistente" }]));
});

test("sorteio: cada proposta tem um avaliador só e cada grupo avalia uma só; nada muda depois", async () => {
  await gruposProntos(["a", "b", "c", "d"]);
  await assertSucceeds(lotePares([{ avaliador: "a", alvo: "b" }, { avaliador: "b", alvo: "a" }]));
  await assertFails(lotePares([{ avaliador: "c", alvo: "b" }]), "proposta b já tem avaliador");
  await assertFails(lotePares([{ avaliador: "a", alvo: "c" }]), "a já avalia outra proposta");
  await assertFails(setDoc(refPar("a"), { alvo: "c", criadoEm: serverTimestamp() }));
  await assertFails(deleteDoc(refPar("a")));
  await assertFails(deleteDoc(refAlvo("b")));
  await assertSucceeds(lotePares([{ avaliador: "c", alvo: "d" }, { avaliador: "d", alvo: "c" }]), "atrasados entre si");
});

test("sorteio: par e espelho precisam nascer juntos e coerentes", async () => {
  await gruposProntos(["a", "b", "c"]);
  await assertFails(setDoc(refPar("a"), { alvo: "b", criadoEm: serverTimestamp() }), "par sem espelho");
  await assertFails(setDoc(refAlvo("b"), { avaliador: "a", criadoEm: serverTimestamp() }), "espelho sem par");
  const b = writeBatch(db);
  b.set(refPar("a"), { alvo: "b", criadoEm: serverTimestamp() });
  b.set(refAlvo("b"), { avaliador: "c", criadoEm: serverTimestamp() });
  await assertFails(b.commit(), "espelho apontando para outro avaliador");
  const b2 = writeBatch(db);
  b2.set(refPar("a"), { alvo: "b", criadoEm: serverTimestamp(), extra: 1 });
  b2.set(refAlvo("b"), { avaliador: "a", criadoEm: serverTimestamp() });
  await assertFails(b2.commit(), "campo a mais");
});

test("sorteio: não sorteia em rodada antiga", async () => {
  await gruposProntos(["a", "b"], R_VELHA);
  await assertFails(lotePares([{ avaliador: "a", alvo: "b" }, { avaliador: "b", alvo: "a" }], R_VELHA));
});

/* ---------- rodadas antigas fechadas (revisão de segurança, achado M1) ---------- */
test("rodada antiga: não é lida, listada nem alterada, nem pelo id que fica em escopo/atual.anterior", async () => {
  await gruposProntos(["a", "b"], R_VELHA);
  await assertFails(getDocs(collection(db, "escopoRodadas", R_VELHA, "grupos")));
  await assertFails(getDoc(refG("a", R_VELHA)));
  await assertFails(getDocs(collection(db, "escopoRodadas", R_VELHA, "pares")));
  await assertFails(getDocs(collection(db, "escopoRodadas", R_VELHA, "alvos")));
  await assertFails(setDoc(refG("a", R_VELHA), grupo({ nome: "a", parte1: cheia1, parte1Concluida: true, parte2: cheia2 })), "editar a parte 2");
  await assertFails(setDoc(refG("a", R_VELHA), grupo({ nome: "a", parte1: cheia1, parte1Concluida: true })), "salvar igual");
});

test("rodada: depois de trocar, a antiga fecha e não dá para voltar a ela", async () => {
  await gruposProntos(["a"]);
  await assertSucceeds(setDoc(doc(db, "escopo", "atual"), atual("rnovarodada1", R)));
  await assertFails(getDoc(refG("a")), "grupo da rodada que acabou de fechar");
  await assertFails(setDoc(refG("a"), grupo({ nome: "a", parte1: cheia1, parte1Concluida: true })));
  await assertFails(setDoc(doc(db, "escopo", "atual"), atual(R, "rnovarodada1")), "voltar para a anterior");
  await assertSucceeds(setDoc(doc(db, "escopo", "atual"), atual("rterceira01", "rnovarodada1")));
});

/* ---------- nome (revisão de segurança, achado B1) ---------- */
test("nome: aceita acentos e emoji; recusa caracteres de controle e invisíveis", async () => {
  await assertSucceeds(setDoc(refG("g1"), grupo({ nome: "Grupo Três — São José 🔥" })));
  await assertFails(setDoc(refG("g2"), grupo({ nome: "Grupo \u202E2" })), "inversão de direção");
  await assertFails(setDoc(refG("g3"), grupo({ nome: "Grupo\u200B2" })), "espaço de largura zero");
  await assertFails(setDoc(refG("g4"), grupo({ nome: "Grupo\n2" })), "quebra de linha");
});

/* ---------- o resto continua fechado ---------- */
test("coleções novas não abrem nada além do previsto; grupos do painel principal seguem fechados para listagem", async () => {
  await assertFails(setDoc(doc(db, "escopoRodadas", R), { a: 1 }));
  await assertFails(getDoc(doc(db, "escopoRodadas", R)));
  await assertFails(getDocs(collection(db, "escopoRodadas")));
  await assertFails(setDoc(doc(db, "escopoRodadas", R, "outra", "x"), { a: 1 }));
  await assertFails(setDoc(doc(db, "escopoRodadas", R, "grupos", "g", "sub", "x"), { a: 1 }));
  await assertFails(getDocs(collection(db, "grupos")));
});
