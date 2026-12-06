/* Fluxo de "Do escopo à avaliação": telas dos grupos (introdução, parte 1, espera, instrução da parte 2, parte 2)
   e tela do facilitador (andamento, sorteio, duplas, PDF e nova rodada). */
(function (raiz) {
  "use strict";

  var L = raiz.EA_LOGICA, A = raiz.EA_ARMAZENAMENTO;
  var $ = function (id) { return document.getElementById(id); };

  var ETAPAS = [
    { n: 1, nome: "Introdução" },
    { n: 2, nome: "Parte 1" },
    { n: 3, nome: "Aguardando sorteio" },
    { n: 4, nome: "Instrução da parte 2" },
    { n: 5, nome: "Parte 2" }
  ];
  var ROTULOS = {
    1: { escopo: "Escopo resumido", cronograma: "Cronograma resumido", riscos: "Principais riscos" },
    2: { ambiguo: "O que está ambíguo no escopo?", cronograma: "O cronograma é factível?", risco: "Que risco não foi identificado?" }
  };
  var SITUACAO = {
    "parte1": { texto: "Preenchendo a parte 1", classe: "s-parte1" },
    "aguardando": { texto: "Parte 1 concluída · aguardando sorteio", classe: "s-aguardando" },
    "parte2": { texto: "Preenchendo a parte 2", classe: "s-parte2" },
    "parte2-concluida": { texto: "Parte 2 concluída", classe: "s-concluida" }
  };
  var CHAVE_SESSAO = "escopo-avaliacao:grupo-atual";
  var ESPERA_SALVAR = 4000; // ms sem digitar antes de salvar (poupa a cota gratuita do Firestore; também salva ao sair do campo)

  var s = {
    vista: "grupos", etapa: 1, rodada: null, grupoId: null, grupo: null, par: null, alvo: null,
    pararPar: null, pararRodada: null, timer: null, fila: Promise.resolve(), sujo: false, concluirParte: null,
    f: { rodada: null, grupos: {}, pares: [], parar: [] }
  };

  /* ---------- utilidades ---------- */
  function el(tag, props, filhos) {
    var n = document.createElement(tag);
    Object.keys(props || {}).forEach(function (k) {
      var v = props[k];
      if (v === null || v === undefined || v === false) return;
      if (k === "text") n.textContent = v;
      else if (k === "class") n.className = v;
      else if (k.indexOf("on") === 0) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    });
    (filhos || []).forEach(function (f) { if (f) n.appendChild(typeof f === "string" ? document.createTextNode(f) : f); });
    return n;
  }
  function trocar(alvo, filhos) { alvo.textContent = ""; filhos.forEach(function (f) { if (f) alvo.appendChild(f); }); }
  function status(texto, tipo) { var a = $("salvamento"); a.className = "salvamento" + (tipo ? " " + tipo : ""); a.textContent = texto || ""; }
  function guardarSessao(valor) {
    try { if (valor) raiz.sessionStorage.setItem(CHAVE_SESSAO, JSON.stringify(valor)); else raiz.sessionStorage.removeItem(CHAVE_SESSAO); } catch (e) { /* sem sessão */ }
  }
  function lerSessao() { try { return JSON.parse(raiz.sessionStorage.getItem(CHAVE_SESSAO) || "null"); } catch (e) { return null; } }

  // Texto de uma parte, só para leitura (grupos e facilitador). Texto sempre por textContent.
  function leitura(dados, parte, vazio) {
    return Object.keys(ROTULOS[parte]).map(function (c) {
      var t = dados && dados[c] && dados[c].trim() ? dados[c] : null;
      return el("div", { class: "leitura-item" }, [
        el("h4", { text: ROTULOS[parte][c] }),
        el("p", { class: t ? "texto-livre" : "texto-livre vazio", text: t || vazio || "(em branco)" })
      ]);
    });
  }

  /* =====================================================================
     Grupos
     ===================================================================== */
  function etapaMaxima() { return L.etapaMaxima(s.grupo, !!s.par); }

  function liberada(n) {
    if (n === 1) return !s.grupo;
    if (n === 3 && s.par) return false;
    return n <= etapaMaxima();
  }

  function desenharEtapas() {
    var ol = $("etapas");
    ol.textContent = "";
    ETAPAS.forEach(function (e) {
      var ok = liberada(e.n), atual = e.n === s.etapa;
      ol.appendChild(el("li", {}, [el("button", {
        type: "button", class: "etapa" + (atual ? " atual" : "") + (ok && !atual ? " liberada" : ""),
        disabled: !ok && !atual, "aria-current": atual ? "step" : null,
        onclick: function () { if (ok) irPara(e.n); }
      }, [el("span", { class: "etapa-n", text: String(e.n) }), el("span", { class: "etapa-nome", text: e.nome })])]));
    });
    // No celular a barra rola de lado: mantém a etapa atual à vista.
    var nav = $("nav-etapas"), atual = ol.querySelector(".etapa.atual");
    if (atual && !nav.hidden) nav.scrollLeft += atual.getBoundingClientRect().left - nav.getBoundingClientRect().left - 16;
  }

  function mostrarVista() {
    var facil = s.vista === "facilitador";
    document.querySelectorAll(".tela").forEach(function (t) {
      t.hidden = facil ? t.dataset.vista !== "facilitador" : Number(t.dataset.etapa) !== s.etapa;
    });
    $("nav-etapas").hidden = facil;
    $("chip-facilitador").hidden = !facil;
    $("grupo-atual").hidden = facil || !s.grupo;
    $("btn-trocar").hidden = facil || !s.grupo;
  }

  function irPara(n, semFoco) {
    s.etapa = n;
    s.vista = "grupos";
    desenharTela(n);
    mostrarVista();
    desenharEtapas();
    if (!semFoco) {
      raiz.scrollTo({ top: 0 });
      $("conteudo").focus({ preventScroll: true });
    }
  }

  function preencherCampos(parte) {
    var dados = parte === 1 ? s.grupo.parte1 : s.grupo.parte2;
    var travado = parte === 1 ? s.grupo.parte1Concluida : s.grupo.parte2Concluida;
    document.querySelectorAll('textarea[data-parte="' + parte + '"]').forEach(function (t) {
      if (document.activeElement !== t) t.value = dados[t.dataset.campo];
      t.readOnly = travado;
    });
    $("aviso-parte" + parte).hidden = !travado;
    $("barra-parte" + parte).hidden = travado;
  }

  function desenharTela(n) {
    if (!s.grupo) return;
    if (n === 2) preencherCampos(1);
    var nomeAlvo = s.alvo ? s.alvo.nome : "";
    if (n === 4) $("nome-alvo-instrucao").textContent = nomeAlvo;
    if (n === 5) {
      $("nome-alvo").textContent = nomeAlvo;
      trocar($("proposta-alvo"), s.alvo ? leitura(s.alvo.parte1, 1) : [el("p", { class: "ajuda", text: "Carregando a proposta…" })]);
      preencherCampos(2);
    }
  }

  /* ---------- salvar ---------- */
  function agendarSalvar() {
    s.sujo = true;
    status("Alterações não salvas…");
    clearTimeout(s.timer);
    s.timer = setTimeout(salvarAgora, ESPERA_SALVAR);
  }

  // Salva o grupo como está agora. As gravações vão em fila, na ordem em que foram pedidas.
  function salvarAgora() {
    clearTimeout(s.timer);
    if (!s.grupo) return Promise.resolve(true);
    var rodada = s.rodada, id = s.grupoId, doc = L.serializar(s.grupo);
    s.sujo = false;
    status("Salvando…");
    s.fila = s.fila.then(function () {
      return A.salvarGrupo(rodada, id, doc).then(function () {
        if (!s.sujo) status(A.modo() === "firestore" ? "Salvo" : "Salvo neste navegador", "ok");
        return true;
      }, function () {
        if (s.grupoId !== id) return false;
        s.sujo = true;
        status("Não foi possível salvar. Confira a internet. O texto continua na tela; vamos tentar de novo.", "erro");
        clearTimeout(s.timer);
        s.timer = setTimeout(salvarAgora, 5000);
        conferirRodada();
        return false;
      });
    });
    return s.fila;
  }

  function aoDigitar(ev) {
    var t = ev.target;
    if (!t.dataset || !t.dataset.parte || t.readOnly || !s.grupo) return;
    var dados = t.dataset.parte === "1" ? s.grupo.parte1 : s.grupo.parte2;
    dados[t.dataset.campo] = L.limparTexto(t.value);
    agendarSalvar();
  }

  /* ---------- concluir ---------- */
  function pedirConcluir(parte) {
    var vazios = L.camposVazios(s.grupo, parte);
    var erro = $("erro-parte" + parte);
    if (vazios.length) {
      erro.textContent = "Preencham antes de concluir: " + vazios.map(function (c) { return ROTULOS[parte][c]; }).join("; ") + ".";
      var primeiro = document.querySelector('textarea[data-parte="' + parte + '"][data-campo="' + vazios[0] + '"]');
      if (primeiro) primeiro.focus();
      return;
    }
    erro.textContent = "";
    s.concluirParte = parte;
    $("dlg-concluir-parte").textContent = String(parte);
    $("dlg-concluir-texto").textContent = parte === 1
      ? "Depois de concluir, vocês não poderão mais mudar o texto. Outro grupo vai avaliar esta proposta."
      : "Depois de concluir, vocês não poderão mais mudar o texto.";
    $("dlg-concluir").showModal();
  }

  function concluir() {
    var parte = s.concluirParte;
    $("dlg-concluir").close();
    var chave = parte === 1 ? "parte1Concluida" : "parte2Concluida";
    s.grupo[chave] = true;
    var botao = $("btn-concluir-" + parte);
    botao.disabled = true;
    salvarAgora().then(function (ok) {
      botao.disabled = false;
      if (!ok) {
        s.grupo[chave] = false;
        clearTimeout(s.timer);
        s.sujo = true;
        $("erro-parte" + parte).textContent = "Não foi possível concluir agora. Confira a internet e clique em Concluído de novo.";
        return;
      }
      if (parte === 1) irPara(L.etapaInicial(s.grupo, !!s.par));
      else { preencherCampos(2); desenharEtapas(); raiz.scrollTo({ top: 0 }); }
    });
  }

  /* ---------- par sorteado ---------- */
  function ouvirPar() {
    if (s.pararPar) s.pararPar();
    var id = s.grupoId, rodada = s.rodada;
    s.pararPar = A.ouvirPar(rodada, id, function (par) {
      if (s.grupoId !== id) return;
      if (!par) { s.par = null; s.alvo = null; desenharEtapas(); return; }
      if (s.par && s.par.alvo === par.alvo && s.alvo) return;
      s.par = par;
      A.carregarGrupo(rodada, par.alvo).then(function (doc) {
        if (s.grupoId !== id) return;
        s.alvo = L.desserializar(doc, par.alvo);
        if (s.vista === "grupos" && s.etapa === 3) irPara(L.etapaInicial(s.grupo, true));
        else { desenharTela(s.etapa); desenharEtapas(); }
      }, function () {
        status("Não foi possível carregar a proposta do outro grupo. Recarreguem a página.", "erro");
      });
    }, function () {
      status("Sem conexão com o banco. Recarreguem a página.", "erro");
      conferirRodada();
    });
  }

  /* ---------- rodada encerrada pelo facilitador ----------
     As regras só abrem a rodada em uso. Se o facilitador começa outra, o grupo volta para a introdução. */
  function ouvirRodadaDoGrupo() {
    if (s.pararRodada) s.pararRodada();
    var rodada = s.rodada;
    s.pararRodada = A.ouvirRodada(function (r) { if (s.grupo && s.rodada === rodada && r && r !== rodada) rodadaEncerrada(); });
  }

  // Depois de uma falha, confere se a falha foi a troca de rodada.
  function conferirRodada() {
    var rodada = s.rodada;
    A.obterRodada().then(function (r) { if (s.grupo && s.rodada === rodada && r !== rodada) rodadaEncerrada(); }, function () { /* sem conexão: a mensagem já está na tela */ });
  }

  function largarGrupo() {
    clearTimeout(s.timer);
    if (s.pararPar) s.pararPar();
    if (s.pararRodada) s.pararRodada();
    s.pararPar = null; s.pararRodada = null; s.sujo = false;
    s.grupoId = null; s.grupo = null; s.par = null; s.alvo = null; s.rodada = null;
    guardarSessao(null);
  }

  function rodadaEncerrada() {
    largarGrupo();
    status("");
    $("nome-grupo").value = "";
    $("erro-grupo").textContent = "O facilitador começou uma nova rodada. Entrem de novo com o nome do grupo.";
    if (s.vista === "grupos") irPara(1); else s.etapa = 1;
  }

  /* ---------- entrar e trocar de grupo ---------- */
  function entrar(nome, rodadaGuardada) {
    var limpo = L.limparNomeGrupo(nome);
    var id = L.idGrupo(limpo);
    var erro = $("erro-grupo");
    if (!id) { erro.textContent = "Digite o nome do grupo (letras ou números)."; $("nome-grupo").focus(); return; }
    erro.textContent = "";
    var btn = $("btn-comecar");
    btn.disabled = true;
    btn.textContent = "Abrindo…";
    var rodada;
    A.obterRodada()
      .then(function (r) {
        rodada = r;
        // Sessão de uma rodada antiga (o facilitador começou outra): volta para a introdução.
        if (rodadaGuardada && rodadaGuardada !== r) throw { rodadaAntiga: true };
        return A.carregarGrupo(r, id);
      })
      .then(function (doc) {
        s.rodada = rodada;
        s.grupoId = id;
        s.grupo = doc ? L.desserializar(doc, limpo) : L.grupoVazio(limpo);
        s.par = null; s.alvo = null;
        guardarSessao({ nome: s.grupo.nome, rodada: rodada });
        $("grupo-atual").textContent = "Grupo: " + s.grupo.nome;
        btn.disabled = false;
        btn.textContent = "Começar";
        if (!doc) salvarAgora(); else status("Respostas do grupo carregadas", "");
        ouvirPar();
        ouvirRodadaDoGrupo();
        var destino = L.etapaInicial(s.grupo, false);
        if (s.vista === "facilitador") s.etapa = destino; else irPara(destino);
      })
      .catch(function (e) {
        btn.disabled = false;
        btn.textContent = "Começar";
        if (e && e.rodadaAntiga) { guardarSessao(null); $("nome-grupo").value = ""; return; }
        erro.textContent = "Não foi possível abrir o grupo. Confira a internet e tente de novo.";
      });
  }

  function trocarGrupo() {
    var antes = s.sujo ? salvarAgora() : Promise.resolve();
    antes.then(function () {
      largarGrupo();
      status("");
      $("nome-grupo").value = "";
      irPara(1);
      $("nome-grupo").focus();
    });
  }

  /* =====================================================================
     Facilitador
     ===================================================================== */
  function nomeDe(id) { return s.f.grupos[id] ? s.f.grupos[id].nome : id; }

  function pararFacilitador() { s.f.parar.forEach(function (f) { f(); }); s.f.parar = []; }

  function ouvirRodadaFacil(rodada, jaTentou) {
    s.f.parar.slice(1).forEach(function (f) { f(); });
    s.f.parar = s.f.parar.slice(0, 1);
    s.f.rodada = rodada; s.f.grupos = {}; s.f.pares = [];
    $("erro-facil").textContent = "";
    desenharFacilitador();
    if (!rodada) return;
    // As regras fecham a rodada antiga: se a falha veio da troca de rodada, passa a ouvir a nova.
    // Na mesma rodada, tenta de novo algumas vezes (ex.: a rodada acabou de ser criada) antes de avisar.
    var tentativas = jaTentou || 0;
    var erro = function () {
      A.obterRodada().then(function (r) {
        if (s.f.rodada !== rodada) return;
        if (r !== rodada) ouvirRodadaFacil(r);
        else if (tentativas++ < 3) setTimeout(function () { if (s.f.rodada === rodada) { s.f.rodada = null; ouvirRodadaFacil(rodada, tentativas); } }, 1500);
        else $("erro-facil").textContent = "Sem conexão com o banco. Recarregue a página.";
      }, function () { $("erro-facil").textContent = "Sem conexão com o banco. Recarregue a página."; });
    };
    s.f.parar.push(A.ouvirGrupos(rodada, function (g) { if (s.f.rodada === rodada) { s.f.grupos = g; desenharFacilitador(); } }, erro));
    s.f.parar.push(A.ouvirPares(rodada, function (p) { if (s.f.rodada === rodada) { s.f.pares = p; desenharFacilitador(); } }, erro));
  }

  function abrirFacilitador() {
    if (s.vista === "facilitador") return;
    s.vista = "facilitador";
    if (raiz.location.hash !== "#facilitador") raiz.history.replaceState(null, "", "#facilitador");
    mostrarVista();
    raiz.scrollTo({ top: 0 });
    $("conteudo").focus({ preventScroll: true });
    pararFacilitador();
    s.f.parar.push(A.ouvirRodada(function (r) {
      if (!r) { A.obterRodada().catch(function () { $("erro-facil").textContent = "Não foi possível abrir a rodada. Recarregue a página."; }); return; }
      if (r !== s.f.rodada) ouvirRodadaFacil(r);
    }, function () { $("erro-facil").textContent = "Sem conexão com o banco. Recarregue a página."; }));
  }

  function voltarParaGrupos() {
    pararFacilitador();
    s.f.rodada = null;
    raiz.history.replaceState(null, "", raiz.location.pathname + raiz.location.search);
    irPara(s.grupo ? s.etapa : 1);
  }

  function desenharFacilitador() {
    var g = s.f.grupos, p = s.f.pares;
    var r = L.resumo(g, p);
    trocar($("facil-resumo"), [
      { valor: r.grupos, rotulo: r.grupos === 1 ? "grupo na rodada" : "grupos na rodada" },
      { valor: r.parte1, rotulo: "com a parte 1 concluída" },
      { valor: r.sorteados, rotulo: r.sorteados === 1 ? "proposta sorteada" : "propostas sorteadas" },
      { valor: r.parte2, rotulo: "com a parte 2 concluída" }
    ].map(function (i) { return el("div", { class: "resumo-item" }, [el("strong", { text: String(i.valor) }), el("span", { text: i.rotulo })]); }));

    var prontos = L.prontosParaSortear(g, p);
    var feito = p.length > 0;
    var btn = $("btn-sortear"), texto = $("sorteio-texto");
    btn.textContent = feito ? "Sortear atrasados" : "Sortear";
    btn.disabled = prontos.length < 2;
    if (!feito) {
      texto.textContent = prontos.length >= 2
        ? prontos.length + " grupos com a parte 1 concluída entram no sorteio. Quem concluir depois entra num sorteio só dos atrasados."
        : "O sorteio precisa de pelo menos 2 grupos com a parte 1 concluída" + (prontos.length === 1 ? " (agora: 1)." : ".");
    } else if (prontos.length >= 2) {
      texto.textContent = prontos.length + " grupos concluíram a parte 1 depois do sorteio e podem ser sorteados entre si.";
    } else if (prontos.length === 1) {
      texto.textContent = "1 grupo concluiu a parte 1 depois do sorteio. É preciso esperar outro atrasado para formar par.";
    } else {
      texto.textContent = "Sorteio feito. Nenhum grupo aguardando par.";
    }

    var linhas = L.andamento(g, p);
    $("facil-vazio").hidden = linhas.length > 0;
    trocar($("facil-grupos"), linhas.map(function (l) {
      var sit = SITUACAO[l.situacao];
      return el("tr", { "data-grupo": l.id }, [
        el("th", { scope: "row", text: l.nome }),
        el("td", {}, [el("span", { class: "situacao " + sit.classe, text: sit.texto })]),
        el("td", { text: l.avalia ? nomeDe(l.avalia) : "—" }),
        el("td", { text: l.avaliadoPor ? nomeDe(l.avaliadoPor) : "—" }),
        el("td", {}, [el("button", {
          type: "button", class: "botao botao-pequeno", disabled: !g[l.id].parte1Concluida,
          "aria-label": "Ver a proposta de " + l.nome + " e a avaliação",
          onclick: function () { verDupla(l.id); }
        }, ["Ver"])])
      ]);
    }));
  }

  function pedirSorteio() {
    var prontos = L.prontosParaSortear(s.f.grupos, s.f.pares);
    if (prontos.length < 2) return;
    $("dlg-sortear-texto").textContent = "Entram " + prontos.length + " grupos: " + prontos.map(nomeDe).sort(function (a, b) { return a.localeCompare(b, "pt-BR", { numeric: true, sensitivity: "base" }); }).join(", ") + ". "
      + "Cada um vai avaliar a proposta de outro grupo, e cada proposta terá um avaliador só.";
    $("dlg-sortear").showModal();
  }

  function sortear() {
    $("dlg-sortear").close();
    var prontos = L.prontosParaSortear(s.f.grupos, s.f.pares);
    var pares = L.sortear(prontos, aleatorioSeguro);
    if (!pares.length) return;
    var btn = $("btn-sortear");
    btn.disabled = true;
    $("erro-facil").textContent = "";
    A.gravarPares(s.f.rodada, pares).then(function () {
      status("Sorteio feito: " + pares.length + " grupos", "ok");
    }, function () {
      $("erro-facil").textContent = "Não foi possível sortear. Outra pessoa pode ter sorteado ao mesmo tempo ou a internet caiu. A lista foi atualizada; confira e tente de novo.";
      desenharFacilitador();
    });
  }

  // Número aleatório em [0, 1) do gerador do navegador (melhor que Math.random para sorteio).
  function aleatorioSeguro() {
    if (raiz.crypto && raiz.crypto.getRandomValues) {
      var a = new Uint32Array(1);
      raiz.crypto.getRandomValues(a);
      return a[0] / 4294967296;
    }
    return Math.random();
  }

  // Proposta (parte 1) de um grupo e a avaliação (parte 2) de quem a avaliou.
  function blocoDupla(alvoId) {
    var alvo = s.f.grupos[alvoId];
    var par = s.f.pares.filter(function (p) { return p.alvo === alvoId; })[0];
    var avaliador = par ? s.f.grupos[par.avaliador] : null;
    var nomeAv = par ? nomeDe(par.avaliador) : null;
    var situacaoAv = !par ? "Ainda sem avaliador." : avaliador && avaliador.parte2Concluida ? "Avaliação concluída." : "Avaliação em preenchimento.";
    return {
      titulo: "Proposta de: " + alvo.nome,
      sub: par ? "Avaliada por: " + nomeAv + ". " + situacaoAv : situacaoAv,
      corpo: el("div", { class: "lado-a-lado" }, [
        el("div", { class: "coluna" }, [el("h3", { class: "faixa-parte faixa-clara", text: "Parte 1 · " + alvo.nome })].concat(leitura(alvo.parte1, 1))),
        el("div", { class: "coluna" }, [el("h3", { class: "faixa-parte", text: par ? "Parte 2 · avaliação de " + nomeAv : "Parte 2 · avaliação" })]
          .concat(avaliador ? leitura(avaliador.parte2, 2) : [el("p", { class: "texto-livre vazio", text: "Esta proposta ainda não foi sorteada." })]))
      ])
    };
  }

  function verDupla(id) {
    var b = blocoDupla(id);
    $("dlg-dupla-titulo").textContent = b.titulo;
    $("dlg-dupla-sub").textContent = b.sub;
    trocar($("dlg-dupla-corpo"), [b.corpo]);
    $("dlg-dupla").showModal();
    $("dlg-dupla-corpo").scrollTop = 0;
  }

  // PDF: uma página por proposta concluída, com a avaliação ao lado; o navegador salva como PDF.
  function exportar() {
    var ids = L.andamento(s.f.grupos, s.f.pares).filter(function (l) { return s.f.grupos[l.id].parte1Concluida; }).map(function (l) { return l.id; });
    if (!ids.length) { $("erro-facil").textContent = "Ainda não há proposta concluída para exportar."; return; }
    $("erro-facil").textContent = "";
    var data = new Date().toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
    trocar($("impressao"), ids.map(function (id) {
      var b = blocoDupla(id);
      return el("section", { class: "pagina" }, [
        el("p", { class: "pagina-topo", text: "Do escopo à avaliação · CBMMT · " + data }),
        el("h2", { text: b.titulo }),
        el("p", { class: "ajuda", text: b.sub }),
        b.corpo
      ]);
    }));
    raiz.print();
  }

  function novaRodada() {
    $("dlg-nova-rodada").close();
    A.novaRodada(s.f.rodada).then(function () {
      $("erro-facil").textContent = "";
      status("Nova rodada começada", "ok");
    }, function () {
      $("erro-facil").textContent = "Não foi possível começar a nova rodada. Confira a internet e tente de novo.";
    });
  }

  /* =====================================================================
     Início
     ===================================================================== */
  function iniciar() {
    var modo = $("modo");
    if (A.modo() === "firestore") { modo.textContent = "Respostas salvas no banco"; modo.classList.add("ok"); }
    else { modo.textContent = "Modo demonstração: salva só neste navegador"; modo.classList.add("demo"); }

    $("form-grupo").addEventListener("submit", function (ev) { ev.preventDefault(); entrar($("nome-grupo").value); });
    $("btn-trocar").addEventListener("click", trocarGrupo);
    $("conteudo").addEventListener("input", aoDigitar);
    document.querySelectorAll("textarea[data-parte]").forEach(function (t) {
      t.addEventListener("blur", function () { if (s.sujo) salvarAgora(); });
    });
    $("btn-concluir-1").addEventListener("click", function () { pedirConcluir(1); });
    $("btn-concluir-2").addEventListener("click", function () { pedirConcluir(2); });
    $("btn-concluir-sim").addEventListener("click", concluir);
    $("btn-concluir-nao").addEventListener("click", function () { $("dlg-concluir").close(); });
    $("btn-avancar-parte2").addEventListener("click", function () { irPara(5); });

    $("btn-facilitador").addEventListener("click", abrirFacilitador);
    $("btn-voltar-grupos").addEventListener("click", voltarParaGrupos);
    $("btn-sortear").addEventListener("click", pedirSorteio);
    $("btn-sortear-sim").addEventListener("click", sortear);
    $("btn-sortear-nao").addEventListener("click", function () { $("dlg-sortear").close(); });
    $("btn-exportar").addEventListener("click", exportar);
    $("btn-nova-rodada").addEventListener("click", function () { $("dlg-nova-rodada").showModal(); });
    $("btn-rodada-sim").addEventListener("click", novaRodada);
    $("btn-rodada-nao").addEventListener("click", function () { $("dlg-nova-rodada").close(); });
    $("btn-dupla-fechar").addEventListener("click", function () { $("dlg-dupla").close(); });
    raiz.addEventListener("hashchange", function () {
      if (raiz.location.hash === "#facilitador") abrirFacilitador();
      else if (s.vista === "facilitador") voltarParaGrupos();
    });
    raiz.addEventListener("beforeunload", function (ev) { if (s.sujo) { salvarAgora(); ev.preventDefault(); ev.returnValue = ""; } });

    irPara(1, true);
    var anterior = lerSessao();
    if (anterior && anterior.nome) { $("nome-grupo").value = anterior.nome; entrar(anterior.nome, anterior.rodada); }
    if (raiz.location.hash === "#facilitador") abrirFacilitador();
  }

  iniciar();
})(window);
