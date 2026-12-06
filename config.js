/* Configuração desta instalação. Não é segredo: no Firebase, quem protege os dados são as regras (firestore.rules).
   Enquanto "firebase" for null, o painel roda em modo demonstração e salva só no navegador.
   Para ligar o banco, siga o IMPLANTACAO.md e troque null pelo bloco do console do Firebase (modelo em config.exemplo.js). */
window.EP_CONFIG = {
  firebase: null,
  colecao: "grupos"
};
