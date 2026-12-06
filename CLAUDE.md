# CLAUDE.md — Da estratégia ao processo

Padrão da organização: `paineis-gerenciais/padroes` (`PADRAO-PAINEIS.md`).
Este painel segue o perfil **P3 (público)** e é hospedado em **GitHub Pages**.

## O que é

Atividade de sala para grupos de 5: ligar as 26 metas do mapa estratégico do CBMMT aos 25 processos da cadeia de valor, e ver as metas sem processo, os processos sem meta e a matriz de ligações. Demanda: issue #1.

Segundo painel, na subpasta `escopo-avaliacao/`: **"Do escopo à avaliação"** (issue #5). Cada grupo escreve a proposta de um projeto (escopo, cronograma e riscos). O facilitador sorteia, e cada grupo avalia a proposta de outro. Usa o mesmo Firebase e o mesmo `config.js`, com coleções próprias.

Site: https://paineis-gerenciais.github.io/estrategia-processo/ (e `/escopo-avaliacao/`)
Repositório: este (público). Botão no menu: repositório `menu`.

## Comandos

```bash
npm ci                      # dependências (só de desenvolvimento)
npm test                    # sintaxe + lógica dos dois painéis (testes/logica.test.mjs, testes/escopo-logica.test.mjs) + SDK (obrigatório verde)
npm run test:regras         # regras do Firestore no emulador (precisa de Java)
npm run test:e2e            # jornadas dos dois painéis no navegador, 1366 e 390 px (Playwright com Chromium; local)
npm run test:e2e:firestore  # navegador gravando e lendo no emulador (Java + Playwright; local)
npm run build               # gera dist/ (o que vai ao ar)
```

## Verificação por área

| Ao mexer em | Rode |
|---|---|
| `js/dados.js`, `js/logica.js` | `npm test` e `npm run test:e2e` (as contagens da jornada dependem dos dados) |
| `js/telas.js`, `js/app.js`, `css/`, `index.html` | `npm test`, `npm run test:e2e` (com `CAPTURAS=<pasta>` para conferir as telas) |
| `js/armazenamento.js`, `vendor/` | `npm test`, `npm run test:e2e`, `npm run test:e2e:firestore` |
| `firestore.rules` | `npm run test:regras`, `npm run test:e2e:firestore` |
| `.github/workflows/`, `montar.mjs` | validar o YAML, `npm run build` |
| `escopo-avaliacao/js/logica.js` | `npm test` e `node testes/e2e/escopo-jornada.mjs` |
| `escopo-avaliacao/index.html`, `escopo-avaliacao/css/`, `escopo-avaliacao/js/app.js` | `npm test`, `node testes/e2e/escopo-jornada.mjs` (com `CAPTURAS=<pasta>`) |
| `escopo-avaliacao/js/armazenamento.js` | `npm test`, `node testes/e2e/escopo-jornada.mjs`, `npm run test:e2e:firestore` |

As regras dos dois painéis ficam num arquivo só (`firestore.rules`): o Firebase guarda um arquivo de regras por projeto, e cada publicação substitui o arquivo inteiro. Não publique regras deste projeto a partir de outro repositório.

## Publicação

Automática (ver `.github/workflows/`): todo push → testes; merge na `main` → testes → site no Pages;
mudança em `firestore.rules` na `main` → regras no ar (só depois de configurado o Firebase).
Não publique à mão. Passo a passo em `IMPLANTACAO.md`.

## Dados e segurança

- Tela 7 (matriz): `EP_CONFIG.mostrarLigacoes` (`false` no `config.js` desde a v1.1.0, oculta para todos; ausente ou `true` mostra).
  A jornada (`npm run test:e2e`) roda com a tela oculta no computador e no celular e com ela ligada numa terceira rodada.
- Firebase: projeto `estrategia-processo` (plano Spark, Firestore em southamerica-east1). Com `firebase: null` no `config.js`, **modo demonstração** (localStorage).
- Coleção `grupos`, um documento por grupo, id = nome sem acento, minúsculo, com hífens (`js/logica.js`, `idGrupo`).
  Formato `versaoDados: 1`: `{ nome, ligacoes: ["M1:P01"], confirmadas: ["M1"], versaoDados, atualizadoEm }`.
- Coleção `travas`, um documento por grupo em edição (mesmo id): `{ sessao, renovadaEm }`. `sessao` = 20 letras/números por aba (sessionStorage).
  Quem edita renova a cada 15 s (para com a aba escondida há mais de 5 min, `pararOcultoSegundos`); quem só vê assume se a trava ficar parada por 60 s (`EP_CONFIG.travaSegundos` e `renovarSegundos` mudam isso nos testes). Transações garantem um só editor.
- **Sem login, risco aceito pelo Daniel em 2026-12-06 (issue #1):** quem sabe o nome de um grupo vê e altera as respostas dele.
- **Riscos aceitos pelo Daniel em 2026-12-06 (issue #4, v1.1.0):** a tela do facilitador, sem senha, lista todos os grupos e apaga grupos;
  a trava de edição vale só na tela (as regras não a impõem).
  Cópia de segurança: Exportar/Importar JSON na tela do facilitador (`montarExportacao`/`lerExportacao` em `js/logica.js`; arquivo `{ app, versaoArquivo: 1, exportadoEm, grupos }`).
  As regras impedem trocar o nome, campos extras, valores desconhecidos ou repetidos nas listas (documento de no máximo ~8 KB), datas do navegador e outras coleções.
- **"Do escopo à avaliação"** (`escopo-avaliacao/js/armazenamento.js` descreve os formatos):
  `escopo/atual` (rodada em uso e a anterior), `escopoRodadas/{rodada}/grupos/{id}` (parte 1, parte 2 e se cada uma foi concluída),
  `escopoRodadas/{rodada}/pares/{avaliador}` e `.../alvos/{alvo}` (sorteio, gravados juntos em lotes de 4 pares por causa do limite de consultas das regras).
- **Sem login no painel novo, risco aceito pelo Daniel em 2026-12-06 (issue #5):** quem tem o link abre a tela do facilitador, vê os grupos da rodada atual e as respostas deles e pode sortear.
  Como a lista mostra os nomes, quem tem o link também pode alterar e concluir as respostas de um grupo que ainda não concluiu (como no painel principal, onde basta saber o nome).
  As regras impedem: texto acima de 3000 caracteres por campo, nome com caracteres de controle ou invisíveis, mudança depois de "Concluído", parte 2 sem par sorteado, autoavaliação, segundo avaliador e apagar.
  Só a rodada em uso fica aberta: rodadas antigas não são lidas nem alteradas, e "nova rodada" não volta para a anterior. "Nova rodada" não apaga nada.
- Cota gratuita: os dois painéis dividem a cota diária do plano Spark. O salvamento automático espera 4 s sem digitar, e cada tela de facilitador aberta lê cada gravação.
- Permissões de verdade ficam em `firestore.rules` (esconder na tela não protege).
- Texto do usuário sempre por `textContent` (nunca `innerHTML`).
- O SDK do Firebase é servido de `vendor/` (sem CDN). Mesma versão das devDependencies.

## Regras de código

- Painel sem build: `index.html` + `css/estilo.css` + `js/*.js` (scripts clássicos, sem módulos).
- `js/dados.js` e `js/logica.js` não tocam na tela nem no banco (testáveis no Node).
- Interface, mensagens e commits em português, linguagem simples.

## Como trabalhar (premissas do Daniel)

1. Antes de implementar: levantar dúvidas e apresentar a proposta; o Daniel aprova.
2. Toda entrega: testes verdes e conferência visual (celular 390 px e computador 1366 px).
3. Mudanças de risco (regras, login, dados): revisão independente.
4. Trabalhar em branch e terminar com commit + push; registrar a versão no `CHANGELOG.md`.
