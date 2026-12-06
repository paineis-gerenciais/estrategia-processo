// O SDK do Firebase servido pelo site é exatamente o registrado em vendor/firebase/<versão>/MANIFESTO.sha256
// e é a mesma versão de package.json e de js/armazenamento.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";

const pacote = JSON.parse(readFileSync("package.json", "utf8"));
const versao = pacote.devDependencies.firebase;
const pasta = `vendor/firebase/${versao}`;

test("versão do SDK igual em package.json e nos dois js/armazenamento.js (painel principal e escopo-avaliacao)", () => {
  for (const arquivo of ["js/armazenamento.js", "escopo-avaliacao/js/armazenamento.js"]) {
    assert.match(readFileSync(arquivo, "utf8"), new RegExp(`VERSAO_SDK = "${versao.replace(/\./g, "\\.")}"`), arquivo);
  }
});

test("arquivos do SDK conferem com o manifesto", () => {
  const linhas = readFileSync(`${pasta}/MANIFESTO.sha256`, "utf8").trim().split("\n");
  assert.equal(linhas.length, 2);
  for (const linha of linhas) {
    const [hash, arquivo] = linha.split(/\s+/);
    const real = createHash("sha256").update(readFileSync(`${pasta}/${arquivo}`)).digest("hex");
    assert.equal(real, hash, arquivo);
  }
});

test("arquivos do SDK são idênticos aos do pacote firebase instalado (lockfile)", { skip: !existsSync("node_modules/firebase/package.json") && "sem node_modules" }, () => {
  assert.equal(JSON.parse(readFileSync("node_modules/firebase/package.json", "utf8")).version, versao);
  for (const arquivo of ["firebase-app-compat.js", "firebase-firestore-compat.js"]) {
    assert.ok(readFileSync(`${pasta}/${arquivo}`).equals(readFileSync(`node_modules/firebase/${arquivo}`)), arquivo);
  }
});
