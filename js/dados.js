/* Dados da atividade "Da estratégia ao processo".
   Fontes:
   - Cadeia de valor: imagem "CADEIA DE VALOR CBM/MT – CORPO DE BOMBEIROS MILITAR"
     (slide 3 da apresentação da atividade). 8 macroprocessos, 25 processos.
   - Metas: Planejamento Estratégico do CBMMT 2022–2030 (PECBM-MT), assinado em
     29/05/2023, seção 5 (slide 2 da apresentação). 26 metas, 5 objetivos, 4 perspectivas.
   Os textos estão como nos slides. Para mudar a atividade, edite só este arquivo. */
(function (raiz) {
  "use strict";

  var cadeia = {
    titulo: "CADEIA DE VALOR CBM/MT – CORPO DE BOMBEIROS MILITAR",
    resultado: "Proteger vidas, patrimônio e meio ambiente",
    macroprocessos: [
      { id: "MP1", nome: "Gestão de Incêndios", processos: [
        { id: "P01", nome: "Combater Incêndio Urbano" },
        { id: "P02", nome: "Combater Incêndio Florestal" },
        { id: "P03", nome: "Responsabilização" }
      ] },
      { id: "MP2", nome: "Gestão da Segurança Contra Incêndio e Pânico", processos: [
        { id: "P04", nome: "Emitir Alvará de Segurança Contra Incêndio e Pânico" },
        { id: "P05", nome: "Emitir Alvará Provisório de Segurança Contra Incêndio e Pânico" },
        { id: "P06", nome: "Emitir Parecer Técnico" },
        { id: "P07", nome: "Credenciar Pessoa Jurídica" }
      ] },
      { id: "MP3", nome: "Operação de Resgate", processos: [
        { id: "P08", nome: "Realizar Socorros de Urgência" }
      ] },
      { id: "MP4", nome: "Operação de Busca e Salvamento", processos: [
        { id: "P09", nome: "Realizar Salvamento Aquático" },
        { id: "P10", nome: "Realizar Busca Subaquática" },
        { id: "P11", nome: "Realizar Salvamento Terrestre" },
        { id: "P12", nome: "Realizar Busca Terrestre" },
        { id: "P13", nome: "Realizar Salvamento em Altura" }
      ] },
      { id: "MP5", nome: "Gestão das Atividades da Defesa Civil", processos: [
        { id: "P14", nome: "Atuar no Desastre" },
        { id: "P15", nome: "Prevenir Desastre" },
        { id: "P16", nome: "Mitigar Transtorno à População afetada" }
      ] },
      { id: "MP6", nome: "Gestão de Produtos Perigosos", processos: [
        { id: "P17", nome: "Atender Ocorrências envolvendo Produtos Perigosos" },
        { id: "P18", nome: "Fiscalizar Emergências Envolvendo Produtos Perigosos" }
      ] },
      { id: "MP7", nome: "Gestão de Projetos Sociais", processos: [
        { id: "P19", nome: "Elaborar Projetos Sociais" },
        { id: "P20", nome: "Coordenar Projetos Sociais" },
        { id: "P21", nome: "Executar Projetos Sociais" }
      ] },
      { id: "MP8", nome: "Promoção de Atividades Comunitária", processos: [
        { id: "P22", nome: "Realizar Prevenções Diversas" },
        { id: "P23", nome: "Apoiar Instituição ou Pessoa" },
        { id: "P24", nome: "Realizar Lavagem de Pista" },
        { id: "P25", nome: "Ministrar Palestras ou Treinamentos" }
      ] }
    ]
  };

  var mapa = {
    titulo: "As 26 metas do planejamento estratégico, por perspectiva",
    fonte: "Fonte: Planejamento Estratégico do CBMMT 2022–2030 (PECBM-MT), assinado em 29/05/2023, seção 5. Valores de partida → alvo, todos com prazo em 2030.",
    perspectivas: [
      { id: "sociedade", nome: "Sociedade", objetivos: [
        { id: "O1", nome: "Objetivo 1 · Garantir o aumento dos serviços ao cidadão", metas: [
          { id: "M1", texto: "Ocorrências de APH: 33.763 → 42.929" },
          { id: "M2", texto: "Combate a incêndio: 6.182 → 6.756" },
          { id: "M3", texto: "Busca e salvamento: 7.831 → 8.560" },
          { id: "M4", texto: "Produtos perigosos: 494 → 779" },
          { id: "M5", texto: "Incêndios em vegetação: 5.900 → 9.305" },
          { id: "M6", texto: "Edificações regularizadas: 18.561 → 19.400" },
          { id: "M7", texto: "Efetivo de bombeiros: 1.326 → 3.408" },
          { id: "M8", texto: "Vagas preenchidas do QOS: 0 → 20" },
          { id: "M9", texto: "Unidades operacionais: 25 → 50" },
          { id: "M10", texto: "Condutores de viaturas operacionais: 321 → 493" }
        ] },
        { id: "O2", nome: "Objetivo 2 · Ampliar o relacionamento com a sociedade mato-grossense", metas: [
          { id: "M11", texto: "Atendimentos de integração comunitária: 27.595 → 51.000" },
          { id: "M12", texto: "Atendimentos em atividades educativas: 1.275 → 22.200" },
          { id: "M13", texto: "Escolas Militares Dom Pedro II: 3 → 5" },
          { id: "M14", texto: "Satisfação da sociedade: manter 97%" },
          { id: "M15", texto: "Divulgações nas mídias oficiais: 1.664 → 2.000" }
        ] }
      ] },
      { id: "processos", nome: "Processos internos", objetivos: [
        { id: "O3", nome: "Objetivo 3 · Garantir a eficácia dos processos", metas: [
          { id: "M16", texto: "Sistemas informatizados: 4 → 10" },
          { id: "M17", texto: "Metas estratégicas atingidas: 75% do plano" },
          { id: "M18", texto: "Instruções Técnicas de Ensino (ITE): 2 → 4" },
          { id: "M19", texto: "Reformas e ampliações: 0 → 7" },
          { id: "M20", texto: "Prazo de aquisição: 100 → 60 dias úteis" }
        ] }
      ] },
      { id: "aprendizagem", nome: "Aprendizagem e crescimento", objetivos: [
        { id: "O4", nome: "Objetivo 4 · Propiciar um ambiente organizacional favorável ao bem-estar e ao desenvolvimento profissional", metas: [
          { id: "M21", texto: "Bombeiros capacitados por ano: 400 → 458" },
          { id: "M22", texto: "Satisfação dos bombeiros com a instituição: 78,78% → 88%" },
          { id: "M23", texto: "Atendimentos preventivos de saúde integral: 2.650 → 6.867" }
        ] }
      ] },
      { id: "fiscal", nome: "Fiscal", objetivos: [
        { id: "O5", nome: "Objetivo 5 · Assegurar a eficácia orçamentária e financeira da Instituição", metas: [
          { id: "M24", texto: "Capacidade Operacional Financeira da Despesa (COFD): 85,98% → 90%" },
          { id: "M25", texto: "Recursos de fontes externas sobre o orçamento executado: 10% → 20%" },
          { id: "M26", texto: "Repasse da Taxa de Segurança Pública (TASEG): 50% → 100%" }
        ] }
      ] }
    ]
  };

  var dados = { cadeia: cadeia, mapa: mapa };
  if (typeof module === "object" && module.exports) module.exports = dados;
  else raiz.EP_DADOS = dados;
})(typeof window !== "undefined" ? window : globalThis);
