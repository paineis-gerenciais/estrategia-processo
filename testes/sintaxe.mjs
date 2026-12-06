// Teste mínimo para painéis sem build: os scripts embutidos no index.html
// e os .js soltos não têm erro de sintaxe (o erro que derruba o painel
// inteiro). Não precisa de internet nem de dependências.
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { Script } from "node:vm";

let erros = 0;
let conferidos = 0;

function conferir(codigo, nome) {
  conferidos++;
  try {
    new Script(codigo, { filename: nome });
  } catch (e) {
    erros++;
    console.error(`✗ ${nome}: ${e.message}`);
  }
}

// Painel principal e o painel da subpasta escopo-avaliacao/ (issue #5).
for (const pagina of ["index.html", "escopo-avaliacao/index.html"]) {
  const html = readFileSync(pagina, "utf8");
  const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  scripts.forEach(([, atributos, codigo], i) => {
    if (/\bsrc\s*=/i.test(atributos)) return;                                  // externo
    if (/type\s*=\s*["']?(module|application\/(ld\+)?json|text\/(template|html))/i.test(atributos)) return;
    if (!codigo.trim()) return;
    conferir(codigo, `${pagina} (script ${i + 1})`);
  });
}

for (const arquivo of ["sw.js", "service-worker.js", "config.js"]) {
  if (existsSync(arquivo)) conferir(readFileSync(arquivo, "utf8"), arquivo);
}
for (const pasta of ["js", "escopo-avaliacao/js"]) {
  if (!existsSync(pasta)) continue;
  for (const f of readdirSync(pasta).filter((f) => f.endsWith(".js"))) {
    conferir(readFileSync(`${pasta}/${f}`, "utf8"), `${pasta}/${f}`);
  }
}

console.log(erros ? `\n${erros} erro(s) em ${conferidos} script(s)` : `✓ ${conferidos} script(s) sem erro de sintaxe`);
process.exit(erros ? 1 : 0);
