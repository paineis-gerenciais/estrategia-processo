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
- Para recomeçar um grupo do zero, use outro nome. Apagar respostas só pelo console do Firebase (**Firestore Database › Dados**).
- Sem internet, o painel continua e guarda neste navegador; ao confirmar de novo com internet, grava no banco.

## Depois da atividade

- Exporte ou anote o que quiser guardar e apague os documentos da coleção `grupos` no console (**Firestore Database › Dados**).
- Nos computadores compartilhados, a cópia local fica no navegador. Para limpar, use "Limpar dados de navegação" do site (ou uma janela anônima no dia).
- Mantenha o projeto no plano gratuito **Spark**, que não gera cobrança, ou crie um alerta de orçamento se mudar para o Blaze.

## Voltar uma versão

- Site: `git revert` do commit na `main` (o workflow republica).
- Regras: **Firestore Database › Regras › histórico**, ou reverta o commit de `firestore.rules`.
