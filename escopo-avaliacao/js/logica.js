/* Regras da atividade "Do escopo à avaliação", sem tela e sem banco: funções puras, testadas em testes/escopo-logica.test.mjs.
   Grupo (como o app o usa):
     { nome, parte1: { escopo, cronograma, riscos }, parte1Concluida,
             parte2: { ambiguo, cronograma, risco }, parte2Concluida }
   Par do sorteio: { avaliador, alvo } (ids de grupo). O avaliador preenche a parte 2 sobre a parte 1 do alvo. */
(function (raiz) {
  "use strict";

  var VERSAO_DADOS = 1;
  var MAX_NOME = 60;
  var MAX_TEXTO = 3000; // por campo; as regras do Firestore usam o mesmo limite
  var CAMPOS_PARTE1 = ["escopo", "cronograma", "riscos"];
  var CAMPOS_PARTE2 = ["ambiguo", "cronograma", "risco"];

  // Nome como o grupo digitou, sem espaços sobrando nem caracteres de controle ou invisíveis
  // (as regras do Firestore recusam esses caracteres); "" se vazio.
  function limparNomeGrupo(nome) {
    return String(nome == null ? "" : nome).replace(/\s+/g, " ").replace(/[\p{Cc}\p{Cf}]/gu, "").trim().slice(0, MAX_NOME);
  }

  // Identificador do documento do grupo: "Grupo Três!" e "grupo  tres" dão o mesmo "grupo-tres".
  function idGrupo(nome) {
    return limparNomeGrupo(nome)
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, MAX_NOME)
      .replace(/-+$/g, "");
  }

  // Texto de um campo: sempre string, no máximo MAX_TEXTO caracteres (as quebras de linha ficam).
  function limparTexto(t) {
    return String(t == null ? "" : t).replace(/\r\n?/g, "\n").slice(0, MAX_TEXTO);
  }

  function partesVazias(campos) {
    var o = {};
    campos.forEach(function (c) { o[c] = ""; });
    return o;
  }

  function grupoVazio(nome) {
    return {
      nome: limparNomeGrupo(nome),
      parte1: partesVazias(CAMPOS_PARTE1), parte1Concluida: false,
      parte2: partesVazias(CAMPOS_PARTE2), parte2Concluida: false
    };
  }

  function preenchido(t) { return typeof t === "string" && t.trim().length > 0; }

  // Campos ainda vazios de uma parte (para avisar antes de concluir).
  function camposVazios(grupo, parte) {
    var campos = parte === 1 ? CAMPOS_PARTE1 : CAMPOS_PARTE2;
    var dados = parte === 1 ? grupo.parte1 : grupo.parte2;
    return campos.filter(function (c) { return !preenchido(dados[c]); });
  }

  function lerPartes(origem, campos) {
    var o = partesVazias(campos);
    if (origem && typeof origem === "object") campos.forEach(function (c) { o[c] = limparTexto(origem[c]); });
    return o;
  }

  // Formato gravado no banco (versaoDados 1).
  function serializar(grupo) {
    return {
      nome: limparNomeGrupo(grupo.nome),
      parte1: lerPartes(grupo.parte1, CAMPOS_PARTE1), parte1Concluida: grupo.parte1Concluida === true,
      parte2: lerPartes(grupo.parte2, CAMPOS_PARTE2), parte2Concluida: grupo.parte2Concluida === true,
      versaoDados: VERSAO_DADOS
    };
  }

  // Lê o documento gravado, descartando o que não faz parte da atividade.
  function desserializar(doc, nomeReserva) {
    var g = grupoVazio(doc && typeof doc.nome === "string" && doc.nome ? doc.nome : nomeReserva);
    if (!doc || typeof doc !== "object") return g;
    g.parte1 = lerPartes(doc.parte1, CAMPOS_PARTE1);
    g.parte2 = lerPartes(doc.parte2, CAMPOS_PARTE2);
    g.parte1Concluida = doc.parte1Concluida === true;
    g.parte2Concluida = doc.parte2Concluida === true && g.parte1Concluida;
    return g;
  }

  /* ---------- etapas do grupo ----------
     1 introdução · 2 parte 1 · 3 aguardando o sorteio · 4 instrução da parte 2 · 5 parte 2 */
  // Até onde o grupo pode ir, dado o seu documento e se já tem par.
  function etapaMaxima(grupo, temPar) {
    if (!grupo) return 1;
    if (!grupo.parte1Concluida) return 2;
    if (!temPar) return 3;
    return 5;
  }

  // Onde o grupo cai ao entrar (ou quando o sorteio chega): a parte 2 já começada vai direto para ela.
  function etapaInicial(grupo, temPar) {
    var max = etapaMaxima(grupo, temPar);
    if (max < 5) return max;
    var comecou = grupo.parte2Concluida || CAMPOS_PARTE2.some(function (c) { return preenchido(grupo.parte2[c]); });
    return comecou ? 5 : 4;
  }

  /* ---------- sorteio ---------- */
  // Inteiro aleatório em [0, n). `aleatorio` devolve um número em [0, 1) (Math.random ou, nos testes, uma sequência fixa).
  function inteiro(n, aleatorio) { return Math.min(n - 1, Math.floor(aleatorio() * n)); }

  function embaralhar(lista, aleatorio) {
    var a = lista.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = inteiro(i + 1, aleatorio);
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  // Pares para uma lista de grupos: embaralha e liga cada um ao seguinte, num ciclo.
  // Assim ninguém avalia a própria proposta e cada proposta tem exatamente um avaliador. Precisa de pelo menos 2.
  function sortear(ids, aleatorio) {
    var unicos = ids.filter(function (id, i) { return ids.indexOf(id) === i; });
    if (unicos.length < 2) return [];
    var ordem = embaralhar(unicos, aleatorio || Math.random);
    return ordem.map(function (id, i) { return { avaliador: id, alvo: ordem[(i + 1) % ordem.length] }; });
  }

  // Grupos que entram no próximo sorteio: parte 1 concluída e ainda sem par (nem como avaliador nem como alvo).
  // grupos: { id: grupo }; pares: lista de { avaliador, alvo }.
  function prontosParaSortear(grupos, pares) {
    var comPar = {};
    pares.forEach(function (p) { comPar[p.avaliador] = true; comPar[p.alvo] = true; });
    return Object.keys(grupos).filter(function (id) { return grupos[id].parte1Concluida && !comPar[id]; }).sort();
  }

  // Situação de cada grupo para a tela do facilitador, em ordem de nome.
  function andamento(grupos, pares) {
    var avalia = {}, avaliadoPor = {};
    pares.forEach(function (p) { avalia[p.avaliador] = p.alvo; avaliadoPor[p.alvo] = p.avaliador; });
    return Object.keys(grupos).map(function (id) {
      var g = grupos[id];
      var situacao = g.parte2Concluida ? "parte2-concluida"
        : avalia[id] ? "parte2"
        : g.parte1Concluida ? "aguardando"
        : "parte1";
      return { id: id, nome: g.nome, situacao: situacao, avalia: avalia[id] || null, avaliadoPor: avaliadoPor[id] || null };
    }).sort(function (a, b) { return a.nome.localeCompare(b.nome, "pt-BR", { numeric: true, sensitivity: "base" }); });
  }

  function resumo(grupos, pares) {
    var lista = Object.keys(grupos).map(function (id) { return grupos[id]; });
    return {
      grupos: lista.length,
      parte1: lista.filter(function (g) { return g.parte1Concluida; }).length,
      sorteados: pares.length,
      parte2: lista.filter(function (g) { return g.parte2Concluida; }).length
    };
  }

  // Id de uma rodada: "r" + data/hora em base 36 + sufixo aleatório (minúsculas e números, como as regras pedem).
  function novoIdRodada(agoraMs, aleatorio) {
    var sufixo = "";
    for (var i = 0; i < 6; i++) sufixo += "abcdefghijklmnopqrstuvwxyz0123456789".charAt(inteiro(36, aleatorio || Math.random));
    return "r" + Math.floor(agoraMs).toString(36) + sufixo;
  }

  var api = {
    VERSAO_DADOS: VERSAO_DADOS, MAX_NOME: MAX_NOME, MAX_TEXTO: MAX_TEXTO,
    CAMPOS_PARTE1: CAMPOS_PARTE1, CAMPOS_PARTE2: CAMPOS_PARTE2,
    limparNomeGrupo: limparNomeGrupo, idGrupo: idGrupo, limparTexto: limparTexto,
    grupoVazio: grupoVazio, camposVazios: camposVazios, serializar: serializar, desserializar: desserializar,
    etapaMaxima: etapaMaxima, etapaInicial: etapaInicial,
    embaralhar: embaralhar, sortear: sortear, prontosParaSortear: prontosParaSortear,
    andamento: andamento, resumo: resumo, novoIdRodada: novoIdRodada
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.EA_LOGICA = api;
})(typeof window !== "undefined" ? window : globalThis);
