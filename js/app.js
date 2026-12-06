/* Fluxo da atividade: etapas, grupo, ligação de metas, resultados, trava de edição e tela do facilitador.

   Trava (v1.1.0, issue #4; só na tela, risco aceito): o primeiro computador a abrir um grupo edita; os outros só veem,
   com as mudanças em tempo real. Quem edita renova a trava a cada poucos segundos; se ela ficar parada além da
   validade (1 min), quem está vendo assume sozinho e recebe o aviso "Agora você pode editar". */
(function (raiz) {
  "use strict";

  var D = raiz.EP_DADOS, L = raiz.EP_LOGICA, T = raiz.EP_TELAS, A = raiz.EP_ARMAZENAMENTO;
  var C = raiz.EP_CONFIG || {};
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
  // EP_CONFIG.mostrarLigacoes: false oculta a tela 7 (matriz) para todos, grupos e facilitador.
  var ULTIMA = C.mostrarLigacoes === false ? 6 : 7;
  ETAPAS = ETAPAS.filter(function (e) { return e.n <= ULTIMA; });
  var AVANCAR = { 2: "Ver o mapa estratégico →", 3: "Começar a ligar as metas →", 4: "Ver resultados →", 5: "Processos sem meta →", 6: "Ver todas as ligações →" };
  var CHAVE_GRUPO = "estrategia-processo:grupo-atual";
  var CHAVE_SESSAO = "estrategia-processo:sessao";
  var VALIDADE_MS = 1000 * (C.travaSegundos || 60);   // trava parada por mais que isso: outro pode assumir
  var RENOVAR_MS = 1000 * (C.renovarSegundos || 15);  // quem edita renova nesse intervalo
  // Aba escondida há mais que isso para de renovar (economiza a cota do Firebase); ao voltar, renova e confere o banco.
  var PARAR_OCULTO_MS = 1000 * (C.pararOcultoSegundos || 300);

  /* papel: "editor" (pode alterar), "leitor" (outro computador edita; só vê e assume se ele sair),
     "facilitador" (abriu o grupo pela tela do facilitador; só vê). */
  var s = { etapa: 1, maxEtapa: 1, grupoId: null, estado: null, metaAberta: null, selecao: [], papel: null, vistoNoBanco: false };
  /* vista: trava que quem só vê está observando e desde quando ela não muda
     (undefined: ainda sem notícia; null: não há trava; { renovadaEmMs, desde }). ultima: último valor recebido da trava. */
  var t = { pararGrupo: null, pararTrava: null, renovar: null, conferir: null, vista: undefined, ultima: undefined, tentando: false };

  function gerarSessao() {
    var letras = "abcdefghijklmnopqrstuvwxyz0123456789", bytes = new Uint8Array(20), id = "";
    raiz.crypto.getRandomValues(bytes);
    for (var i = 0; i < bytes.length; i++) id += letras[bytes[i] % letras.length];
    return id;
  }

  // Uma sessão por aba: recarregar a página mantém a edição; outra aba ou outro computador é outra sessão.
  var SESSAO = (function () {
    try {
      var guardada = raiz.sessionStorage.getItem(CHAVE_SESSAO);
      if (guardada && /^[a-z0-9]{20}$/.test(guardada)) return guardada;
      var nova = gerarSessao();
      raiz.sessionStorage.setItem(CHAVE_SESSAO, nova);
      return nova;
    } catch (e) { return gerarSessao(); }
  })();

  function podeEditar() { return s.papel === "editor"; }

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

  function mostrarSo(secao) {
    document.querySelectorAll(".tela").forEach(function (tela) { tela.hidden = tela !== secao; });
  }

  function irPara(n, semFoco) {
    if (n < 1 || n > ULTIMA || n > s.maxEtapa) return;
    s.etapa = n;
    mostrarSo(document.querySelector('.tela[data-etapa="' + n + '"]'));
    $("etapas").parentNode.hidden = false;
    desenharTela(n);
    desenharEtapas();
    $("navegacao").hidden = n === 1;
    $("btn-voltar").hidden = n <= 1;
    $("btn-avancar").hidden = n === ULTIMA;
    $("btn-avancar").textContent = AVANCAR[n] || "Avançar →";
    if (!semFoco) focarTopo();
  }

  function focarTopo() {
    raiz.scrollTo({ top: 0 });
    $("conteudo").focus({ preventScroll: true });
  }

  function avancar() {
    liberarAte(s.etapa + 1);
    irPara(s.etapa + 1);
  }

  function liberarAte(n) { if (n > s.maxEtapa) s.maxEtapa = Math.min(ULTIMA, n); }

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
    $("ajuda-ligar").textContent = podeEditar()
      ? "Cliquem numa meta para escolher os processos. Dá para reabrir uma meta já confirmada. ✓ = confirmada sem processo · ✓✓ = confirmada com processo."
      : "Só ver: cliquem numa meta para ver os processos escolhidos. ✓ = confirmada sem processo · ✓✓ = confirmada com processo.";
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
    var editar = podeEditar();
    trocar("cadeia-selecionar", T.cadeia(D, { modo: "selecionar", selecionados: s.selecao, aoAlternar: alternar, somenteLer: !editar }));
    var n = s.selecao.length;
    $("dlg-contagem").textContent = n === 0 ? "Nenhum processo marcado" : n === 1 ? "1 processo marcado" : n + " processos marcados";
    $("dlg-ligar-ajuda").textContent = editar
      ? "Marquem os processos da cadeia de valor que contribuem diretamente para esta meta. Pode marcar mais de um, ou nenhum."
      : "Só ver: estes são os processos que o grupo marcou para esta meta.";
    $("btn-limpar").hidden = !editar || n === 0;
    $("btn-confirmar").hidden = !editar;
    $("btn-cancelar").textContent = editar ? "Cancelar" : "Fechar";
    if (focarId) {
      var b = $("cadeia-selecionar").querySelector('[data-processo="' + focarId + '"]');
      if (b) b.focus();
    }
  }

  function alternar(id) {
    if (!podeEditar()) return;
    var i = s.selecao.indexOf(id);
    if (i === -1) s.selecao.push(id); else s.selecao.splice(i, 1);
    desenharSelecao(id);
  }

  function confirmar() {
    if (!podeEditar()) return;
    var metaId = s.metaAberta;
    s.estado = L.confirmarMeta(D, s.estado, metaId, s.selecao);
    $("dlg-ligar").close();
    s.metaAberta = null;
    desenharLigacao();
    var b = $("mapa-ligar").querySelector('[data-meta="' + metaId + '"]');
    if (b) b.focus();
    salvar();
  }

  function avisar(texto, tipo) {
    var aviso = $("salvamento");
    aviso.className = "salvamento" + (tipo ? " " + tipo : "");
    aviso.textContent = texto || "";
  }

  function salvar() {
    var id = s.grupoId;
    avisar("Salvando…");
    A.salvar(id, L.serializar(D, s.estado), SESSAO, s.vistoNoBanco).then(function (r) {
      if (s.grupoId !== id) return;
      if (r.apagado) { grupoApagado(); return; }
      if (r.travado) { perderEdicao(); return; }
      if (r.onde === "banco") s.vistoNoBanco = true;
      s.salvoNoBanco = r.onde === "banco" || A.modo() !== "firestore";
      avisar(r.aviso || (r.onde === "banco" ? "Salvo" : "Salvo neste navegador"), r.aviso ? "erro" : "ok");
    });
  }

  /* ---------- trava e tempo real ---------- */
  function pararTudo() {
    if (t.pararGrupo) t.pararGrupo();
    if (t.pararTrava) t.pararTrava();
    clearInterval(t.renovar);
    clearInterval(t.conferir);
    t.pararGrupo = t.pararTrava = t.renovar = t.conferir = t.renovando = null;
    t.vista = t.ultima = undefined;
    t.pausada = false;
  }

  // Faixa acima do conteúdo: quem só vê sabe por quê.
  function mostrarFaixa() {
    var faixa = $("aviso-leitura");
    var voltar = $("btn-voltar-facilitador");
    faixa.className = "aviso-leitura";
    if (s.papel === "leitor") {
      $("aviso-leitura-texto").textContent = "Outro computador está editando este grupo. Aqui vocês podem ver, mas não alterar. Se ele sair, este computador assume a edição sozinho.";
      faixa.hidden = false; voltar.hidden = true;
    } else if (s.papel === "facilitador") {
      $("aviso-leitura-texto").textContent = "Facilitador: vendo o grupo " + s.estado.nome + " (só ver).";
      faixa.hidden = false; voltar.hidden = false;
      faixa.classList.add("facilitador");
    } else {
      faixa.hidden = true; voltar.hidden = true;
    }
  }

  // Mudança gravada por outro computador: redesenha a tela atual.
  function aoMudarGrupo(r) {
    if (!r.existe) {
      if (s.vistoNoBanco) grupoApagado();
      return;
    }
    s.vistoNoBanco = true;
    // Quem edita não aplica o que vem do banco (pode ser uma gravação anterior ainda chegando).
    if (podeEditar() || r.local) return;
    s.estado = L.desserializar(D, r.doc, s.estado.nome);
    mostrarGrupo();
    if ($("tela-facilitador").hidden && s.etapa >= 2) desenharTela(s.etapa);
    if (s.metaAberta) { s.selecao = L.processosDaMeta(s.estado, s.metaAberta); desenharSelecao(); }
  }

  function grupoApagado() {
    var nome = s.estado ? s.estado.nome : "";
    var eraFacilitador = s.papel === "facilitador";
    sairDoGrupo();
    if (eraFacilitador) { abrirFacilitador(); return; }
    irPara(1);
    avisar("O grupo " + nome + " foi apagado pelo facilitador.", "erro");
  }

  function virarEditor(assumiu) {
    s.papel = "editor";
    clearInterval(t.conferir); t.conferir = null; t.vista = undefined;
    clearInterval(t.renovar);
    t.renovar = setInterval(renovar, RENOVAR_MS);
    mostrarFaixa();
    if (s.etapa === 4) desenharLigacao();
    if (s.metaAberta) desenharSelecao();
    if (assumiu) avisar("Agora você pode editar: o outro computador saiu do grupo.", "ok destaque");
  }

  function escondidaHaMuito() {
    return document.hidden && t.ocultaDesde != null && Date.now() - t.ocultaDesde >= PARAR_OCULTO_MS;
  }

  function renovar() {
    if (s.papel !== "editor") return;
    if (escondidaHaMuito()) { t.pausada = true; return; }
    var id = s.grupoId;
    t.renovando = A.renovarTrava(id, SESSAO).then(function (r) { if (!r.ok && s.grupoId === id) perderEdicao(); }, function () { /* sem rede: tenta de novo */ });
  }

  // A aba voltou a ficar visível: renova na hora. Se a renovação estava parada, outro computador pode ter
  // assumido e gravado nesse meio-tempo; quem continua editando relê o banco para não apagar o que foi feito.
  function voltouAVer() {
    var estavaPausada = t.pausada;
    t.pausada = false;
    t.ocultaDesde = null;
    if (s.papel !== "editor") return;
    var id = s.grupoId;
    t.renovando = A.renovarTrava(id, SESSAO).then(function (r) {
      if (s.grupoId !== id || s.papel !== "editor") return;
      if (!r.ok) { perderEdicao(); return; }
      if (!estavaPausada || !s.salvoNoBanco || A.modo() !== "firestore") return;
      return A.carregar(id).then(function (c) {
        if (s.grupoId !== id || s.papel !== "editor" || c.origem !== "banco" || !c.doc) return;
        var doBanco = L.desserializar(D, c.doc, s.estado.nome);
        if (JSON.stringify(L.serializar(D, doBanco)) === JSON.stringify(L.serializar(D, s.estado))) return;
        s.estado = doBanco;
        mostrarGrupo();
        if ($("tela-facilitador").hidden && s.etapa >= 2) desenharTela(s.etapa);
        if (s.metaAberta) { s.selecao = L.processosDaMeta(s.estado, s.metaAberta); desenharSelecao(); }
        avisar("Respostas atualizadas com o que foi gravado enquanto esta aba estava escondida.", "ok destaque");
      });
    }, function () { /* sem rede: o relógio tenta de novo */ });
  }

  function virarLeitor() {
    s.papel = "leitor";
    clearInterval(t.renovar); t.renovar = null;
    var u = t.ultima;
    t.vista = u === undefined || u === null ? u : { renovadaEmMs: u.renovadaEmMs, desde: Date.now() };
    s.maxEtapa = ULTIMA;
    clearInterval(t.conferir);
    t.conferir = setInterval(conferirTrava, Math.min(1000, RENOVAR_MS));
    mostrarFaixa();
    desenharEtapas();
    if (s.etapa === 4) desenharLigacao();
    if (s.metaAberta) desenharSelecao();
  }

  function perderEdicao() {
    if (s.papel !== "editor") return;
    virarLeitor();
    avisar("Outro computador assumiu a edição deste grupo. Agora aqui só dá para ver.", "erro");
  }

  // Quem só vê: assume se a trava sumiu ou ficou parada por toda a validade (sem depender do relógio do computador).
  function conferirTrava() {
    if (s.papel !== "leitor" || t.tentando) return;
    var v = t.vista;
    var livre = v === null || (v && Date.now() - v.desde >= VALIDADE_MS);
    if (!livre) return;
    var id = s.grupoId;
    t.tentando = true;
    A.adquirirTrava(id, SESSAO, v ? { vistaMs: v.renovadaEmMs } : {}).then(function (r) {
      t.tentando = false;
      if (s.grupoId !== id || s.papel !== "leitor") return;
      if (r.ok) { virarEditor(true); return; }
      // Outro computador pegou ou renovou agora: recomeça a contar a partir da trava atual.
      if (t.vista === v) t.vista = { renovadaEmMs: r.renovadaEmMs, desde: Date.now() };
    }, function () { t.tentando = false; });
  }

  function aoMudarTrava(trava) {
    t.ultima = trava;
    if (s.papel === "editor") {
      if (trava && trava.sessao !== SESSAO) perderEdicao();
      return;
    }
    if (s.papel !== "leitor") return;
    if (!trava) { t.vista = null; return; }
    if (trava.sessao === SESSAO) { virarEditor(true); return; }
    if (!t.vista || t.vista.renovadaEmMs !== trava.renovadaEmMs) t.vista = { renovadaEmMs: trava.renovadaEmMs, desde: Date.now() };
  }

  function observar(id) {
    t.pararGrupo = A.observarGrupo(id, aoMudarGrupo);
    if (s.papel !== "facilitador") {
      t.pararTrava = A.observarTrava(id, aoMudarTrava);
    }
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
    Promise.all([
      A.carregar(id),
      // Trava esquecida há muito tempo (bem mais que a validade) é assumida já na entrada.
      A.adquirirTrava(id, SESSAO, { idadeMaxMs: 5 * VALIDADE_MS }).catch(function () { return { ok: true, semRede: true }; })
    ]).then(function (r) {
      var carga = r[0], trava = r[1];
      btn.disabled = false;
      btn.textContent = "Começar";
      if (s.grupoId && s.grupoId !== id && s.papel === "editor") {
        var anteriorId = s.grupoId;
        (t.renovando || Promise.resolve()).then(function () { A.liberarTrava(anteriorId, SESSAO); });
      }
      pararTudo();
      s.grupoId = id;
      s.vistoNoBanco = carga.origem === "banco";
      s.salvoNoBanco = carga.origem !== "local";
      s.estado = carga.doc ? L.desserializar(D, carga.doc, limpo) : L.estadoVazio(limpo);
      try { raiz.sessionStorage.setItem(CHAVE_GRUPO, limpo); } catch (e) { /* sem sessão */ }
      var p = L.progresso(D, s.estado);
      s.maxEtapa = p.pendentes === 0 ? ULTIMA : p.confirmadas > 0 ? 4 : 2;
      s.papel = trava.ok ? "editor" : "leitor";
      mostrarGrupo();
      observar(id);
      if (trava.ok) virarEditor(false); else virarLeitor();
      avisar(carga.aviso || (carga.doc ? "Respostas do grupo carregadas (" + p.confirmadas + " de " + p.total + " metas)" : ""), carga.aviso ? "erro" : "");
      irPara(p.confirmadas > 0 ? 4 : 2);
    });
  }

  function mostrarGrupo() {
    var chip = $("grupo-atual");
    chip.hidden = !s.estado;
    chip.textContent = s.estado ? "Grupo: " + s.estado.nome + (s.papel && s.papel !== "editor" ? " · só ver" : "") : "";
    $("btn-trocar").hidden = !s.estado || s.papel === "facilitador";
  }

  // Sai do grupo atual: solta a trava (outro computador assume na hora) e para de observar.
  function sairDoGrupo() {
    if (s.grupoId && s.papel === "editor") {
      // Depois de uma renovação em andamento, para ela não recriar a trava já solta.
      var id = s.grupoId;
      (t.renovando || Promise.resolve()).then(function () { A.liberarTrava(id, SESSAO); });
    }
    pararTudo();
    if ($("dlg-ligar").open) { s.metaAberta = null; $("dlg-ligar").close(); }
    s.grupoId = null; s.estado = null; s.maxEtapa = 1; s.papel = null; s.vistoNoBanco = false;
    try { raiz.sessionStorage.removeItem(CHAVE_GRUPO); } catch (e) { /* sem sessão */ }
    avisar("");
    $("nome-grupo").value = "";
    mostrarGrupo();
    mostrarFaixa();
  }

  function trocarGrupo() {
    sairDoGrupo();
    irPara(1);
    $("nome-grupo").focus();
  }

  /* ---------- facilitador ---------- */
  var f = { grupos: [], apagando: null };

  function abrirFacilitador() {
    if (s.grupoId) sairDoGrupo();
    mostrarSo($("tela-facilitador"));
    $("etapas").parentNode.hidden = true;
    $("navegacao").hidden = true;
    $("facilitador-ajuda").textContent = A.modo() === "firestore"
      ? "Acompanhe o andamento, abra as telas de cada grupo (só ver) e apague grupos de teste."
      : "Modo demonstração: aparecem só os grupos salvos neste navegador.";
    focarTopo();
    atualizarLista();
  }

  function atualizarLista(mensagem) {
    var status = $("facilitador-status");
    status.className = "salvamento";
    status.textContent = "Carregando os grupos…";
    A.listar().then(function (itens) {
      var agora = Date.now();
      f.grupos = L.ordenarResumos(itens.map(function (i) { return L.resumoGrupo(D, i, agora, VALIDADE_MS); }));
      f.docs = {};
      itens.forEach(function (i) { f.docs[i.id] = i.doc; });
      trocar("lista-grupos", T.listaGrupos(f.grupos, { abrir: function (id) { verGrupo(id, 4); }, resultados: function (id) { verGrupo(id, 5); }, apagar: pedirApagar }));
      var emUso = f.grupos.filter(function (g) { return g.emUso; }).length;
      var cheio = A.modo() === "firestore" && itens.length >= A.LIMITE_LISTA ? " (mostrando só os " + A.LIMITE_LISTA + " primeiros)" : "";
      status.textContent = (typeof mensagem === "string" ? mensagem + " " : "") + f.grupos.length + (f.grupos.length === 1 ? " grupo" : " grupos") + cheio + (emUso ? " · " + emUso + " em uso agora" : "") + " · atualizado às " + T.dataHora(agora).slice(6);
    }, function () {
      status.className = "salvamento erro";
      status.textContent = "Não foi possível ler os grupos. Confira a internet e clique em Atualizar.";
    });
  }

  // Abre as telas de um grupo só para ver, com as mudanças em tempo real.
  function verGrupo(id, etapa) {
    var g = f.grupos.find(function (x) { return x.id === id; });
    s.grupoId = id;
    s.papel = "facilitador";
    s.vistoNoBanco = A.modo() === "firestore";
    s.estado = L.desserializar(D, f.docs[id], g ? g.nome : id);
    s.maxEtapa = ULTIMA;
    mostrarGrupo();
    mostrarFaixa();
    observar(id);
    irPara(etapa);
  }

  function pedirApagar(id, nome, emUso) {
    f.apagando = { id: id, nome: nome };
    $("dlg-apagar-texto").textContent = "As respostas do grupo " + nome + " saem do banco e não dá para desfazer.";
    $("dlg-apagar-uso").hidden = !emUso;
    $("confirmar-nome").value = "";
    $("erro-apagar").textContent = "";
    $("btn-apagar-confirmar").disabled = true;
    $("dlg-apagar").showModal();
    $("confirmar-nome").focus();
  }

  function nomeConfere() {
    return !!f.apagando && L.idGrupo($("confirmar-nome").value) === L.idGrupo(f.apagando.nome);
  }

  function apagarConfirmado(ev) {
    ev.preventDefault();
    if (!nomeConfere()) { $("erro-apagar").textContent = "O nome digitado não confere."; return; }
    var alvo = f.apagando;
    var btn = $("btn-apagar-confirmar");
    btn.disabled = true;
    btn.textContent = "Apagando…";
    A.apagar(alvo.id).then(function () {
      btn.textContent = "Apagar de vez";
      $("dlg-apagar").close();
      f.apagando = null;
      atualizarLista("Grupo " + alvo.nome + " apagado.");
    }, function () {
      btn.textContent = "Apagar de vez";
      btn.disabled = false;
      $("erro-apagar").textContent = "Não foi possível apagar. Confira a internet e tente de novo.";
    });
  }

  /* ---------- cópia de segurança: exportar e importar JSON ---------- */
  var MAX_BYTES_ARQUIVO = 2 * 1024 * 1024;

  function statusFacilitador(texto, erro) {
    var st = $("facilitador-status");
    st.className = "salvamento" + (erro ? " erro" : " ok");
    st.textContent = texto;
  }

  function exportar() {
    statusFacilitador("Preparando a cópia…");
    A.listar().then(function (itens) {
      var agora = new Date();
      var arq = L.montarExportacao(D, itens, agora.toISOString());
      var dois = function (n) { return String(n).padStart(2, "0"); };
      var nome = "estrategia-processo-grupos-" + agora.getFullYear() + "-" + dois(agora.getMonth() + 1) + "-" + dois(agora.getDate()) +
        "-" + dois(agora.getHours()) + dois(agora.getMinutes()) + ".json";
      var url = URL.createObjectURL(new Blob([JSON.stringify(arq, null, 2)], { type: "application/json" }));
      var a = T.el("a", { href: url, download: nome, hidden: true });
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
      var cheia = A.modo() === "firestore" && itens.length >= A.LIMITE_LISTA;
      statusFacilitador("Cópia baixada: " + nome + " (" + arq.grupos.length + (arq.grupos.length === 1 ? " grupo)." : " grupos).") +
        (cheia ? " Atenção: a cópia tem só os " + A.LIMITE_LISTA + " primeiros grupos; apague grupos antigos e exporte de novo." : ""), cheia);
    }, function () { statusFacilitador("Não foi possível ler os grupos para a cópia. Confira a internet e tente de novo.", true); });
  }

  // Lê o arquivo, compara com o banco e mostra o que vai acontecer antes de gravar.
  function arquivoEscolhido() {
    var input = $("arquivo-importar");
    var arquivo = input.files && input.files[0];
    input.value = "";
    if (!arquivo) return;
    if (arquivo.size > MAX_BYTES_ARQUIVO) { statusFacilitador("O arquivo é grande demais para ser uma cópia desta atividade.", true); return; }
    statusFacilitador("Lendo o arquivo…");
    Promise.all([arquivo.text(), A.listar()]).then(function (r) {
      var lido = L.lerExportacao(D, r[0]);
      if (lido.erro) { statusFacilitador(lido.erro, true); return; }
      if (!lido.grupos.length) { statusFacilitador("O arquivo não tem nenhum grupo.", true); return; }
      var agora = Date.now(), noBanco = {};
      r[1].forEach(function (i) { noBanco[i.id] = L.resumoGrupo(D, i, agora, VALIDADE_MS); });
      var gravar = [], linhas = [], emUso = 0;
      lido.grupos.forEach(function (g) {
        var atual = noBanco[g.id];
        var p = g.doc.confirmadas.length + "/26";
        if (atual && atual.emUso) {
          emUso++;
          linhas.push({ texto: g.doc.nome + " · fica de fora: em uso agora", suave: true });
          return;
        }
        // Grupo que já existe: mantém o nome gravado no banco (as regras não deixam trocar).
        var doc = Object.assign({}, g.doc, atual ? { nome: atual.nome } : {});
        gravar.push({ id: g.id, doc: doc });
        linhas.push({ texto: doc.nome + " · " + p + (atual ? " · substitui o que está no banco (" + atual.confirmadas + "/26)" : " · novo") });
      });
      f.importando = gravar;
      var novos = gravar.filter(function (g) { return !noBanco[g.id]; }).length;
      var subst = gravar.length - novos, partes = [];
      if (novos) partes.push(novos + (novos === 1 ? " novo" : " novos"));
      if (subst) partes.push(subst + (subst === 1 ? " substituído" : " substituídos"));
      $("dlg-importar-texto").textContent = gravar.length
        ? (gravar.length === 1 ? "Será gravado 1 grupo" : "Serão gravados " + gravar.length + " grupos") + ": " + partes.join(" e ") + "." +
          (emUso ? " " + (emUso === 1 ? "1 grupo em uso agora fica de fora." : emUso + " grupos em uso agora ficam de fora.") : "")
        : "Todos os grupos do arquivo estão em uso agora. Nada será gravado.";
      trocar("dlg-importar-lista", linhas.map(function (l) { return T.el("li", { class: l.suave ? "texto-suave" : null, text: l.texto }); }));
      $("erro-importar").textContent = "";
      $("btn-importar-confirmar").disabled = !gravar.length;
      statusFacilitador("");
      $("dlg-importar").showModal();
    }, function () { statusFacilitador("Não foi possível ler o arquivo ou os grupos do banco. Confira a internet e tente de novo.", true); });
  }

  function importarConfirmado() {
    var btn = $("btn-importar-confirmar");
    btn.disabled = true;
    btn.textContent = "Importando…";
    var lista = [], foraAgora = 0;
    // Confere de novo quem está em uso: um grupo pode ter começado a ser editado depois da escolha do arquivo.
    A.listar().then(function (itens) {
      var agora = Date.now(), emUso = {};
      itens.forEach(function (i) { if (L.travaEmUso(i.trava, agora, VALIDADE_MS)) emUso[i.id] = true; });
      lista = (f.importando || []).filter(function (g) { return !emUso[g.id]; });
      foraAgora = (f.importando || []).length - lista.length;
      return lista.length ? A.importar(lista) : null;
    }).then(function () {
      btn.textContent = "Importar";
      $("dlg-importar").close();
      f.importando = null;
      atualizarLista("Importados: " + lista.length + (lista.length === 1 ? " grupo." : " grupos.") +
        (foraAgora ? " " + foraAgora + " ficou(aram) de fora porque entrou(aram) em uso." : ""));
    }, function () {
      btn.textContent = "Importar";
      btn.disabled = false;
      $("erro-importar").textContent = "Não foi possível gravar. Nada foi alterado. Confira a internet e tente de novo.";
    });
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
    $("btn-limpar").addEventListener("click", function () { if (podeEditar()) { s.selecao = []; desenharSelecao(); } });
    $("dlg-ligar").addEventListener("close", function () {
      if (s.metaAberta) { var b = $("mapa-ligar").querySelector('[data-meta="' + s.metaAberta + '"]'); s.metaAberta = null; if (b) b.focus(); }
    });

    $("btn-facilitador").addEventListener("click", abrirFacilitador);
    $("btn-atualizar-lista").addEventListener("click", function () { atualizarLista(); });
    $("btn-sair-facilitador").addEventListener("click", function () { irPara(1); $("nome-grupo").focus(); });
    $("btn-voltar-facilitador").addEventListener("click", abrirFacilitador);
    $("confirmar-nome").addEventListener("input", function () { $("btn-apagar-confirmar").disabled = !nomeConfere(); $("erro-apagar").textContent = ""; });
    $("form-apagar").addEventListener("submit", apagarConfirmado);
    $("btn-exportar").addEventListener("click", exportar);
    $("btn-importar").addEventListener("click", function () { $("arquivo-importar").click(); });
    $("arquivo-importar").addEventListener("change", arquivoEscolhido);
    $("btn-importar-confirmar").addEventListener("click", importarConfirmado);
    $("btn-importar-cancelar").addEventListener("click", function () { f.importando = null; $("dlg-importar").close(); });
    $("btn-apagar-cancelar").addEventListener("click", function () { f.apagando = null; $("dlg-apagar").close(); });

    // Aba que volta a ficar visível renova na hora (o navegador atrasa os relógios de abas escondidas).
    document.addEventListener("visibilitychange", function () {
      if (document.hidden) { t.ocultaDesde = Date.now(); return; }
      voltouAVer();
    });
    if (document.hidden) t.ocultaDesde = Date.now();

    var anterior = null;
    try { anterior = raiz.sessionStorage.getItem(CHAVE_GRUPO); } catch (e) { /* sem sessão */ }
    irPara(1, true);
    if (anterior) { $("nome-grupo").value = anterior; entrar(anterior); }
  }

  iniciar();
})(window);
