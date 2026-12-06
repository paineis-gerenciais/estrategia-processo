# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões: [SemVer](https://semver.org/lang/pt-BR/).

## [Não publicado]

## [1.2.0] — 2026-12-06

### Adicionado
- Segundo painel, **"Do escopo à avaliação"**, na subpasta `escopo-avaliacao/` (#5). Os grupos escrevem a proposta de um projeto (escopo, cronograma e riscos), o facilitador sorteia e cada grupo avalia a proposta de outro.
- Tela do facilitador (link "Sou o facilitador" na introdução). Mostra o andamento em tempo real, sorteia (e depois só os atrasados), mostra cada dupla, exporta PDF (uma página por proposta) e começa uma nova rodada sem apagar nada.
- Coleções `escopo` e `escopoRodadas` no mesmo Firestore, com regras próprias. O texto trava depois de "Concluído", cada proposta tem um avaliador só e ninguém avalia a própria proposta. Testes no emulador.
- Testes: lógica do sorteio, regras, jornada no navegador (1366 e 390 px, grupos e facilitador em abas) e gravação no emulador.
- Ajustes da revisão de segurança independente: só a rodada em uso fica aberta (grupos de rodadas antigas voltam para a introdução), nome sem caracteres invisíveis e salvamento automático a cada 4 s, para poupar a cota gratuita.

### Alterado
- `npm test`, `test:regras`, `test:e2e` e `test:e2e:firestore` passam a cobrir também o painel novo. A coleção `grupos` e o painel principal não mudam.

## [1.1.1] — 2026-12-06

### Alterado
- Aba escondida há mais de 5 minutos para de renovar a trava, para não gastar a cota gratuita do Firebase com abas esquecidas. Ao voltar, a aba renova na hora: se ninguém assumiu, continua editando e relê o banco; se outro computador assumiu, fica só vendo, com aviso. Ajustável por `EP_CONFIG.pararOcultoSegundos` (#4).

## [1.1.0] — 2026-12-06

### Adicionado
- Trava de edição: o primeiro computador a abrir um grupo edita; os outros só veem, com as mudanças em tempo real. Se quem edita ficar 1 minuto sem dar sinal (página fechada, sem internet) ou trocar de grupo, quem está vendo assume sozinho, com o aviso "Agora você pode editar". A trava vale só na tela, risco aceito na issue #4. Coleção nova `travas` no Firestore (#4).
- Tela do facilitador (botão "Facilitador" no alto, sem senha): lista dos grupos com metas confirmadas (x/26), ligações, última gravação e "em uso agora"; abrir as telas e os resultados de cada grupo só para ver; apagar um grupo de vez, digitando o nome para confirmar (#4).
- Cópia de segurança na tela do facilitador: **Exportar JSON** baixa todos os grupos num arquivo; **Importar JSON** confere o arquivo, mostra o que vai ser criado ou substituído e grava tudo de uma vez. Grupos em uso agora ficam de fora; grupo que já existe mantém o nome gravado (#4).

### Alterado
- Tela 4 (ligar metas): sai o "a fazer" e o número de processos dos botões. Meta confirmada sem processo mostra ✓; confirmada com processo, ✓✓ (#4).
- "Ver resultados" vai direto à tela 5, sem o aviso de metas pendentes (#4).
- Tela 7 (Ligações, matriz) oculta para todos, grupos e facilitador: a tela 6 passa a ser a última. Chave `mostrarLigacoes` no `config.js` (`true` mostra de novo) (#4).
- Regras do Firestore: a coleção `grupos` passa a permitir listar e apagar (tela do facilitador); `travas` só aceita `{ sessao, renovadaEm }` com data do servidor; listas limitadas a 200 documentos por leitura (#4).
- Importar confere de novo, na hora de gravar, quem está em uso; exportar avisa quando a cópia chega ao limite de 200 grupos (#4).
- Grupo apagado pelo facilitador não é recriado por uma gravação que ainda estava a caminho (#4).

## [1.0.1] — 2026-12-06

### Alterado
- Banco ligado: as respostas dos grupos passam a ser salvas no Firestore do projeto `estrategia-processo` (antes, modo demonstração).

## [1.0.0] — 2026-12-06

### Adicionado
- Atividade "Da estratégia ao processo" em 7 telas: instrução e nome do grupo, cadeia de valor, mapa estratégico, ligação de cada meta aos processos (diálogo com a cadeia e botão Confirmar), metas sem processo, processos sem meta e matriz de ligações (#1).
- Respostas por grupo no Firestore (coleção `grupos`), com modo demonstração no navegador enquanto o Firebase não é configurado.
- Regras do Firestore sem login, limitadas ao formato da atividade, com testes no emulador.
- Logos do CBMMT e da FDC no cabeçalho e ícone dos Painéis Gerenciais na aba.
- Testes: lógica da atividade, integridade do SDK, jornada no navegador (1366 e 390 px) e gravação no emulador.
- Workflows de testes, publicação no GitHub Pages e publicação das regras.
