# Changelog

Formato: [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/). Versões: [SemVer](https://semver.org/lang/pt-BR/).

## [Não publicado]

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
