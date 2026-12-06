/* Onde as respostas ficam guardadas.
   - Com window.EP_CONFIG.firebase preenchido (config.js): Firestore, coleção "grupos" (um documento por grupo)
     e coleção "travas" (quem está editando cada grupo agora).
   - Sem configuração: modo demonstração, só neste navegador (localStorage), sem trava.
   Há sempre uma cópia local, para não perder o trabalho se a internet cair.

   Trava (v1.1.0, só na tela: risco aceito pelo Daniel em 2026-12-06, issue #4): travas/{grupo} = { sessao, renovadaEm }.
   Quem edita renova a cada poucos segundos; quem só vê observa e assume quando a trava fica parada além da validade.
   A comparação usa "a trava não mudou desde que comecei a observar", não o relógio do computador. */
(function (raiz) {
  "use strict";

  var VERSAO_SDK = "13.0.0"; // vendor/firebase/<versão>/, a mesma de package.json (testada no emulador)
  var PREFIXO_LOCAL = "estrategia-processo:grupo:";
  var COLECAO_TRAVAS = "travas";

  function configFirebase() {
    var c = raiz.EP_CONFIG && raiz.EP_CONFIG.firebase;
    return c && c.apiKey && c.projectId && c.appId ? c : null;
  }

  function colecao() {
    return (raiz.EP_CONFIG && raiz.EP_CONFIG.colecao) || "grupos";
  }

  var modo = configFirebase() ? "firestore" : "demonstracao";
  var promessaBanco = null;

  function carregarScript(src) {
    return new Promise(function (ok, falha) {
      var s = document.createElement("script");
      s.src = src;
      s.async = false;
      s.onload = ok;
      s.onerror = function () { falha(new Error("Não carregou " + src)); };
      document.head.appendChild(s);
    });
  }

  function banco() {
    if (!promessaBanco) {
      var base = "vendor/firebase/" + VERSAO_SDK + "/";
      promessaBanco = carregarScript(base + "firebase-app-compat.js")
        .then(function () { return carregarScript(base + "firebase-firestore-compat.js"); })
        .then(function () {
          var app = raiz.firebase.apps.length ? raiz.firebase.app() : raiz.firebase.initializeApp(configFirebase());
          var db = raiz.firebase.firestore(app);
          // Só para testes locais: EP_CONFIG.emulador = "127.0.0.1:8080" aponta para o emulador do Firestore.
          var emu = raiz.EP_CONFIG.emulador;
          if (emu) db.useEmulator(emu.split(":")[0], Number(emu.split(":")[1]));
          return db;
        });
      promessaBanco.catch(function () { promessaBanco = null; });
    }
    return promessaBanco;
  }

  function agoraServidor() { return raiz.firebase.firestore.FieldValue.serverTimestamp(); }
  function ms(ts) { return ts && typeof ts.toMillis === "function" ? ts.toMillis() : null; }

  /* ---------- cópia local ---------- */
  function lerLocal(id) {
    try {
      var bruto = raiz.localStorage.getItem(PREFIXO_LOCAL + id);
      return bruto ? JSON.parse(bruto) : null;
    } catch (e) { return null; }
  }

  function gravarLocal(id, doc) {
    try { raiz.localStorage.setItem(PREFIXO_LOCAL + id, JSON.stringify(doc)); return true; } catch (e) { return false; }
  }

  function apagarLocal(id) {
    try { raiz.localStorage.removeItem(PREFIXO_LOCAL + id); } catch (e) { /* nada a fazer */ }
  }

  function listarLocal() {
    var grupos = [];
    try {
      for (var i = 0; i < raiz.localStorage.length; i++) {
        var chave = raiz.localStorage.key(i);
        if (chave && chave.indexOf(PREFIXO_LOCAL) === 0) {
          var doc = lerLocal(chave.slice(PREFIXO_LOCAL.length));
          if (doc) grupos.push({ id: chave.slice(PREFIXO_LOCAL.length), doc: doc, atualizadoEmMs: doc.atualizadoEmMs || null, trava: null });
        }
      }
    } catch (e) { /* sem acesso ao navegador */ }
    return grupos;
  }

  /* ---------- grupos ---------- */

  // Devolve { doc, origem: "banco" | "local" | "nenhum", aviso? }.
  function carregar(id) {
    if (modo !== "firestore") {
      var local = lerLocal(id);
      return Promise.resolve({ doc: local, origem: local ? "local" : "nenhum" });
    }
    return banco()
      .then(function (db) { return db.collection(colecao()).doc(id).get(); })
      .then(function (snap) {
        if (snap.exists) return { doc: snap.data(), origem: "banco" };
        return { doc: null, origem: "nenhum" };
      })
      .catch(function () {
        var local = lerLocal(id);
        return { doc: local, origem: local ? "local" : "nenhum", aviso: "Sem conexão com o banco. Usando o que está salvo neste navegador." };
      });
  }

  var LIMITE_LISTA = 200; // a tela do facilitador lê no máximo isso (as regras conferem)

  // Grava o grupo se esta sessão tem a trava (ou se não há trava). Devolve { ok, onde, travado?, apagado?, aviso? }.
  // jaExistia: o grupo já foi visto no banco; se sumiu, foi apagado pelo facilitador e não é recriado.
  function salvar(id, doc, sessao, jaExistia) {
    var localOk = gravarLocal(id, Object.assign({}, doc, { atualizadoEmMs: Date.now() }));
    if (modo !== "firestore") {
      return Promise.resolve(localOk ? { ok: true, onde: "local" } : { ok: false, onde: "local", aviso: "Não foi possível salvar neste navegador." });
    }
    return banco()
      .then(function (db) {
        var refGrupo = db.collection(colecao()).doc(id);
        var refTrava = db.collection(COLECAO_TRAVAS).doc(id);
        return db.runTransaction(function (t) {
          return Promise.all([t.get(refTrava), t.get(refGrupo)]).then(function (lido) {
            var tr = lido[0];
            if (jaExistia && !lido[1].exists) return { ok: false, onde: "local", apagado: true };
            if (tr.exists && tr.data().sessao !== sessao) return { ok: false, onde: "local", travado: true };
            t.set(refGrupo, Object.assign({}, doc, { atualizadoEm: agoraServidor() }));
            t.set(refTrava, { sessao: sessao, renovadaEm: agoraServidor() });
            return { ok: true, onde: "banco" };
          });
        });
      })
      .catch(function () {
        return { ok: localOk, onde: "local", aviso: "Não foi possível salvar no banco. A resposta ficou guardada neste navegador; confira a internet e confirme de novo." };
      });
  }

  /* ---------- trava ---------- */

  // Tenta ficar com a edição. opcoes.vistaMs: valor de renovadaEm observado sem mudar durante a validade
  // (a trava está parada: pode assumir). opcoes.idadeMaxMs: trava mais velha que isso pelo relógio local também é assumida.
  // Devolve { ok, renovadaEmMs } (ok=false: outro computador está editando).
  function adquirirTrava(id, sessao, opcoes) {
    opcoes = opcoes || {};
    if (modo !== "firestore") return Promise.resolve({ ok: true, renovadaEmMs: null });
    return banco().then(function (db) {
      var ref = db.collection(COLECAO_TRAVAS).doc(id);
      return db.runTransaction(function (t) {
        return t.get(ref).then(function (tr) {
          var d = tr.exists ? tr.data() : null;
          var renovada = d ? ms(d.renovadaEm) : null;
          var livre = !d || d.sessao === sessao || renovada === null
            || (opcoes.vistaMs != null && renovada === opcoes.vistaMs)
            || (opcoes.idadeMaxMs != null && Date.now() - renovada > opcoes.idadeMaxMs);
          if (!livre) return { ok: false, renovadaEmMs: renovada };
          t.set(ref, { sessao: sessao, renovadaEm: agoraServidor() });
          return { ok: true, renovadaEmMs: null };
        });
      });
    });
  }

  // Renova a trava desta sessão. Devolve { ok } (ok=false: outro computador assumiu).
  function renovarTrava(id, sessao) {
    if (modo !== "firestore") return Promise.resolve({ ok: true });
    return banco().then(function (db) {
      var ref = db.collection(COLECAO_TRAVAS).doc(id);
      return db.runTransaction(function (t) {
        return t.get(ref).then(function (tr) {
          if (tr.exists && tr.data().sessao !== sessao) return { ok: false };
          t.set(ref, { sessao: sessao, renovadaEm: agoraServidor() });
          return { ok: true };
        });
      });
    });
  }

  // Solta a trava desta sessão (ao trocar de grupo ou fechar a página), para outro assumir na hora.
  function liberarTrava(id, sessao) {
    if (modo !== "firestore") return Promise.resolve();
    return banco().then(function (db) {
      var ref = db.collection(COLECAO_TRAVAS).doc(id);
      return db.runTransaction(function (t) {
        return t.get(ref).then(function (tr) { if (tr.exists && tr.data().sessao === sessao) t.delete(ref); });
      });
    }).catch(function () { /* vence sozinha */ });
  }

  /* ---------- tempo real ---------- */

  // aoMudar({ existe, doc, local }) a cada mudança do grupo. Devolve a função que para de observar.
  function observarGrupo(id, aoMudar) {
    if (modo !== "firestore") return function () {};
    var parar = null, parado = false;
    banco().then(function (db) {
      if (parado) return;
      parar = db.collection(colecao()).doc(id).onSnapshot(function (snap) {
        if (snap.metadata.fromCache) return; // só o que veio do servidor (o cache pode estar velho)
        aoMudar({ existe: snap.exists, doc: snap.exists ? snap.data() : null, local: snap.metadata.hasPendingWrites });
      }, function () { /* sem permissão ou sem rede: segue sem tempo real */ });
    });
    return function () { parado = true; if (parar) parar(); };
  }

  // aoMudar({ sessao, renovadaEmMs } | null) a cada mudança da trava.
  function observarTrava(id, aoMudar) {
    if (modo !== "firestore") return function () {};
    var parar = null, parado = false;
    banco().then(function (db) {
      if (parado) return;
      parar = db.collection(COLECAO_TRAVAS).doc(id).onSnapshot(function (snap) {
        // Só o que veio do servidor: o cache pode trazer uma trava antiga desta mesma aba.
        if (snap.metadata.hasPendingWrites || snap.metadata.fromCache) return;
        aoMudar(snap.exists ? { sessao: snap.data().sessao, renovadaEmMs: ms(snap.data().renovadaEm) } : null);
      }, function () {});
    });
    return function () { parado = true; if (parar) parar(); };
  }

  /* ---------- facilitador ---------- */

  // Todos os grupos: [{ id, doc, atualizadoEmMs, trava: { sessao, renovadaEmMs } | null }].
  function listar() {
    if (modo !== "firestore") return Promise.resolve(listarLocal());
    return banco().then(function (db) {
      return Promise.all([db.collection(colecao()).limit(LIMITE_LISTA).get(), db.collection(COLECAO_TRAVAS).limit(LIMITE_LISTA).get()]);
    }).then(function (r) {
      var travas = {};
      r[1].forEach(function (d) { travas[d.id] = { sessao: d.data().sessao, renovadaEmMs: ms(d.data().renovadaEm) }; });
      var grupos = [];
      r[0].forEach(function (d) { grupos.push({ id: d.id, doc: d.data(), atualizadoEmMs: ms(d.data().atualizadoEm), trava: travas[d.id] || null }); });
      return grupos;
    });
  }

  // Apaga de vez o grupo e a trava (e a cópia deste navegador).
  function apagar(id) {
    apagarLocal(id);
    if (modo !== "firestore") return Promise.resolve();
    return banco().then(function (db) {
      var lote = db.batch();
      lote.delete(db.collection(colecao()).doc(id));
      lote.delete(db.collection(COLECAO_TRAVAS).doc(id));
      return lote.commit();
    });
  }

  // Grava de uma vez os grupos de uma cópia importada: [{ id, doc }]. Tudo ou nada (lote).
  function importar(lista) {
    if (modo !== "firestore") {
      lista.forEach(function (g) { gravarLocal(g.id, Object.assign({}, g.doc, { atualizadoEmMs: Date.now() })); });
      return Promise.resolve();
    }
    return banco().then(function (db) {
      var lote = db.batch();
      lista.forEach(function (g) { lote.set(db.collection(colecao()).doc(g.id), Object.assign({}, g.doc, { atualizadoEm: agoraServidor() })); });
      return lote.commit();
    });
  }

  raiz.EP_ARMAZENAMENTO = {
    modo: function () { return modo; },
    carregar: carregar,
    salvar: salvar,
    adquirirTrava: adquirirTrava,
    renovarTrava: renovarTrava,
    liberarTrava: liberarTrava,
    observarGrupo: observarGrupo,
    observarTrava: observarTrava,
    listar: listar,
    apagar: apagar,
    importar: importar,
    apagarLocal: apagarLocal,
    LIMITE_LISTA: LIMITE_LISTA
  };
})(window);
