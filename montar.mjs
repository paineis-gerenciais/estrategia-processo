// Monta dist/ para painéis sem build (um index.html e arquivos soltos).
// dist/ é o que vai ao ar; nunca edite dist/ à mão.
// Copia TUDO, menos o que é de desenvolvimento (lista FICA_DE_FORA).
import { cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";

const FICA_DE_FORA = new Set([
  ".git", ".github", ".gitignore", ".firebaserc", ".firebase", ".claude", "node_modules", "dist",
  "testes", "tests", "test", "e2e", "test-results", "playwright.config.js",
  "package.json", "package-lock.json", "montar.mjs",
  "firebase.json", "firestore.rules", "firestore.indexes.json",
  "config.exemplo.js", "config.example.js", "config.previa.js"
]);
const ficaDeFora = (nome) =>
  FICA_DE_FORA.has(nome) || nome.endsWith(".md") || nome.endsWith(".log") || nome.startsWith(".env");

if (!existsSync("index.html")) {
  console.error("ERRO: index.html não encontrado");
  process.exit(1);
}
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
const copiados = readdirSync(".").filter((nome) => !ficaDeFora(nome));
for (const nome of copiados) cpSync(nome, `dist/${nome}`, { recursive: true });
console.log(`dist/ montado: ${copiados.join(", ")}`);
