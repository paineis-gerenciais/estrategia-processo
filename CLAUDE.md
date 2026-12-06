# CLAUDE.md — Da estratégia ao processo

Padrão da organização: `paineis-gerenciais/padroes` (`PADRAO-PAINEIS.md`).
Este painel segue o perfil **P3 (público)** e é hospedado em **GitHub Pages**.

## O que é

Atividade de sala para grupos de 5: ligar as 26 metas do mapa estratégico do CBMMT aos 25 processos da cadeia de valor, e ver as metas sem processo, os processos sem meta e a matriz de ligações. Demanda: issue #1.

Site: https://paineis-gerenciais.github.io/estrategia-processo/
Repositório: este (público). Botão no menu: repositório `menu`.

## Comandos

```bash
npm ci                      # dependências (só de desenvolvimento)
npm test                    # sintaxe + lógica (testes/logica.test.mjs) + integridade do SDK (obrigatório verde)
npm run test:regras         # regras do Firestore no emulador (precisa de Java)
npm run test:e2e            # jornada completa no navegador, 1366 e 390 px (Playwright com Chromium; local)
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
