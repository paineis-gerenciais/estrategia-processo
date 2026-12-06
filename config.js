/* Configuração desta instalação. Não é segredo: no Firebase, quem protege os dados são as regras (firestore.rules),
   e a chave é restrita ao endereço https://paineis-gerenciais.github.io/* no Google Cloud Console.
   Para voltar ao modo demonstração (salva só no navegador), troque o bloco "firebase" por null. */
window.EP_CONFIG = {
  firebase: {
    apiKey: "AIzaSyAeuzAB88lIEB0lpTOKLfMiRo7gUhSpPBE",
    authDomain: "estrategia-processo.firebaseapp.com",
    projectId: "estrategia-processo",
    storageBucket: "estrategia-processo.firebasestorage.app",
    messagingSenderId: "359045615456",
    appId: "1:359045615456:web:6d2cd8ce21c580a8a65805"
  },
  colecao: "grupos",
  // Tela 7 (Ligações, matriz metas × processos): false oculta para todos; true mostra.
  mostrarLigacoes: false
};
