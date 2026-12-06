# Da estratégia ao processo

Atividade em grupo: ligar as **26 metas do mapa estratégico** do CBMMT (PECBM-MT 2022–2030) aos **25 processos da cadeia de valor**.

Para cada meta, o grupo marca os processos que contribuem diretamente para ela. No fim, o painel mostra as metas sem processo, os processos (e macroprocessos) sem meta e a matriz com todas as ligações.

- **Site:** https://paineis-gerenciais.github.io/estrategia-processo/
- **Demanda:** [#1](https://github.com/paineis-gerenciais/estrategia-processo/issues/1); v1.1.0: [#4](https://github.com/paineis-gerenciais/estrategia-processo/issues/4); v1.2.0 (painel "Do escopo à avaliação"): [#5](https://github.com/paineis-gerenciais/estrategia-processo/issues/5)
- **Padrão:** `paineis-gerenciais/padroes`. Perfil **P3 (público)**, hospedagem **GitHub Pages**, painel sem build.
- **Estado:** v1.1.1 no ar desde 2026-12-06, com o banco ligado (projeto Firebase `estrategia-processo`): trava de edição, tela do facilitador (com exportar e importar JSON), tela 7 oculta e aba escondida que para de renovar a trava. Conferida no site em 2026-12-06 (gravação, só ver, assumir a edição, facilitador, exportar e apagar).

## As 7 telas

1. **Instrução** e nome do grupo. Com o mesmo nome, o grupo retoma de onde parou.
2. **Cadeia de valor:** 8 macroprocessos e 25 processos.
3. **Mapa estratégico:** 4 perspectivas, 5 objetivos e 26 metas (como o slide 2).
4. **Ligar metas:** clicar numa meta abre a cadeia com os processos marcáveis e o botão **Confirmar**, em qualquer ordem e com progresso. ✓ = confirmada sem processo; ✓✓ = confirmada com processo.
5. **Metas sem processo**, em destaque no mapa.
6. **Processos sem meta**, em destaque na cadeia (e macroprocessos sem nenhum processo ligado).
7. **Ligações:** matriz metas × processos. **Oculta desde a v1.1.0**; para mostrar, troque `mostrarLigacoes: false` por `true` no `config.js`.

## Um grupo em vários computadores

O primeiro computador a abrir um grupo edita. Os outros veem as mesmas telas, com as mudanças em tempo real, mas não alteram.
Se quem edita trocar de grupo, ou ficar 1 minuto sem dar sinal (página fechada, sem internet), quem está vendo assume sozinho.
Uma aba escondida (outra aba ou janela na frente) por mais de 5 minutos deixa de dar sinal: se houver outro computador vendo, ele assume.

## Tela do facilitador

Botão **Facilitador**, no alto. Mostra todos os grupos com metas confirmadas, ligações, última gravação e quem está em uso agora.
Dá para abrir as telas e os resultados de cada grupo (só ver) e apagar um grupo de vez, digitando o nome para confirmar. Não tem senha (risco aceito na issue #4).
**Exportar JSON** baixa uma cópia de todos os grupos; **Importar JSON** devolve uma cópia ao banco (cria os que faltam e substitui os que existem, menos os em uso agora).

## Segundo painel: "Do escopo à avaliação"

Na subpasta `escopo-avaliacao/` (https://paineis-gerenciais.github.io/estrategia-processo/escopo-avaliacao/), demanda [#5](https://github.com/paineis-gerenciais/estrategia-processo/issues/5).

- **Grupos:** introdução e nome do grupo → **parte 1** (escopo resumido, cronograma resumido e principais riscos, com **Concluído** no canto inferior esquerdo) → espera pelo sorteio → instrução da parte 2 → **parte 2**, com a proposta do outro grupo ao lado (o que está ambíguo no escopo, se o cronograma é factível e que risco não foi identificado). Depois de concluída, cada parte fica travada.
- **Facilitador** (link "Sou o facilitador" na introdução): andamento em tempo real, **Sortear** (ninguém avalia a própria proposta e cada proposta tem um avaliador só; depois do primeiro sorteio, só os atrasados, a partir de 2), cada dupla lado a lado, **Exportar PDF** e **Nova rodada**.
- Mesmo Firebase e mesmo `config.js` do painel principal, com coleções próprias (`escopo` e `escopoRodadas`).

## Arquivos

| Arquivo | O que é |
|---|---|
| `index.html`, `css/`, `js/` | O painel (HTML, CSS e JavaScript, sem build) |
| `js/dados.js` | Metas e processos. **Para mudar a atividade, edite só este arquivo.** |
| `config.js` | Configuração do Firebase (`firebase: null` = modo demonstração) e `mostrarLigacoes` (tela 7). Modelo em `config.exemplo.js` |
| `firestore.rules` | Regras de segurança do banco |
| `logo-esquerda.png`, `logo-direita.png` | Logos do cabeçalho: CBMMT e FDC (as mesmas do `cadeia-valor`) |
| `favicon.svg`, `favicon-32.png` | Ícone dos Painéis Gerenciais (do `padroes`) |
| `vendor/firebase/13.0.0/` | SDK do Firebase servido pelo próprio site (origem em `ORIGEM.json`) |
| `escopo-avaliacao/` | Painel "Do escopo à avaliação" (usa `../css/estilo.css`, `../config.js`, `../vendor/` e as logos da raiz) |
| `testes/` | Testes (ver `CLAUDE.md`) |

Fontes dos dados: slide 2 (PECBM-MT 2022–2030, assinado em 29/05/2023, seção 5) e slide 3 (imagem da cadeia de valor CBM/MT) da apresentação da atividade.

## Rodar no computador

```bash
npm ci
npm test               # sintaxe, regras da atividade e SDK
npm run build          # gera dist/, o que vai ao ar
python3 -m http.server # e abra http://localhost:8000
```
