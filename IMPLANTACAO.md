# Implantação — do zero ao ar

Guia único. Quando o processo mudar, reescreva este arquivo; o histórico vai para o `CHANGELOG.md`.

A ordem importa: **Pages antes do merge** (senão a primeira publicação falha) e **regras antes do `config.js`** (senão o banco recusa as gravações e o painel salva só no navegador).

## 1. GitHub Pages (uma vez)

1. Em https://github.com/paineis-gerenciais/estrategia-processo, abra **Settings › Pages**.
2. Em **Build and deployment › Source**, escolha **GitHub Actions**.
3. Faça o merge do pull request na `main`. O workflow **publicar** testa, monta o `dist/` e publica.
4. Confira em **Actions › publicar** que ficou verde, e abra https://paineis-gerenciais.github.io/estrategia-processo/.

Sem o Firebase, o site já funciona em **modo demonstração** (aviso amarelo no alto: salva só no navegador).

## 2. Projeto Firebase

1. Em https://console.firebase.google.com/, **Adicionar projeto** → nome `estrategia-processo` (o Google Analytics não é necessário).
2. **Build › Firestore Database › Criar banco de dados** → modo **produção** → local `southamerica-east1` (São Paulo).
3. **Configurações do projeto (engrenagem) › Geral › Seus apps › `</>` (Web)** → apelido `painel` → **Registrar app** (sem Firebase Hosting).
4. Guarde o bloco `firebaseConfig` que aparece (apiKey, projectId, appId...). Não é segredo; quem protege os dados são as regras.
5. **Restrinja a chave** no Google Cloud Console: **APIs e serviços › Credenciais** → a chave "Browser key" → **Restrições de aplicativo: Sites** → adicione `https://paineis-gerenciais.github.io/*`.

## 3. Regras do Firestore (antes do `config.js`)

Recomendado, pela automação (vale para as próximas mudanças de regra):

1. No Google Cloud Console do projeto: **IAM e administrador › Contas de serviço › Criar conta de serviço** → nome `github-regras` → papéis **Administrador de regras do Firebase**, **Administrador de índices do Cloud Datastore** e **Consumidor do Service Usage** (o último deixa a ferramenta conferir se a API está ativa) → concluir → na conta, **Chaves › Adicionar chave › JSON** (baixa um arquivo).
2. No GitHub, **Settings › Secrets and variables › Actions**:
   - aba **Secrets**: `FIREBASE_SERVICE_ACCOUNT` = conteúdo inteiro do arquivo JSON (depois apague o arquivo do computador);
   - aba **Variables**: `FIREBASE_PROJECT_ID` = `estrategia-processo`.
3. Em **Actions › regras › Run workflow** (branch `main`). Ficou verde = regras no ar.

Alternativa rápida, só para a primeira vez: **Firestore Database › Regras**, cole o conteúdo de `firestore.rules` e **Publicar**.

## 4. Ligar o banco no painel

1. Troque `firebase: null` no `config.js` pelo bloco do passo 2.4 (modelo em `config.exemplo.js`), por um pull request. Pode mandar os valores para o Claude fazer o PR.
2. Depois do merge, abra o site: o aviso no alto passa a ser verde, **"Respostas salvas no banco"**.
3. Teste: entre como `teste`, confirme uma meta e veja **"Salvo"** no alto. No console, **Firestore Database › Dados**, deve aparecer `grupos/teste`.
4. Abra o site em outro computador ou celular, entre com o mesmo nome e confira que a meta aparece confirmada.

## 5. No dia da atividade

- Cada grupo usa um nome diferente (ex.: "Grupo 1" a "Grupo 6"). Nomes que só mudam acento, maiúsculas ou espaços são o mesmo grupo.
- Peça nomes como "Grupo 1", sem nomes de pessoas (a tela também avisa).
- Acompanhe pela tela do **Facilitador** (botão no alto): progresso de cada grupo, quem está em uso agora, telas e resultados de cada um.
- Um grupo aberto em dois computadores: só o primeiro edita; o outro vê em tempo real e assume sozinho se o primeiro sair (ou ficar 1 minuto sem internet).
  Se quem edita deixar a aba do painel escondida por mais de 5 minutos, o outro computador também assume.
- Ao terminar, peça que fechem a aba do painel: abas esquecidas abertas e visíveis continuam gastando a cota gratuita do Firebase.
- Para recomeçar um grupo do zero, apague-o na tela do Facilitador (digitando o nome) ou use outro nome.
- **Cópia de segurança:** como a tela do Facilitador não tem senha, qualquer pessoa com o link pode apagar grupos. Antes e durante a atividade, clique em **Exportar JSON** de tempos em tempos e guarde o arquivo.
  Para restaurar: **Facilitador › Importar JSON**, escolha o arquivo, confira a lista (novos, substituídos, em uso que ficam de fora) e **Importar**.
- Sem internet, o painel continua e guarda neste navegador; ao confirmar de novo com internet, grava no banco.

## Painel "Do escopo à avaliação" (`escopo-avaliacao/`)

Usa o mesmo Firebase e o mesmo `config.js`; não há passo novo no console.

1. Faça o merge do pull request. O workflow **regras** publica as regras novas (os dois painéis estão no mesmo `firestore.rules`) e o **publicar** põe o site no ar. Confira os dois verdes em **Actions**.
2. Abra https://paineis-gerenciais.github.io/estrategia-processo/escopo-avaliacao/ e veja o aviso verde **"Respostas salvas no banco"**.
3. Teste com dois aparelhos: entrem como `teste 1` e `teste 2`, preencham e concluam a parte 1. Num terceiro, clique em **Sou o facilitador** e em **Sortear**. Os dois aparelhos devem ir sozinhos para a parte 2. No fim, use **Nova rodada** para limpar a lista.

No dia:
- Abra a tela do facilitador no computador do projetor antes de os grupos entrarem. Se a turma anterior ainda aparece na lista, use **Nova rodada** antes de os grupos entrarem: quem estiver preenchendo numa rodada encerrada volta para a introdução.
- Só o facilitador deve abrir a tela do facilitador: cada tela aberta lê todas as gravações e gasta a cota gratuita do dia, que é a mesma do painel principal.
- Espere a maioria concluir a parte 1 antes de sortear. Quem concluir depois entra no **Sortear atrasados**, que precisa de pelo menos 2 grupos.
- Para guardar as respostas, use **Exportar PDF** (escolha "Salvar como PDF" na janela de impressão).
- Os dados de cada rodada ficam em `escopoRodadas/<rodada>` no console. Para apagar, só por lá.

## Depois da atividade

- Clique em **Exportar JSON** para guardar as respostas de todos os grupos e, se quiser, apague os grupos pela mesma tela.
  As travas antigas (coleção `travas`) somem junto com o grupo; as que sobrarem não guardam respostas e podem ser apagadas no console.
- Nos computadores compartilhados, a cópia local fica no navegador. Para limpar, use "Limpar dados de navegação" do site (ou uma janela anônima no dia).
- Mantenha o projeto no plano gratuito **Spark**, que não gera cobrança, ou crie um alerta de orçamento se mudar para o Blaze.

## Voltar uma versão

- Site: `git revert` do commit na `main` (o workflow republica).
- Regras: **Firestore Database › Regras › histórico**, ou reverta o commit de `firestore.rules`.
