/* Onde as respostas de "Do escopo à avaliação" ficam guardadas.
   - Com window.EP_CONFIG.firebase preenchido (../config.js, o mesmo do painel principal): Firestore do mesmo projeto,
     em coleções próprias (o painel principal usa só "grupos"):
       escopo/atual                                  { rodada, anterior, versaoDados, atualizadoEm }  → rodada em uso
       escopoRodadas/{rodada}/grupos/{grupo}         respostas de um grupo (js/logica.js, serializar)
       escopoRodadas/{rodada}/pares/{avaliador}      { alvo, criadoEm }        → quem o grupo avalia
       escopoRodadas/{rodada}/alvos/{alvo}           { avaliador, criadoEm }   → quem avalia a proposta do grupo
     pares e alvos são gravados juntos no sorteio e nunca mudam: as regras garantem um avaliador por proposta
     e uma proposta por avaliador (firestore.rules).
   - Sem configuração: modo demonstração, só neste navegador (localStorage), com o mesmo comportamento,
     inclusive entre abas (a tela do facilitador numa aba e os grupos em outras). */
(function (raiz) {
  "use strict";

  var VERSAO_SDK = "13.0.0"; // ../vendor/firebase/<versão>/, a mesma de package.json e de js/armazenamento.js do painel principal
  var PREFIXO = "escopo-avaliacao:";
  var PARES_POR_LOTE = 4;
  var L = raiz.EA_LOGICA;

  function configFirebase() {
    var c = raiz.EP_CONFIG && raiz.EP_CONFIG.firebase;
    return c && c.apiKey && c.projectId && c.appId ? c : null;
  }

  var modo = configFirebase() ? "firestore" : "demonstracao";

  /* =====================================================================
     Firestore
     ===================================================================== */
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
      var base = "../vendor/firebase/" + VERSAO_SDK + "/";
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

  function agora() { return raiz.firebase.firestore.FieldValue.serverTimestamp(); }
  function refAtual(db) { return db.collection("escopo").doc("atual"); }
  function colRodada(db, rodada, nome) { return db.collection("escopoRodadas").doc(rodada).collection(nome); }

  // Ouve uma consulta ou documento e devolve a função que para de ouvir (mesmo antes de o banco carregar).
  function ouvirFirestore(montar, aoMudar, aoErro) {
    var parar = null, parado = false;
    banco().then(function (db) {
      if (parado) return;
      parar = montar(db).onSnapshot(aoMudar, function (e) { if (aoErro) aoErro(e); });
    }).catch(function (e) { if (aoErro) aoErro(e); });
    return function () { parado = true; if (parar) parar(); };
  }

  var fs = {
    // Rodada em uso; na primeira vez, cria. Se dois navegadores criarem juntos, as regras aceitam só o primeiro
    // (o segundo grava "anterior: null" sobre um documento que já existe e é recusado) e o segundo relê.
    obterRodada: function () {
      return banco().then(function (db) {
        var ref = refAtual(db);
        return ref.get().then(function (snap) {
          if (snap.exists && snap.data().rodada) return snap.data().rodada;
          var nova = L.novoIdRodada(Date.now());
          return ref.set({ rodada: nova, anterior: null, versaoDados: L.VERSAO_DADOS, atualizadoEm: agora() })
            .then(function () { return nova; }, function () {
              return ref.get().then(function (s2) {
                if (s2.exists && s2.data().rodada) return s2.data().rodada;
                throw new Error("Não foi possível abrir a rodada.");
              });
            });
        });
      });
    },
    // Troca a rodada em uso. "anterior" precisa ser a rodada atual: dois cliques ao mesmo tempo trocam uma vez só.
    novaRodada: function (atual) {
      var nova = L.novoIdRodada(Date.now());
      return banco().then(function (db) {
        return refAtual(db).set({ rodada: nova, anterior: atual, versaoDados: L.VERSAO_DADOS, atualizadoEm: agora() });
      }).then(function () { return nova; });
    },
    ouvirRodada: function (aoMudar, aoErro) {
      // Só a rodada confirmada pelo servidor: as regras abrem a rodada nova só depois de gravada.
      return ouvirFirestore(refAtual, function (snap) {
        if (snap.metadata.hasPendingWrites) return;
        aoMudar(snap.exists ? snap.data().rodada : null);
      }, aoErro);
    },
    carregarGrupo: function (rodada, id) {
      return banco()
        .then(function (db) { return colRodada(db, rodada, "grupos").doc(id).get(); })
        .then(function (snap) { return snap.exists ? snap.data() : null; });
    },
    salvarGrupo: function (rodada, id, doc) {
      return banco().then(function (db) {
        return colRodada(db, rodada, "grupos").doc(id).set(Object.assign({}, doc, { atualizadoEm: agora() }));
      });
    },
    ouvirPar: function (rodada, id, aoMudar, aoErro) {
      return ouvirFirestore(function (db) { return colRodada(db, rodada, "pares").doc(id); },
        function (snap) { aoMudar(snap.exists ? { avaliador: id, alvo: snap.data().alvo } : null); }, aoErro);
    },
    ouvirGrupos: function (rodada, aoMudar, aoErro) {
      return ouvirFirestore(function (db) { return colRodada(db, rodada, "grupos"); }, function (snap) {
        var grupos = {};
        snap.forEach(function (d) { grupos[d.id] = L.desserializar(d.data(), d.id); });
        aoMudar(grupos);
      }, aoErro);
    },
    ouvirPares: function (rodada, aoMudar, aoErro) {
      return ouvirFirestore(function (db) { return colRodada(db, rodada, "pares"); }, function (snap) {
        var pares = [];
        snap.forEach(function (d) { pares.push({ avaliador: d.id, alvo: d.data().alvo }); });
        aoMudar(pares);
      }, aoErro);
    },
    // Grava os pares em lotes de PARES_POR_LOTE: em cada lote, ou entram todos, ou nenhum (ex.: outro facilitador
    // sorteou antes). Lotes pequenos porque as regras consultam até ~3 documentos por par e o Firestore limita
    // essas consultas a 20 por lote. Se um lote falhar, os anteriores ficam (cada par já é válido sozinho) e os
    // grupos que sobraram voltam a aparecer como prontos para o sorteio.
    gravarPares: function (rodada, pares) {
      return banco().then(function (db) {
        var fila = Promise.resolve();
        for (var i = 0; i < pares.length; i += PARES_POR_LOTE) {
          (function (parte) {
            fila = fila.then(function () {
              var lote = db.batch();
              parte.forEach(function (p) {
                lote.set(colRodada(db, rodada, "pares").doc(p.avaliador), { alvo: p.alvo, criadoEm: agora() });
                lote.set(colRodada(db, rodada, "alvos").doc(p.alvo), { avaliador: p.avaliador, criadoEm: agora() });
              });
              return lote.commit();
            });
          })(pares.slice(i, i + PARES_POR_LOTE));
        }
        return fila;
      });
    }
  };

  /* =====================================================================
     Modo demonstração (localStorage), com aviso entre abas pelo evento "storage"
     ===================================================================== */
  var ouvintes = [];

  function ler(chave) {
    try { var b = raiz.localStorage.getItem(PREFIXO + chave); return b ? JSON.parse(b) : null; } catch (e) { return null; }
  }
  function gravar(chave, valor) {
    raiz.localStorage.setItem(PREFIXO + chave, JSON.stringify(valor));
    avisar();
  }
  function chaves(prefixo) {
    var lista = [];
    try {
      for (var i = 0; i < raiz.localStorage.length; i++) {
        var k = raiz.localStorage.key(i);
        if (k && k.indexOf(PREFIXO + prefixo) === 0) lista.push(k.slice((PREFIXO + prefixo).length));
      }
    } catch (e) { /* sem armazenamento */ }
    return lista.sort();
  }
  function avisar() { ouvintes.slice().forEach(function (f) { setTimeout(f, 0); }); }
  raiz.addEventListener("storage", function (ev) { if (!ev.key || ev.key.indexOf(PREFIXO) === 0) avisar(); });

  function ouvirDemo(calcular, aoMudar) {
    var ultimo;
    function verificar() {
      var valor = calcular();
      var json = JSON.stringify(valor);
      if (json !== ultimo) { ultimo = json; aoMudar(valor); }
    }
    ouvintes.push(verificar);
    setTimeout(verificar, 0);
    return function () { ouvintes = ouvintes.filter(function (f) { return f !== verificar; }); };
  }

  function lerPares(rodada) {
    return chaves("r:" + rodada + ":par:").map(function (av) { return { avaliador: av, alvo: ler("r:" + rodada + ":par:" + av).alvo }; });
  }

  var demo = {
    obterRodada: function () {
      var atual = ler("atual");
      if (atual && atual.rodada) return Promise.resolve(atual.rodada);
      var nova = L.novoIdRodada(Date.now());
      try { gravar("atual", { rodada: nova }); } catch (e) { return Promise.reject(e); }
      return Promise.resolve(nova);
    },
    novaRodada: function (atual) {
      var a = ler("atual");
      if (a && a.rodada !== atual) return Promise.reject(new Error("A rodada já foi trocada."));
      var nova = L.novoIdRodada(Date.now());
      try { gravar("atual", { rodada: nova }); } catch (e) { return Promise.reject(e); }
      return Promise.resolve(nova);
    },
    ouvirRodada: function (aoMudar) {
      return ouvirDemo(function () { var a = ler("atual"); return a ? a.rodada : null; }, aoMudar);
    },
    carregarGrupo: function (rodada, id) { return Promise.resolve(ler("r:" + rodada + ":grupo:" + id)); },
    salvarGrupo: function (rodada, id, doc) {
      try { gravar("r:" + rodada + ":grupo:" + id, doc); } catch (e) { return Promise.reject(e); }
      return Promise.resolve();
    },
    ouvirPar: function (rodada, id, aoMudar) {
      return ouvirDemo(function () {
        var p = ler("r:" + rodada + ":par:" + id);
        return p ? { avaliador: id, alvo: p.alvo } : null;
      }, aoMudar);
    },
    ouvirGrupos: function (rodada, aoMudar) {
      return ouvirDemo(function () {
        var grupos = {};
        chaves("r:" + rodada + ":grupo:").forEach(function (id) { grupos[id] = L.desserializar(ler("r:" + rodada + ":grupo:" + id), id); });
        return grupos;
      }, aoMudar);
    },
    ouvirPares: function (rodada, aoMudar) { return ouvirDemo(function () { return lerPares(rodada); }, aoMudar); },
    // Mesma garantia das regras do Firestore: par já existente recusa o lote inteiro.
    gravarPares: function (rodada, pares) {
      var existentes = lerPares(rodada);
      var conflito = pares.some(function (p) {
        return p.avaliador === p.alvo || existentes.some(function (e) { return e.avaliador === p.avaliador || e.alvo === p.alvo; });
      });
      if (conflito) return Promise.reject(new Error("Par já sorteado."));
      try { pares.forEach(function (p) { raiz.localStorage.setItem(PREFIXO + "r:" + rodada + ":par:" + p.avaliador, JSON.stringify({ alvo: p.alvo })); }); }
      catch (e) { return Promise.reject(e); }
      avisar();
      return Promise.resolve();
    }
  };

  var impl = modo === "firestore" ? fs : demo;
  raiz.EA_ARMAZENAMENTO = {
    modo: function () { return modo; },
    obterRodada: impl.obterRodada,
    novaRodada: impl.novaRodada,
    ouvirRodada: impl.ouvirRodada,
    carregarGrupo: impl.carregarGrupo,
    salvarGrupo: impl.salvarGrupo,
    ouvirPar: impl.ouvirPar,
    ouvirGrupos: impl.ouvirGrupos,
    ouvirPares: impl.ouvirPares,
    gravarPares: impl.gravarPares
  };
})(window);
