// Regras do Firestore (firestore.rules) no emulador. Rodar com: npm run test:regras (precisa de Java).
import { test, before, after, beforeEach } from "node:test";
import { readFileSync } from "node:fs";
import { initializeTestEnvironment, assertSucceeds, assertFails } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs, query, limit, serverTimestamp, Timestamp } from "firebase/firestore";

let amb, db;

before(async () => {
  amb = await initializeTestEnvironment({
    projectId: "demo-estrategia-processo",
    firestore: { rules: readFileSync("firestore.rules", "utf8") }
  });
  db = amb.unauthenticatedContext().firestore();
});
after(async () => { await amb.cleanup(); });
beforeEach(async () => { await amb.clearFirestore(); });

const grupo = (extra = {}) => ({
  nome: "Grupo 3",
  ligacoes: ["M1:P08", "M2:P01"],
  confirmadas: ["M1", "M2", "M14"],
  versaoDados: 1,
  atualizadoEm: serverTimestamp(),
  ...extra
});

test("cria, lê e atualiza um grupo no formato exato, sem login", async () => {
  const ref = doc(db, "grupos", "grupo-3");
  await assertSucceeds(setDoc(ref, grupo()));
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(setDoc(ref, grupo({ ligacoes: [], confirmadas: [] })));
});

test("aceita o máximo: 650 ligações e 26 metas", async () => {
  const lig = [];
  for (let m = 1; m <= 26; m++) for (let p = 1; p <= 25; p++) lig.push(`M${m}:P${String(p).padStart(2, "0")}`);
  const conf = Array.from({ length: 26 }, (_, i) => "M" + (i + 1));
  await assertSucceeds(setDoc(doc(db, "grupos", "cheio"), grupo({ ligacoes: lig, confirmadas: conf })));
});

test("recusa listas acima do limite", async () => {
  await assertFails(setDoc(doc(db, "grupos", "a"), grupo({ ligacoes: Array.from({ length: 651 }, (_, i) => "M1:P" + i) })));
  await assertFails(setDoc(doc(db, "grupos", "b"), grupo({ confirmadas: Array.from({ length: 27 }, (_, i) => "M" + (i + 1)) })));
});

test("recusa campo a mais, campo faltando e tipos errados", async () => {
  await assertFails(setDoc(doc(db, "grupos", "c"), grupo({ extra: 1 })));
  const { versaoDados, ...semVersao } = grupo();
  await assertFails(setDoc(doc(db, "grupos", "c"), semVersao));
  await assertFails(setDoc(doc(db, "grupos", "c"), grupo({ versaoDados: 2 })));
  await assertFails(setDoc(doc(db, "grupos", "c"), grupo({ nome: "" })));
  await assertFails(setDoc(doc(db, "grupos", "c"), grupo({ nome: "x".repeat(61) })));
  await assertFails(setDoc(doc(db, "grupos", "c"), grupo({ nome: 3 })));
  await assertFails(setDoc(doc(db, "grupos", "c"), grupo({ ligacoes: "M1:P01" })));
  await assertFails(setDoc(doc(db, "grupos", "c"), grupo({ confirmadas: { M1: true } })));
});

test("recusa valores desconhecidos ou repetidos dentro das listas (documento sempre pequeno)", async () => {
  await assertFails(setDoc(doc(db, "grupos", "e"), grupo({ ligacoes: ["M1:P08", "M1:P08"] })));
  await assertFails(setDoc(doc(db, "grupos", "e"), grupo({ ligacoes: ["M27:P01"] })));
  await assertFails(setDoc(doc(db, "grupos", "e"), grupo({ ligacoes: ["x".repeat(1000)] })));
  await assertFails(setDoc(doc(db, "grupos", "e"), grupo({ ligacoes: [{ a: 1 }] })));
  await assertFails(setDoc(doc(db, "grupos", "e"), grupo({ ligacoes: [null] })));
  await assertFails(setDoc(doc(db, "grupos", "e"), grupo({ confirmadas: ["M1", "M1"] })));
  await assertFails(setDoc(doc(db, "grupos", "e"), grupo({ confirmadas: ["M0"] })));
  await assertFails(setDoc(doc(db, "grupos", "e"), grupo({ confirmadas: [7] })));
});

test("o nome gravado não muda na atualização", async () => {
  const ref = doc(db, "grupos", "grupo-3");
  await assertSucceeds(setDoc(ref, grupo()));
  await assertFails(setDoc(ref, grupo({ nome: "Outro nome" })));
});

test("recusa data de atualização escolhida pelo navegador", async () => {
  await assertFails(setDoc(doc(db, "grupos", "d"), grupo({ atualizadoEm: Timestamp.fromDate(new Date("2020-01-01")) })));
});

test("recusa id fora do formato (o app gera sempre minúsculas, números e hífens)", async () => {
  await assertFails(setDoc(doc(db, "grupos", "Grupo 3"), grupo()));
  await assertFails(setDoc(doc(db, "grupos", "-grupo"), grupo()));
  await assertFails(setDoc(doc(db, "grupos", "x".repeat(61)), grupo()));
  await assertFails(getDoc(doc(db, "grupos", "Grupo 3")));
});

test("a tela do facilitador lista e apaga grupos (risco aceito na issue #4)", async () => {
  await amb.withSecurityRulesDisabled(async (c) => {
    await setDoc(doc(c.firestore(), "grupos", "grupo-1"), { nome: "Grupo 1", ligacoes: [], confirmadas: [], versaoDados: 1, atualizadoEm: Timestamp.now() });
  });
  await assertSucceeds(getDocs(query(collection(db, "grupos"), limit(200))));
  await assertFails(getDocs(collection(db, "grupos")));
  await assertFails(getDocs(query(collection(db, "grupos"), limit(201))));
  await assertSucceeds(deleteDoc(doc(db, "grupos", "grupo-1")));
  await assertFails(deleteDoc(doc(db, "grupos", "Grupo 1")));
});

const SESSAO = "abcdefghij0123456789";

test("trava: cria, renova, lê, lista e apaga no formato exato", async () => {
  const ref = doc(db, "travas", "grupo-3");
  await assertSucceeds(setDoc(ref, { sessao: SESSAO, renovadaEm: serverTimestamp() }));
  await assertSucceeds(setDoc(ref, { sessao: "z".repeat(20), renovadaEm: serverTimestamp() }));
  await assertSucceeds(getDoc(ref));
  await assertSucceeds(getDocs(query(collection(db, "travas"), limit(200))));
  await assertFails(getDocs(collection(db, "travas")));
  await assertSucceeds(deleteDoc(ref));
});

test("trava: recusa sessão fora do formato, campos a mais ou faltando, data do navegador e id inválido", async () => {
  const ref = doc(db, "travas", "grupo-3");
  await assertFails(setDoc(ref, { sessao: "curta", renovadaEm: serverTimestamp() }));
  await assertFails(setDoc(ref, { sessao: "ABCDEFGHIJ0123456789", renovadaEm: serverTimestamp() }));
  await assertFails(setDoc(ref, { sessao: "x".repeat(1000), renovadaEm: serverTimestamp() }));
  await assertFails(setDoc(ref, { sessao: 12345, renovadaEm: serverTimestamp() }));
  await assertFails(setDoc(ref, { sessao: SESSAO, renovadaEm: serverTimestamp(), extra: 1 }));
  await assertFails(setDoc(ref, { sessao: SESSAO }));
  await assertFails(setDoc(ref, { sessao: SESSAO, renovadaEm: Timestamp.fromDate(new Date("2020-01-01")) }));
  await assertFails(setDoc(doc(db, "travas", "Grupo 3"), { sessao: SESSAO, renovadaEm: serverTimestamp() }));
  await assertFails(setDoc(doc(db, "travas", "grupo-3", "sub", "x"), { a: 1 }));
});

test("qualquer outra coleção é fechada", async () => {
  await assertFails(setDoc(doc(db, "outra", "x"), { a: 1 }));
  await assertFails(getDoc(doc(db, "outra", "x")));
  await assertFails(setDoc(doc(db, "grupos", "grupo-1", "sub", "x"), { a: 1 }));
});
