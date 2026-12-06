# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões: [SemVer](https://semver.org/lang/pt-BR/).

## [Não publicado]

## [1.1.0] — 2026-12-06

### Adicionado
- Segundo painel, **"Do escopo à avaliação"**, na subpasta `escopo-avaliacao/` (#5). Os grupos escrevem a proposta de um projeto (escopo, cronograma e riscos), o facilitador sorteia e cada grupo avalia a proposta de outro.
- Tela do facilitador (link "Sou o facilitador" na introdução). Mostra o andamento em tempo real, sorteia (e depois só os atrasados), mostra cada dupla, exporta PDF (uma página por proposta) e começa uma nova rodada sem apagar nada.
- Coleções `escopo` e `escopoRodadas` no mesmo Firestore, com regras próprias. O texto trava depois de "Concluído", cada proposta tem um avaliador só e ninguém avalia a própria proposta. Testes no emulador.
- Testes: lógica do sorteio, regras, jornada no navegador (1366 e 390 px, grupos e facilitador em abas) e gravação no emulador.
- Ajustes da revisão de segurança independente: só a rodada em uso fica aberta (grupos de rodadas antigas voltam para a introdução), nome sem caracteres invisíveis e salvamento automático a cada 4 s, para poupar a cota gratuita.

### Alterado
- `npm test`, `test:regras`, `test:e2e` e `test:e2e:firestore` passam a cobrir também o painel novo. A coleção `grupos` e o painel principal não mudam.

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
