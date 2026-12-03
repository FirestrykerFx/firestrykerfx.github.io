# Central de Scripts

Aplicação estática em `index.html`, compatível com GitHub Pages e uso local. Versão: **3.4.1**.

## Desenvolvimento e verificação

Requisitos: Node.js 24, npm e Chromium. As tarefas na nuvem já são isoladas; use o checkout existente sem criar worktrees, salvo solicitação explícita.

```sh
npm ci
# Somente se não houver Chromium instalado:
npx playwright install chromium
npm test
npm run check:manifest
```

Os testes iniciam seu próprio servidor HTTP, bloqueiam serviços externos e usam contextos de navegador isolados. Se `/usr/bin/chromium` não existir, usam o navegador do Playwright; `CHROMIUM_PATH` permite escolher outro executável. Testes com backend simulado não validam Firebase real. O workflow de CI executa os mesmos testes no GitHub.

## Melhorias preparadas

- Idioma da interface independente do idioma dos documentos de OS/Teste Técnico. O padrão dos documentos continua sendo português. Alterar a opção em Conta ou no formulário persiste apenas essa preferência; scripts pessoais não são traduzidos.
- Telefone e dados essenciais obrigatórios por modelo. O Teste Técnico exige contato, relato e resumo. A cópia de questionários para pedir dados ao cliente continua disponível.
- Comparação com adições, alterações, remoções e movimentações por ID de card, com conteúdo anterior e posterior. Confirmações obsoletas são bloqueadas. Releituras remotas e transações protegem contra alterações concorrentes.
- Até três pontos locais de recuperação, conforme o espaço disponível, acessíveis em Conta. Se o conteúdo divergir, a sincronização preserva os dados locais e o backup na nuvem. A conta mostra o estado da sincronização. Snapshots excluem tokens de autenticação e configuração Firebase.
- Backup completo preserva áreas, comportamentos de variáveis, lixeira e preferências. Userscripts restaurados ficam desativados e não confiáveis; o conteúdo é preservado. O limite foi uniformizado em 60 scripts de até 100 KiB cada.
- Rótulos dinâmicos novos usam `APP_UI_MESSAGES` e `data-i18n`. O dicionário antigo permanece como compatibilidade para a interface existente, sem reconstruir o aplicativo.
- Correção dos horários de recorrência e soneca no fuso local.

## Atualizações e segurança

Depois de qualquer mudança no HTML, execute `npm run manifest` para atualizar o hash SHA-256 de `version.json`, e depois `npm run check:manifest`. O hash garante consistência dos bytes com o manifesto; não é uma assinatura independente do autor.

Leia [SECURITY_REVIEW.md](SECURITY_REVIEW.md) antes de considerar as regras candidatas de [firestore.rules](firestore.rules). As regras em produção não foram acessadas nem modificadas. Autorização no servidor, login Google e sincronização real precisam de validação adicional em projeto de testes; nenhuma credencial de produção é necessária para a suíte local.

## Comparação visual — 3.2.1

A revisão mostra cards lado a lado no computador e empilhados no celular, com área, aba, coluna e ícones para favoritos, tags, cópias e alarmes. Clientes e alarmes têm seleção individual; preferências mostram nomes e valores legíveis, sem JSON ou IDs internos.

Cards novos/alterados começam selecionados; exclusões e preferências exigem seleção explícita. Use a busca, “Selecionar exibidos”, “Limpar seleção” ou “Manter versão atual”. A estrutura mínima necessária acompanha os cards escolhidos; desmarcar uma exclusão preserva o card e impede a remoção da aba/área que o contém.

Na versão 3.3.0, a seleção aparece ao importar um backup completo ou restaurar um backup da nuvem ou um ponto de recuperação. Alterações desmarcadas preservam os dados atuais. O envio manual exige confirmação explícita da substituição do backup remoto.

Contadores de cópias sincronizam pelo maior valor local ou remoto, inclusive se os scripts estiverem diferentes. Datas e identificadores de dispositivo não decidem qual conteúdo prevalece. Alterações locais sobem automaticamente quando o conteúdo remoto continua igual ao último sincronizado. Se o remoto mudou ou ainda não há um ponto comum, cada cópia conserva seus textos até a ação explícita do usuário.

## Login Microsoft

1. No **Microsoft Entra → App registrations**, registre um aplicativo e escolha os tipos de conta relevantes para a equipe. Para aceitar contas pessoais Microsoft e contas de trabalho ou escola, escolha a opção que inclui contas pessoais e contas em qualquer diretório organizacional.
2. Em **Authentication → Add a platform → Web**, cadastre `https://central-de-scripts.firebaseapp.com/__/auth/handler`. Se o projeto usar outro `authDomain`, copie o endereço de callback indicado no Firebase. Em **Certificates & secrets**, crie um segredo e copie o **Value** junto com o **Application (client) ID** da tela de visão geral.
3. No mesmo projeto Firebase que já atende o login Google, ative **Microsoft** em **Authentication → Sign-in method** e informe o ID e o valor do segredo. Guarde o segredo exclusivamente no Firebase. Em **Authentication → Settings → Authorized domains**, confirme a presença de `firestrykerfx.github.io`. Para testes, adicione o host de homologação.
4. Compare as regras atuais com [firestore.rules](firestore.rules) em homologação. As regras candidatas permitem que uma sessão Microsoft use os dados do próprio UID e mantêm as permissões administrativas vinculadas a sessões Google verificadas. A publicação no GitHub não aplica regras nem modifica configurações de OAuth.
5. Para manter os scripts existentes, entre primeiro com Google e use **Minha Conta → Vincular conta Microsoft**. Depois, entre com Microsoft e confira que o UID é o mesmo no Firebase, que o backup em `users/{uid}/settings/app_data` pode ser restaurado e que a conta mantém acesso aos próprios dados. Uma conta Microsoft criada separadamente terá outro UID. Mantenha a opção de uma conta por e-mail no Firebase e valide o vínculo com uma conta de homologação.

Referências oficiais [Firebase Microsoft OAuth](https://firebase.google.com/docs/auth/web/microsoft-oauth), [vínculo de provedores no Firebase](https://firebase.google.com/docs/auth/web/account-linking) e [registro no Microsoft Entra](https://learn.microsoft.com/en-us/entra/identity-platform/quickstart-register-app).

## Imagens nos cards

Use o menu **⋮** do card para anexar, substituir ou remover uma imagem. Cada card aceita um PNG, JPEG ou WebP de até 20 MiB como entrada. Arquivos pequenos que já atendem aos limites são mantidos. Para as demais imagens, o navegador limita o lado maior a 1600 pixels, tenta PNG e usa WebP de alta qualidade ou dimensões menores quando necessário. Imagens reprocessadas podem perder detalhes, metadados ou animação.

A imagem fica no próprio card em `localStorage`, no documento existente do Firestore e nos backups JSON. O tamanho codificado de cada anexo fica em até 96 KiB. O aplicativo verifica um orçamento de 900 KiB para o documento completo antes de anexar ou enviar à nuvem, com margem para o limite de 1 MiB do Firestore. O espaço disponível depende dos demais scripts, imagens e históricos. Backups JSON contêm os anexos e podem ser abertos offline. [Limites do Firestore](https://firebase.google.com/docs/firestore/quotas)

## Login no Safari

Google e Microsoft usam a janela pop-up do Firebase Authentication. No Safari para Mac, se o navegador bloquear a janela, permita pop-ups para `firestrykerfx.github.io` em **Safari → Ajustes → Sites → Janelas pop-up**. Em iPhone ou iPad, confira a opção **Bloquear Pop-ups** nos ajustes do Safari. Abra a Central pela URL original em uma aba comum. [Orientação oficial do Firebase sobre armazenamento e login](https://firebase.google.com/docs/auth/web/redirect-best-practices).

## Login obrigatório e padrões privados N1 PF

A Central abre após a verificação do perfil ativo pelo Firebase. Google e Microsoft continuam disponíveis. Sair bloqueia a interface, inclusive os atalhos e o Dock. Os dados locais da instalação anterior ficam associados ao primeiro UID ativo que entrar neste navegador. Outros UIDs usam armazenamento separado.

Os padrões N1 PF ficam no documento privado `templates/n1_pf`. A equipe de operação precisa aplicar as regras candidatas [firestore.rules](firestore.rules) após validá-las com as regras que já estão em produção. Use o Firebase Admin SDK para atribuir a custom claim **`n1_pf: true`** somente aos UIDs autorizados, preservando as demais claims. Peça aos usuários que entrem novamente para obter um token atualizado. Sessões de administrador Google já verificadas têm acesso administrativo ao documento.

Em **Minha Conta → Publicar padrões N1 PF**, um administrador escolhe o JSON privado fornecido fora do repositório. Ao entrar, as contas autorizadas recebem as áreas ausentes automaticamente. **Minha Conta → Adicionar padrões N1 PF** também permite solicitar a importação. A base está dividida em Atendimento, Conectividade, Visitas e instalações, Conta e financeiro e Serviços e materiais. Repetir a operação preserva as áreas já adicionadas e suas edições locais. Os anexos podem ser adicionados depois nos cards.
