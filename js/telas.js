/* Desenho da cadeia de valor, do mapa estratégico e da matriz.
   Todo texto entra por textContent (nunca innerHTML), inclusive o nome do grupo. */
(function (raiz) {
  "use strict";

  function el(tag, props, filhos) {
    var n = document.createElement(tag);
    props = props || {};
    Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === "class") n.className = v;
      else if (k === "text") n.textContent = v;
      else if (k.slice(0, 2) === "on") n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    });
    (filhos || []).forEach(function (f) { if (f) n.appendChild(typeof f === "string" ? document.createTextNode(f) : f); });
    return n;
  }

  function svg(conteudo, classe) {
    var span = el("span", { class: classe || "", "aria-hidden": "true" });
    span.innerHTML = conteudo; // só desenhos fixos deste arquivo
    return span;
  }

  var CAMINHAO = '<svg viewBox="0 0 64 64" width="64" height="64"><rect x="2" y="2" width="60" height="60" rx="9" fill="#0a5fb4"/><rect x="5" y="5" width="54" height="54" rx="7" fill="#1478d4"/><g fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 13l26 27"/><path d="M18 11l26 27"/><path d="M15.5 15.5l3-3M20 20l3-3M24.5 24.5l3-3M29 29l3-3M33.5 33.5l3-3"/><path d="M10 47V38h28l4 4h12v5"/><path d="M10 41h28"/><rect x="43" y="40" width="7" height="4" fill="#fff" stroke="none"/></g><g fill="#fff"><circle cx="18" cy="48" r="4"/><circle cx="46" cy="48" r="4"/></g><g fill="#1478d4"><circle cx="18" cy="48" r="1.6"/><circle cx="46" cy="48" r="1.6"/></g></svg>';

  /* Cadeia de valor.
     opcoes.modo: "ver" | "selecionar" | "destacar"
     selecionar: opcoes.selecionados (array), opcoes.aoAlternar(id), opcoes.somenteLer (botões desativados)
     destacar: opcoes.semMeta (array de processos), opcoes.macrosSemMeta (array), opcoes.contagem(id) -> nº de metas */
  function cadeia(dados, opcoes) {
    var modo = opcoes.modo || "ver";
    var grade = el("div", { class: "cadeia-grade" });
    dados.cadeia.macroprocessos.forEach(function (mp) {
      var macroSem = modo === "destacar" && opcoes.macrosSemMeta.indexOf(mp.id) !== -1;
      var lista = el("ul", { class: "cadeia-processos" });
      mp.processos.forEach(function (p) {
        var item;
        if (modo === "selecionar") {
          var marcado = opcoes.selecionados.indexOf(p.id) !== -1;
          item = el("button", {
            type: "button", class: "processo processo-botao" + (marcado ? " marcado" : ""),
            "aria-pressed": marcado ? "true" : "false", "data-processo": p.id,
            disabled: !!opcoes.somenteLer,
            onclick: opcoes.somenteLer ? null : function () { opcoes.aoAlternar(p.id); }
          }, [el("span", { class: "marca", "aria-hidden": "true" }), el("span", { class: "processo-nome", text: p.nome })]);
        } else if (modo === "destacar") {
          var sem = opcoes.semMeta.indexOf(p.id) !== -1;
          var n = opcoes.contagem(p.id);
          item = el("div", { class: "processo " + (sem ? "destaque" : "apagado"), "data-processo": p.id }, [
            el("span", { class: "processo-nome", text: p.nome }),
            el("span", { class: "etiqueta", text: sem ? "sem meta" : n + (n === 1 ? " meta" : " metas") })
          ]);
        } else {
          item = el("div", { class: "processo", "data-processo": p.id }, [el("span", { class: "processo-nome", text: p.nome })]);
        }
        lista.appendChild(el("li", {}, [item]));
      });
      grade.appendChild(el("div", { class: "macro" + (macroSem ? " macro-sem" : ""), "data-macro": mp.id }, [
        el("h3", { class: "macro-nome", text: mp.nome }),
        macroSem ? el("p", { class: "macro-aviso", text: "Nenhum processo ligado" }) : null,
        lista
      ]));
    });

    var seta = el("div", { class: "cadeia-seta" }, [
      svg('<svg viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0.4,0.4 91,0.4 99.6,50 91,99.6 0.4,99.6" fill="#e9f4fd" stroke="#154177" stroke-width="1.6" vector-effect="non-scaling-stroke"/></svg>', "cadeia-seta-fundo"),
      grade
    ]);
    return el("div", { class: "cadeia cadeia-" + modo + (opcoes.somenteLer ? " somente-ler" : "") }, [
      el("div", { class: "cadeia-barra", text: dados.cadeia.titulo }),
      el("div", { class: "cadeia-corpo" }, [
        seta,
        el("div", { class: "cadeia-resultado" }, [svg(CAMINHAO, "cadeia-icone"), el("p", { text: dados.cadeia.resultado })])
      ])
    ]);
  }

  /* Mapa estratégico (como o slide 2).
     opcoes.modo: "ver" | "ligar" | "destacar"
     ligar: opcoes.estado, opcoes.aoClicar(metaId)
     destacar: opcoes.semProcesso (array de metas), opcoes.contagem(metaId) */
  function mapa(dados, opcoes) {
    var modo = opcoes.modo || "ver";
    var L = raiz.EP_LOGICA;

    function linhaMeta(m) {
      var conteudo = [el("span", { class: "meta-id", text: m.id }), el("span", { class: "meta-texto", text: m.texto })];
      if (modo === "ligar") {
        // ✓: confirmada sem processo; ✓✓: confirmada com processo; nada: ainda não confirmada.
        var marca = L.marcaMeta(opcoes.estado, m.id);
        var rotulo = marca === "✓✓" ? "Confirmada, com processo ligado" : marca === "✓" ? "Confirmada, sem processo" : "Ainda não confirmada";
        if (marca) conteudo.push(el("span", { class: "meta-marca" + (marca === "✓✓" ? " dupla" : ""), "aria-hidden": "true", text: marca }));
        return el("li", {}, [el("button", {
          type: "button", class: "meta meta-botao" + (marca ? " confirmada" : ""), "data-meta": m.id, "data-marca": marca,
          "aria-label": m.id + " " + m.texto + ". " + rotulo,
          onclick: function () { opcoes.aoClicar(m.id); }
        }, conteudo)]);
      }
      if (modo === "destacar") {
        var sem = opcoes.semProcesso.indexOf(m.id) !== -1;
        var c = opcoes.contagem(m.id);
        conteudo.push(el("span", { class: "meta-situacao " + (sem ? "alerta" : "feita"), text: sem ? "sem processo" : c + (c === 1 ? " processo" : " processos") }));
        return el("li", {}, [el("div", { class: "meta " + (sem ? "destaque" : "apagado"), "data-meta": m.id }, conteudo)]);
      }
      return el("li", {}, [el("div", { class: "meta", "data-meta": m.id }, conteudo)]);
    }

    function blocoPerspectiva(p) {
      var total = p.objetivos.reduce(function (s, o) { return s + o.metas.length; }, 0);
      var corpo = el("div", { class: "perspectiva-corpo" + (p.objetivos.length > 1 ? " duas-colunas" : "") });
      p.objetivos.forEach(function (o) {
        corpo.appendChild(el("div", { class: "objetivo" }, [
          el("h4", { class: "objetivo-nome", text: o.nome }),
          el("ul", { class: "metas" }, o.metas.map(linhaMeta))
        ]));
      });
      return el("section", { class: "perspectiva perspectiva-" + p.id, "aria-label": p.nome }, [
        el("h3", { class: "perspectiva-nome", text: p.nome + " · " + total + " metas" }),
        corpo
      ]);
    }

    var ps = dados.mapa.perspectivas;
    return el("div", { class: "mapa mapa-" + modo }, [
      el("p", { class: "titulo-slide mapa-titulo", text: dados.mapa.titulo }),
      el("div", { class: "mapa-grade" }, [
        el("div", { class: "mapa-esquerda" }, [blocoPerspectiva(ps[0])]),
        el("div", { class: "mapa-direita" }, ps.slice(1).map(blocoPerspectiva))
      ]),
      el("p", { class: "mapa-fonte", text: dados.mapa.fonte })
    ]);
  }

  /* Matriz metas × processos. */
  function matriz(dados, estado) {
    var L = raiz.EP_LOGICA;
    var macros = dados.cadeia.macroprocessos;
    var processos = L.listarProcessos(dados);
    var totalColunas = processos.length + 2;

    var linhaMacro = el("tr", { class: "cab-macro" }, [el("th", { scope: "col", class: "fixa canto", rowspan: "2", text: "Meta \\ Processo" })]);
    macros.forEach(function (mp, i) {
      linhaMacro.appendChild(el("th", { scope: "colgroup", colspan: String(mp.processos.length), class: "macro-cab" + (i % 2 ? " par" : "") + (mp.processos.length === 1 ? " unico" : ""), title: mp.nome, text: mp.nome }));
    });
    linhaMacro.appendChild(el("th", { scope: "col", rowspan: "2", class: "total-cab", text: "Total" }));

    var linhaProc = el("tr", { class: "cab-processo" });
    macros.forEach(function (mp, i) {
      mp.processos.forEach(function (p, j) {
        linhaProc.appendChild(el("th", { scope: "col", class: "proc-cab" + (i % 2 ? " par" : "") + (j === 0 ? " inicio-grupo" : "") + (mp.processos.length === 1 ? " unico" : ""), title: p.nome }, [el("span", { text: p.nome })]));
      });
    });

    var corpo = el("tbody");
    dados.mapa.perspectivas.forEach(function (persp) {
      persp.objetivos.forEach(function (o) {
        corpo.appendChild(el("tr", { class: "linha-objetivo" }, [el("th", { scope: "rowgroup", colspan: String(totalColunas), class: "fixa-texto" }, [el("span", { text: persp.nome + " — " + o.nome })])]));
        o.metas.forEach(function (m) {
          var ligados = L.processosDaMeta(estado, m.id);
          var tr = el("tr", { class: ligados.length ? "" : "sem-ligacao", "data-meta": m.id }, [
            el("th", { scope: "row", class: "fixa" }, [el("span", { class: "meta-id", text: m.id }), " ", el("span", { class: "meta-texto", text: m.texto })])
          ]);
          macros.forEach(function (mp, i) {
            mp.processos.forEach(function (p, j) {
              var sim = ligados.indexOf(p.id) !== -1;
              tr.appendChild(el("td", { class: (i % 2 ? "par" : "") + (j === 0 ? " inicio-grupo" : "") + (mp.processos.length === 1 ? " unico" : "") + (sim ? " ligado" : ""), "data-processo": p.id },
                sim ? [el("span", { class: "ponto", "aria-hidden": "true" }), el("span", { class: "sr-only", text: "ligado a " + p.nome })] : []));
            });
          });
          tr.appendChild(el("td", { class: "total" + (ligados.length ? "" : " zero"), text: String(ligados.length) }));
          corpo.appendChild(tr);
        });
      });
    });

    var rodape = el("tr", { class: "linha-total" }, [el("th", { scope: "row", class: "fixa", text: "Total de metas por processo" })]);
    processos.forEach(function (p, k) {
      var n = L.metasDoProcesso(estado, p.id).length;
      var mpIndex = macros.findIndex(function (mp) { return mp.id === p.macroprocesso; });
      var inicio = k === 0 || processos[k - 1].macroprocesso !== p.macroprocesso;
      var unico = macros[mpIndex].processos.length === 1;
      rodape.appendChild(el("td", { class: "total" + (n ? "" : " zero") + (mpIndex % 2 ? " par" : "") + (inicio ? " inicio-grupo" : "") + (unico ? " unico" : ""), text: String(n) }));
    });
    rodape.appendChild(el("td", { class: "total geral", text: String(L.totalLigacoes(estado)) }));

    return el("table", { class: "matriz" }, [
      el("caption", { class: "sr-only", text: "Ligações entre as 26 metas (linhas) e os 25 processos (colunas)" }),
      el("thead", {}, [linhaMacro, linhaProc]),
      corpo,
      el("tfoot", {}, [rodape])
    ]);
  }

  function resumo(itens) {
    return itens.map(function (i) {
      return el("div", { class: "resumo-item" + (i.alerta ? " alerta" : "") }, [el("strong", { text: String(i.valor) }), el("span", { text: i.rotulo })]);
    });
  }

  function dataHora(ms) {
    if (!ms) return "—";
    var d = new Date(ms);
    var dois = function (n) { return String(n).padStart(2, "0"); };
    return dois(d.getDate()) + "/" + dois(d.getMonth() + 1) + " " + dois(d.getHours()) + ":" + dois(d.getMinutes());
  }

  /* Lista do facilitador. linhas: resumos de EP_LOGICA.resumoGrupo; acoes: { abrir(id), resultados(id), apagar(id, nome, emUso) }. */
  function listaGrupos(linhas, acoes) {
    if (!linhas.length) return el("p", { class: "lista-vazia", text: "Nenhum grupo salvo ainda." });
    var corpo = el("tbody", {}, linhas.map(function (g) {
      return el("tr", { "data-grupo": g.id }, [
        el("th", { scope: "row", class: "grupo-nome", text: g.nome }),
        el("td", { class: "num", "data-rotulo": "Metas confirmadas" }, [
          el("span", { text: g.confirmadas + "/" + g.total }),
          el("span", { class: "mini-barra", "aria-hidden": "true" }, [el("span", { style: "width:" + Math.round(100 * g.confirmadas / g.total) + "%" })])
        ]),
        el("td", { class: "num", "data-rotulo": "Ligações", text: String(g.ligacoes) }),
        el("td", { "data-rotulo": "Última gravação", text: dataHora(g.atualizadoEmMs) }),
        el("td", { "data-rotulo": "Situação" }, [g.emUso ? el("span", { class: "chip chip-uso", text: "em uso agora" }) : el("span", { class: "texto-suave", text: "livre" })]),
        el("td", { class: "acoes" }, [
          el("button", { type: "button", class: "botao botao-pequeno", "data-acao": "abrir", onclick: function () { acoes.abrir(g.id); } }, ["Abrir telas"]),
          el("button", { type: "button", class: "botao botao-pequeno", "data-acao": "resultados", onclick: function () { acoes.resultados(g.id); } }, ["Resultados"]),
          el("button", { type: "button", class: "botao botao-pequeno botao-perigo", "data-acao": "apagar", "aria-label": "Apagar " + g.nome, onclick: function () { acoes.apagar(g.id, g.nome, g.emUso); } }, ["Apagar"])
        ])
      ]);
    }));
    return el("table", { class: "lista-grupos" }, [
      el("caption", { class: "sr-only", text: "Grupos salvos" }),
      el("thead", {}, [el("tr", {}, ["Grupo", "Metas confirmadas", "Ligações", "Última gravação", "Situação", "Ações"].map(function (t) { return el("th", { scope: "col", text: t }); }))]),
      corpo
    ]);
  }

  raiz.EP_TELAS = { el: el, cadeia: cadeia, mapa: mapa, matriz: matriz, resumo: resumo, listaGrupos: listaGrupos, dataHora: dataHora };
})(window);
