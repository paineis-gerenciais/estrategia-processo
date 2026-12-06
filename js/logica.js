/* Regras da atividade, sem tela e sem banco: funções puras, testadas em testes/logica.test.mjs.
   Estado de um grupo: { nome, ligacoes: { M1: ["P01", ...] }, confirmadas: ["M1", ...] }. */
(function (raiz) {
  "use strict";

  var VERSAO_DADOS = 1;
  var MAX_NOME = 60;

  function listarMetas(dados) {
    var metas = [];
    dados.mapa.perspectivas.forEach(function (p) {
      p.objetivos.forEach(function (o) {
        o.metas.forEach(function (m) { metas.push({ id: m.id, texto: m.texto, objetivo: o.id, perspectiva: p.id }); });
      });
    });
    return metas;
  }

  function listarProcessos(dados) {
    var processos = [];
    dados.cadeia.macroprocessos.forEach(function (mp) {
      mp.processos.forEach(function (p) { processos.push({ id: p.id, nome: p.nome, macroprocesso: mp.id }); });
    });
    return processos;
  }

  // Nome como o grupo digitou, sem espaços sobrando; "" se vazio.
  function limparNomeGrupo(nome) {
    return String(nome == null ? "" : nome).replace(/\s+/g, " ").trim().slice(0, MAX_NOME);
  }

  // Identificador do documento do grupo: "Grupo Três!" e "grupo  tres" dão o mesmo "grupo-tres".
  function idGrupo(nome) {
    return limparNomeGrupo(nome)
      .normalize("NFD").replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, MAX_NOME);
  }

  function estadoVazio(nome) {
    return { nome: limparNomeGrupo(nome), ligacoes: {}, confirmadas: [] };
  }

  function processosDaMeta(estado, metaId) {
    return (estado.ligacoes[metaId] || []).slice();
  }

  function estaConfirmada(estado, metaId) {
    return estado.confirmadas.indexOf(metaId) !== -1;
  }

  // Grava a escolha de uma meta (0 ou mais processos) e a marca como confirmada. Devolve um estado novo.
  function confirmarMeta(dados, estado, metaId, processosIds) {
    var validos = listarProcessos(dados).map(function (p) { return p.id; });
    var escolhidos = validos.filter(function (id) { return processosIds.indexOf(id) !== -1; });
    var ligacoes = {};
    Object.keys(estado.ligacoes).forEach(function (k) { ligacoes[k] = estado.ligacoes[k].slice(); });
    if (escolhidos.length) ligacoes[metaId] = escolhidos; else delete ligacoes[metaId];
    var confirmadas = estado.confirmadas.filter(function (id) { return id !== metaId; });
    confirmadas.push(metaId);
    var ordem = listarMetas(dados).map(function (m) { return m.id; });
    confirmadas.sort(function (a, b) { return ordem.indexOf(a) - ordem.indexOf(b); });
    return { nome: estado.nome, ligacoes: ligacoes, confirmadas: confirmadas };
  }

  function progresso(dados, estado) {
    var total = listarMetas(dados).length;
    return { confirmadas: estado.confirmadas.length, total: total, pendentes: total - estado.confirmadas.length };
  }

  // Metas sem nenhum processo ligado (as pendentes contam como sem ligação).
  function metasSemProcesso(dados, estado) {
    return listarMetas(dados).filter(function (m) { return !(estado.ligacoes[m.id] || []).length; }).map(function (m) { return m.id; });
  }

  function processosSemMeta(dados, estado) {
    var ligados = {};
    Object.keys(estado.ligacoes).forEach(function (m) { estado.ligacoes[m].forEach(function (p) { ligados[p] = true; }); });
    return listarProcessos(dados).filter(function (p) { return !ligados[p.id]; }).map(function (p) { return p.id; });
  }

  // Macroprocessos em que nenhum processo foi ligado a meta alguma.
  function macroprocessosSemMeta(dados, estado) {
    var sem = processosSemMeta(dados, estado);
    return dados.cadeia.macroprocessos.filter(function (mp) {
      return mp.processos.every(function (p) { return sem.indexOf(p.id) !== -1; });
    }).map(function (mp) { return mp.id; });
  }

  function metasDoProcesso(estado, processoId) {
    return Object.keys(estado.ligacoes).filter(function (m) { return estado.ligacoes[m].indexOf(processoId) !== -1; });
  }

  function totalLigacoes(estado) {
    return Object.keys(estado.ligacoes).reduce(function (s, m) { return s + estado.ligacoes[m].length; }, 0);
  }

  // Formato gravado no banco (versaoDados 1): listas simples, que as regras do Firestore conseguem limitar.
  function serializar(dados, estado) {
    var pares = [];
    listarMetas(dados).forEach(function (m) {
      (estado.ligacoes[m.id] || []).forEach(function (p) { pares.push(m.id + ":" + p); });
    });
    return { nome: estado.nome, ligacoes: pares, confirmadas: estado.confirmadas.slice(), versaoDados: VERSAO_DADOS };
  }

  // Lê o documento gravado, descartando o que não existe na atividade (ids desconhecidos, lixo).
  function desserializar(dados, doc, nomeReserva) {
    var estado = estadoVazio(doc && typeof doc.nome === "string" && doc.nome ? doc.nome : nomeReserva);
    if (!doc || typeof doc !== "object") return estado;
    var metas = listarMetas(dados).map(function (m) { return m.id; });
    var processos = listarProcessos(dados).map(function (p) { return p.id; });
    (Array.isArray(doc.ligacoes) ? doc.ligacoes : []).forEach(function (par) {
      if (typeof par !== "string") return;
      var partes = par.split(":");
      if (partes.length !== 2 || metas.indexOf(partes[0]) === -1 || processos.indexOf(partes[1]) === -1) return;
      var lista = estado.ligacoes[partes[0]] || (estado.ligacoes[partes[0]] = []);
      if (lista.indexOf(partes[1]) === -1) lista.push(partes[1]);
    });
    Object.keys(estado.ligacoes).forEach(function (m) {
      estado.ligacoes[m].sort(function (a, b) { return processos.indexOf(a) - processos.indexOf(b); });
    });
    var confirmadas = (Array.isArray(doc.confirmadas) ? doc.confirmadas : []).filter(function (id, i, arr) {
      return metas.indexOf(id) !== -1 && arr.indexOf(id) === i;
    });
    // Meta com ligação é sempre confirmada.
    Object.keys(estado.ligacoes).forEach(function (m) { if (confirmadas.indexOf(m) === -1) confirmadas.push(m); });
    confirmadas.sort(function (a, b) { return metas.indexOf(a) - metas.indexOf(b); });
    estado.confirmadas = confirmadas;
    return estado;
  }

  // Marca da meta na tela 4: "" (não confirmada), "✓" (confirmada sem processo), "✓✓" (confirmada com processo).
  function marcaMeta(estado, metaId) {
    if (!estaConfirmada(estado, metaId)) return "";
    return processosDaMeta(estado, metaId).length ? "✓✓" : "✓";
  }

  // Trava em uso: renovada há menos que a validade, pelo relógio local (só para exibir "em uso" ao facilitador).
  function travaEmUso(trava, agoraMs, validadeMs) {
    return !!(trava && trava.renovadaEmMs != null && agoraMs - trava.renovadaEmMs < validadeMs);
  }

  // Linha da lista do facilitador.
  function resumoGrupo(dados, item, agoraMs, validadeMs) {
    var estado = desserializar(dados, item.doc, item.id);
    var p = progresso(dados, estado);
    return {
      id: item.id, nome: estado.nome, confirmadas: p.confirmadas, total: p.total,
      ligacoes: totalLigacoes(estado), atualizadoEmMs: item.atualizadoEmMs || null,
      emUso: travaEmUso(item.trava, agoraMs, validadeMs)
    };
  }

  // Ordena a lista do facilitador pelo nome, como as pessoas leem ("Grupo 2" antes de "Grupo 10").
  function ordenarResumos(lista) {
    return lista.slice().sort(function (a, b) { return a.nome.localeCompare(b.nome, "pt-BR", { numeric: true, sensitivity: "base" }); });
  }

  var api = {
    VERSAO_DADOS: VERSAO_DADOS, MAX_NOME: MAX_NOME,
    listarMetas: listarMetas, listarProcessos: listarProcessos,
    limparNomeGrupo: limparNomeGrupo, idGrupo: idGrupo, estadoVazio: estadoVazio,
    processosDaMeta: processosDaMeta, estaConfirmada: estaConfirmada, confirmarMeta: confirmarMeta,
    progresso: progresso, metasSemProcesso: metasSemProcesso, processosSemMeta: processosSemMeta,
    macroprocessosSemMeta: macroprocessosSemMeta, metasDoProcesso: metasDoProcesso, totalLigacoes: totalLigacoes,
    serializar: serializar, desserializar: desserializar,
    marcaMeta: marcaMeta, travaEmUso: travaEmUso, resumoGrupo: resumoGrupo, ordenarResumos: ordenarResumos
  };
  if (typeof module === "object" && module.exports) module.exports = api;
  else raiz.EP_LOGICA = api;
})(typeof window !== "undefined" ? window : globalThis);
