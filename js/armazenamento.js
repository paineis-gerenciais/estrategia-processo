/* Onde as respostas ficam guardadas.
   - Com window.EP_CONFIG.firebase preenchido (config.js): Firestore, coleção "grupos", um documento por grupo.
   - Sem configuração: modo demonstração, só neste navegador (localStorage).
   Nos dois casos há uma cópia local, para não perder o trabalho se a internet cair. */
(function (raiz) {
  "use strict";

  var VERSAO_SDK = "13.0.0"; // vendor/firebase/<versão>/, a mesma de package.json (testada no emulador)
  var PREFIXO_LOCAL = "estrategia-processo:grupo:";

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

  // Devolve { ok, onde: "banco" | "local", aviso? }.
  function salvar(id, doc) {
    var localOk = gravarLocal(id, doc);
    if (modo !== "firestore") {
      return Promise.resolve(localOk ? { ok: true, onde: "local" } : { ok: false, onde: "local", aviso: "Não foi possível salvar neste navegador." });
    }
    return banco()
      .then(function (db) {
        var dados = Object.assign({}, doc, { atualizadoEm: raiz.firebase.firestore.FieldValue.serverTimestamp() });
        return db.collection(colecao()).doc(id).set(dados);
      })
      .then(function () { return { ok: true, onde: "banco" }; })
      .catch(function () {
        return { ok: localOk, onde: "local", aviso: "Não foi possível salvar no banco. A resposta ficou guardada neste navegador; confira a internet e confirme de novo." };
      });
  }

  raiz.EP_ARMAZENAMENTO = {
    modo: function () { return modo; },
    carregar: carregar,
    salvar: salvar,
    apagarLocal: apagarLocal
  };
})(window);
