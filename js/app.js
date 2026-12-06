/* Fluxo da atividade: etapas, grupo, ligação de metas e resultados. */
(function (raiz) {
  "use strict";

  var D = raiz.EP_DADOS, L = raiz.EP_LOGICA, T = raiz.EP_TELAS, A = raiz.EP_ARMAZENAMENTO;
  var $ = function (id) { return document.getElementById(id); };

  var ETAPAS = [
    { n: 1, nome: "Instrução" },
    { n: 2, nome: "Cadeia de valor" },
    { n: 3, nome: "Mapa estratégico" },
    { n: 4, nome: "Ligar metas" },
    { n: 5, nome: "Metas sem processo" },
    { n: 6, nome: "Processos sem meta" },
    { n: 7, nome: "Ligações" }
  ];
  var AVANCAR = { 2: "Ver o mapa estratégico →", 3: "Começar a ligar as metas →", 4: "Ver resultados →", 5: "Processos sem meta →", 6: "Ver todas as ligações →" };
  var CHAVE_SESSAO = "estrategia-processo:grupo-atual";

  var s = { etapa: 1, maxEtapa: 1, grupoId: null, estado: null, metaAberta: null, selecao: [] };

  /* ---------- etapas ---------- */
  function desenharEtapas() {
    var ol = $("etapas");
    ol.textContent = "";
    ETAPAS.forEach(function (e) {
      var liberada = e.n <= s.maxEtapa;
      var atual = e.n === s.etapa;
      ol.appendChild(T.el("li", {}, [T.el("button", {
        type: "button", class: "etapa" + (atual ? " atual" : "") + (liberada && !atual ? " liberada" : ""),
        disabled: !liberada, "aria-current": atual ? "step" : null,
        onclick: function () { irPara(e.n); }
      }, [T.el("span", { class: "etapa-n", text: String(e.n) }), T.el("span", { class: "etapa-nome", text: e.nome })])]));
    });
  }

  function irPara(n, semFoco) {
    if (n < 1 || n > 7 || n > s.maxEtapa) return;
    s.etapa = n;
    document.querySelectorAll(".tela").forEach(function (t) { t.hidden = Number(t.dataset.etapa) !== n; });
    desenharTela(n);
    desenharEtapas();
    var nav = $("navegacao");
    nav.hidden = n === 1;
    $("btn-voltar").hidden = n <= 1;
    $("btn-avancar").hidden = n === 7;
    $("btn-avancar").textContent = AVANCAR[n] || "Avançar →";
    if (!semFoco) {
      raiz.scrollTo({ top: 0 });
      $("conteudo").focus({ preventScroll: true });
    }
  }

  function avancar() {
    if (s.etapa === 4) {
      var p = L.progresso(D, s.estado);
      if (p.pendentes > 0) {
        $("dlg-pendentes-texto").textContent = "Faltam " + p.pendentes + " de " + p.total + " metas. As metas não confirmadas contam como sem processo ligado nos resultados.";
        $("dlg-pendentes").showModal();
        return;
      }
    }
    liberarAte(s.etapa + 1);
    irPara(s.etapa + 1);
  }

  function liberarAte(n) { if (n > s.maxEtapa) s.maxEtapa = Math.min(7, n); }

  /* ---------- telas ---------- */
  function trocar(id, no) { var c = $(id); c.textContent = ""; if (Array.isArray(no)) no.forEach(function (x) { c.appendChild(x); }); else c.appendChild(no); }

  function desenharTela(n) {
    if (n === 2) trocar("cadeia-ver", T.cadeia(D, { modo: "ver" }));
    if (n === 3) trocar("mapa-ver", T.mapa(D, { modo: "ver" }));
    if (n === 4) desenharLigacao();
    if (n === 5) {
      var semP = L.metasSemProcesso(D, s.estado);
      trocar("resumo-metas", T.resumo([
        { valor: semP.length, rotulo: semP.length === 1 ? "meta sem processo ligado" : "metas sem processo ligado", alerta: semP.length > 0 },
        { valor: 26 - semP.length, rotulo: "metas com ao menos um processo" }
      ]));
      trocar("mapa-destaque", T.mapa(D, { modo: "destacar", semProcesso: semP, contagem: function (m) { return L.processosDaMeta(s.estado, m).length; } }));
    }
    if (n === 6) {
      var semM = L.processosSemMeta(D, s.estado);
      var macros = L.macroprocessosSemMeta(D, s.estado);
      trocar("resumo-processos", T.resumo([
        { valor: semM.length, rotulo: semM.length === 1 ? "processo sem meta ligada" : "processos sem meta ligada", alerta: semM.length > 0 },
        { valor: macros.length, rotulo: macros.length === 1 ? "macroprocesso sem nenhum processo ligado" : "macroprocessos sem nenhum processo ligado", alerta: macros.length > 0 },
        { valor: 25 - semM.length, rotulo: "processos com ao menos uma meta" }
      ]));
      trocar("cadeia-destaque", T.cadeia(D, { modo: "destacar", semMeta: semM, macrosSemMeta: macros, contagem: function (p) { return L.metasDoProcesso(s.estado, p).length; } }));
    }
    if (n === 7) {
      trocar("resumo-matriz", T.resumo([
        { valor: L.totalLigacoes(s.estado), rotulo: "ligações entre metas e processos" },
        { valor: L.metasSemProcesso(D, s.estado).length, rotulo: "metas sem processo", alerta: L.metasSemProcesso(D, s.estado).length > 0 },
        { valor: L.processosSemMeta(D, s.estado).length, rotulo: "processos sem meta", alerta: L.processosSemMeta(D, s.estado).length > 0 }
      ]));
      trocar("matriz", T.matriz(D, s.estado));
    }
  }

  function desenharLigacao() {
    var p = L.progresso(D, s.estado);
    $("progresso-texto").textContent = p.confirmadas + " de " + p.total + " metas confirmadas";
    $("progresso-barra").style.width = Math.round(100 * p.confirmadas / p.total) + "%";
    trocar("mapa-ligar", T.mapa(D, { modo: "ligar", estado: s.estado, aoClicar: abrirMeta }));
  }

  /* ---------- diálogo de ligação ---------- */
  function abrirMeta(metaId) {
    var meta = L.listarMetas(D).find(function (m) { return m.id === metaId; });
    var objetivo = null;
    D.mapa.perspectivas.forEach(function (p) { p.objetivos.forEach(function (o) { if (o.id === meta.objetivo) objetivo = p.nome + " · " + o.nome; }); });
    s.metaAberta = metaId;
    s.selecao = L.processosDaMeta(s.estado, metaId);
    $("dlg-ligar-objetivo").textContent = objetivo;
    $("dlg-ligar-titulo").textContent = "Meta " + meta.id + " · " + meta.texto;
    desenharSelecao();
    $("dlg-ligar").showModal();
    $("dlg-ligar").querySelector(".dlg-corpo").scrollTop = 0;
  }

  function desenharSelecao(focarId) {
    trocar("cadeia-selecionar", T.cadeia(D, { modo: "selecionar", selecionados: s.selecao, aoAlternar: alternar }));
    var n = s.selecao.length;
    $("dlg-contagem").textContent = n === 0 ? "Nenhum processo marcado" : n === 1 ? "1 processo marcado" : n + " processos marcados";
    $("btn-limpar").hidden = n === 0;
    if (focarId) {
      var b = $("cadeia-selecionar").querySelector('[data-processo="' + focarId + '"]');
      if (b) b.focus();
    }
  }

  function alternar(id) {
    var i = s.selecao.indexOf(id);
    if (i === -1) s.selecao.push(id); else s.selecao.splice(i, 1);
    desenharSelecao(id);
  }

  function confirmar() {
    var metaId = s.metaAberta;
    s.estado = L.confirmarMeta(D, s.estado, metaId, s.selecao);
    $("dlg-ligar").close();
    s.metaAberta = null;
    desenharLigacao();
    var b = $("mapa-ligar").querySelector('[data-meta="' + metaId + '"]');
    if (b) b.focus();
    salvar();
  }

  function salvar() {
    var aviso = $("salvamento");
    aviso.className = "salvamento";
    aviso.textContent = "Salvando…";
    A.salvar(s.grupoId, L.serializar(D, s.estado)).then(function (r) {
      aviso.className = "salvamento" + (r.aviso ? " erro" : " ok");
      aviso.textContent = r.aviso || (r.onde === "banco" ? "Salvo" : "Salvo neste navegador");
    });
  }

  /* ---------- grupo ---------- */
  function entrar(nome) {
    var limpo = L.limparNomeGrupo(nome);
    var id = L.idGrupo(limpo);
    var erro = $("erro-grupo");
    if (!id) { erro.textContent = "Digite o nome do grupo (letras ou números)."; $("nome-grupo").focus(); return; }
    erro.textContent = "";
    var btn = $("btn-comecar");
    btn.disabled = true;
    btn.textContent = "Abrindo…";
    A.carregar(id).then(function (r) {
      btn.disabled = false;
      btn.textContent = "Começar";
      s.grupoId = id;
      s.estado = r.doc ? L.desserializar(D, r.doc, limpo) : L.estadoVazio(limpo);
      try { raiz.sessionStorage.setItem(CHAVE_SESSAO, limpo); } catch (e) { /* sem sessão */ }
      var p = L.progresso(D, s.estado);
      s.maxEtapa = p.pendentes === 0 ? 7 : p.confirmadas > 0 ? 4 : 2;
      mostrarGrupo();
      var aviso = $("salvamento");
      aviso.className = "salvamento" + (r.aviso ? " erro" : "");
      aviso.textContent = r.aviso || (r.doc ? "Respostas do grupo carregadas (" + p.confirmadas + " de " + p.total + " metas)" : "");
      irPara(p.confirmadas > 0 ? 4 : 2);
    });
  }

  function mostrarGrupo() {
    var chip = $("grupo-atual");
    chip.hidden = !s.estado;
    chip.textContent = s.estado ? "Grupo: " + s.estado.nome : "";
    $("btn-trocar").hidden = !s.estado;
  }

  function trocarGrupo() {
    s.grupoId = null; s.estado = null; s.maxEtapa = 1;
    try { raiz.sessionStorage.removeItem(CHAVE_SESSAO); } catch (e) { /* sem sessão */ }
    $("salvamento").textContent = "";
    $("nome-grupo").value = "";
    mostrarGrupo();
    irPara(1);
    $("nome-grupo").focus();
  }

  /* ---------- início ---------- */
  function iniciar() {
    var modo = $("modo");
    if (A.modo() === "firestore") { modo.textContent = "Respostas salvas no banco"; modo.classList.add("ok"); }
    else { modo.textContent = "Modo demonstração: salva só neste navegador"; modo.classList.add("demo"); }

    $("form-grupo").addEventListener("submit", function (ev) { ev.preventDefault(); entrar($("nome-grupo").value); });
    $("btn-trocar").addEventListener("click", trocarGrupo);
    $("btn-voltar").addEventListener("click", function () { irPara(s.etapa - 1); });
    $("btn-avancar").addEventListener("click", avancar);
    $("btn-confirmar").addEventListener("click", confirmar);
    $("btn-cancelar").addEventListener("click", function () { $("dlg-ligar").close(); });
    $("btn-limpar").addEventListener("click", function () { s.selecao = []; desenharSelecao(); });
    $("dlg-ligar").addEventListener("close", function () {
      if (s.metaAberta) { var b = $("mapa-ligar").querySelector('[data-meta="' + s.metaAberta + '"]'); s.metaAberta = null; if (b) b.focus(); }
    });
    $("btn-continuar-ligando").addEventListener("click", function () { $("dlg-pendentes").close(); });
    $("btn-ver-assim").addEventListener("click", function () { $("dlg-pendentes").close(); liberarAte(5); irPara(5); });

    var anterior = null;
    try { anterior = raiz.sessionStorage.getItem(CHAVE_SESSAO); } catch (e) { /* sem sessão */ }
    irPara(1, true);
    if (anterior) { $("nome-grupo").value = anterior; entrar(anterior); }
  }

  iniciar();
})(window);
