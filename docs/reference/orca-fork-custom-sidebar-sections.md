# Seções personalizadas na sidebar (fork)

<!-- updated: 2026-12-30 -->

Recurso só do fork `richarddaros/orca` (issue #10). Na lista **Projects** da
sidebar, o usuário cria seções com nome (por exemplo, "MCF") e coloca nelas
workspaces inteiros, na ordem que quiser. A atividade dos agentes nunca muda
essa ordem; os status continuam atualizando normalmente.

## Como usar

- **Criar uma seção:** botão `ListPlus` no topo da lista, antes de "Adicionar
  projeto". Ele não aparece na visão Activity, mas o espaço continua
  reservado para nenhum botão mudar de lugar.
- **Pôr um workspace numa seção:** clique direito no card › **Mover para
  seção**, ou **Nova seção com este workspace**.
- **Ordenar dentro da seção:** arraste o card dentro da própria seção, ou
  clique direito › **Subir na seção** / **Descer na seção**.
- **Arrastar para uma seção:** arraste o card de qualquer grupo (a lista, o
  Pinned ou outra seção) e solte entre os cards da seção, onde aparece a linha
  de inserção, ou sobre o título dela, para entrar no topo.
- **Arrastar para fora:** soltar um card de uma seção sobre a lista normal tira
  ele da seção.
- **Tirar da seção:** clique direito › **Tirar da seção**. O workspace volta
  para a lista normal.
- **Seção:** menu ⋯ do título › renomear, subir, descer ou apagar. Apagar não
  apaga nenhum workspace.

## Regras

- **Nada muda até o primeiro uso.** Enquanto ninguém cria seção nem mexe numa
  delas, o campo não existe no disco e a lista é a do upstream, inclusive o
  arrasto no Pinned. A primeira ação de seção lê o estado salvo do disco antes
  de gravar qualquer coisa.
- O **Pinned** é a primeira seção. Pin e Unpin continuam iguais e decidem quem
  está nele (`isPinned`). Depois do primeiro uso, a ordem dele passa a ser
  fixa: ele guarda a ordem que estava na tela, um Pin novo (inclusive por
  **Mover para seção › Pinned**) entra no fim, e
  arrastar dentro dele reordena o Pinned sem trocar o sort para Manual. Dá para
  renomear e mudar de lugar, mas não apagar. Renomear com o próprio nome padrão
  volta ao rótulo traduzido.
- Cada workspace fica em no máximo uma seção. Mover para uma seção personalizada
  um workspace fixado faz **Unpin** dele, porque o `isPinned` é compartilhado
  com o web e o celular.
- Um workspace criado a partir de outro (linhagem) aparece aninhado embaixo do
  de origem, dentro da mesma seção, sem virar membro. Os filhos ficam na ordem
  de criação, inclusive no Pinned depois do primeiro uso: nesse momento, dois
  filhos do mesmo pai podem trocar de lugar. Arrastar um filho dentro da seção
  não muda nada.
- Workspace arquivado ou escondido por filtro some da seção e volta para o
  mesmo lugar quando aparece de novo. Subir e descer pulam os escondidos.
- Seções vazias (sem cards visíveis) ficam ocultas por padrão na sidebar
  (`hideEmptyCustomSections = true`), mantendo até **1.000 seções** sem poluir
  a lista. Criar seção vazia na UI continua funcionando e todas as seções
  aparecem no submenu **Mover para seção** (com scroll `max-h-72` e filtro
  rápido quando há mais de 8 seções). Uma seção aceita até 500 workspaces; numa
  seção cheia, mover não faz Unpin nem muda nada. Com o Pinned cheio, um Pin
  novo aparece depois dos guardados, mas sem posição fixa.
- **Busca `Cmd+P`:** o nome da seção personalizada é indexado por worktree
  (isolado por host), permitindo encontrar worktrees ativos ou dormindo pelo
  nome da seção.
- **RPC local-only e CLI:** os métodos `customSections.{list,create,rename,delete,assign,unassign}`
  (acessíveis apenas no runtime local do dono, bloqueados para clientes
  pareados, mobile e teammates) e os comandos CLI `orca section list|create|rename|delete|assign|unassign --json`,
  `orca worktree sleep --worktree <selector> --json` e `--claude-profile <id|label|path>`
  (em `orca agent launch` e `orca worktree create` no modo terminal) permitem
  automação local sem vazar `customSidebarSections` para clientes pareados.
- Workspaces apagados continuam como chaves guardadas na seção; não aparecem e
  não atrapalham a ordem.
- **Arrasto entre grupos** (só depois do primeiro uso; antes disso o arrasto é o
  do upstream):
  - Soltar numa seção põe o card na posição da linha de inserção; no título, no
    topo. Vale também para seção vazia ou recolhida. Com vários cards
    selecionados, entram todos, na ordem do arrasto. Os filhos de linhagem vão
    junto com o pai, sem virar membros.
  - Entrar numa seção personalizada faz **Unpin**; entrar no Pinned faz **Pin**
    pelo mesmo caminho do upstream (vale também para folder workspaces e para o
    Pinned cheio) e guarda a posição solta.
  - Soltar um card de uma seção personalizada sobre um card ou título da lista
    normal tira ele da seção. No agrupamento por status, se o status de destino
    for outro, o status também muda, como já acontecia. Arrastar para fora do
    Pinned continua igual ao upstream: não faz Unpin, nem para os cards fixados
    que vierem numa seleção múltipla.
  - Entre dois cards, só vale a seção cujo card está a até 8 px do ponteiro; o
    vão logo abaixo do título de outro grupo continua desse grupo.
  - Soltar sobre os cards de uma seção ou do Pinned vale como drop na seção,
    mesmo no agrupamento por status, em que antes isso mudava o status para o
    do card de baixo. Soltar no meio de um card continua aninhando
    (linhagem), e os grupos de status continuam mudando o status.
  - Uma seção cheia (500) não aceita o drop e nada muda.
  - Uma seleção só de folder workspaces não mostra a linha de inserção nas
    seções personalizadas e o drop segue o upstream; no Pinned também não mostra
    a linha (a posição não é guardada) e continua sendo fixada pelo upstream.
  - Soltar onde não há linha sob o ponteiro, a até 6 px do último destino
    mostrado na prévia, usa esse destino.
  - Um filho de linhagem arrastado ou selecionado sozinho é um card como os
    outros: entra na seção como membro.
  - Soltar na lista uma seleção que saiu de uma seção tira da seção, entre os
    cards arrastados, todo membro de qualquer seção personalizada, nunca os
    fixados.
- Os cards de uma seção mostram o chip do projeto antes do título, como os do
  Pinned, porque uma seção mistura projetos mesmo no agrupamento por projeto.

## Pasta do worktree no card

Todo card de worktree git mostra um ícone de pasta e o nome da pasta do
checkout (por exemplo, `pinfish`). O caminho completo aparece ao passar o mouse.
Onde o nome entra depende do layout do card:

- **Layout padrão** (não compacto, sem o estilo experimental): na linha de baixo
  do título, antes do branch ou do "Detached HEAD". Um card que não tinha nada
  nessa linha passa a ter a linha só com a pasta. Quando falta espaço, a pasta e
  o branch truncam juntos, e a pasta encolhe mais depressa (peso 3 contra 1): ela
  perde mais em proporção, mas o branch também perde espaço.
- **Estilo experimental de card** (`experimentalNewWorktreeCardStyle`): na linha
  do título, depois do chip do projeto e antes do título. O estilo novo não tem a
  linha de baixo para um card sem identidade (o upstream centraliza o título
  nesse caso e testa isso), então a pasta não cria linha nem aumenta o card. O
  chip não encolhe: o nome cresce até 6rem e, se for maior, corta com `…`. Quem
  trunca primeiro é o título. Esse estilo vale também com o layout compacto
  ligado, porque o estilo experimental o sobrepõe.

Nos dois layouts o ícone é uma pasta amarela preenchida (`fill-status-warning` e
`text-status-warning`, o amarelo de "precisa de atenção" do tema: dourado no
claro, amarelo vivo no escuro) e o nome fica no cinza de sempre, para achar a
pasta no meio do texto do card sem disputar com o título. A cor é só do ícone,
em `worktree-card-folder-label.tsx`. O token é do tema, não uma cor crua do
Tailwind, porque o gate de design (`shadcn(no-raw-colors)`, em
`check:code-quality:changed`) barra cor crua em código novo; um preenchimento
translúcido (`/60`) ficou fosco demais nas capturas. O dourado do tema claro
(`#ca8a04`) fica por volta de 2,8 a 2,9 para 1 contra o fundo, um pouco abaixo
dos 3:1 que a WCAG pede para gráficos (estimativa, sem medição). Foi aceito de
propósito: o ícone é decorativo (`aria-hidden`) e o nome da pasta carrega a
informação. O ícone herda a cor de "atenção" do tema; quem retocar
`--status-warning` por motivo de alerta muda a pasta junto.

Quem desenha o card é o template do upstream
(`workspace-card/template/default-workspace-card.json`, desde o sync de
2026-11-03). A pasta entra nele por um elemento só do fork, `WorktreeFolder`
(`workspace-card/card-fork-parts.tsx`, somado ao registro em
`workspace-card/template/card-element-registry.ts`), nomeado duas vezes no JSON:
na linha do título do estilo novo (`besideTitle`, que dá o `max-w-24 shrink-0`)
e na linha de baixo do layout padrão. As condições são as variáveis
`worktreeFolder`, `folderUnderTitle` e `folderBesideTitle`, e `folderUnderTitle`
também conta em `metaLead` (e, por ele, em `hasMetaRow`). A regra mora no JSON.
No sync de 2026-11-26 o upstream apagou o caminho antigo do card
(`surface/worktree-card-header.tsx`, `metadata/worktree-card-meta-row.tsx` e
`surface/worktree-card-presentation.tsx`), que levava uma cópia da mesma pasta; o
que sobra é o template, protegido pelo `workspace-card/card-fork-parts.test.tsx`.
As linhas de worktree da sidebar dos bots (`place.compactLine`, do upstream)
forçam o estilo compacto, então não mostram a pasta.

Ao contrário do resto deste doc, isso não depende das seções: vale desde a
primeira abertura, em todo card git dos dois layouts, mesmo para quem nunca
criou uma seção.

- Vale para todo lugar que usa o mesmo card: a lista inteira (não só as
  seções), o quadro de status (board) e a lista de worktrees do painel de
  folder workspace.
- Folder workspaces já mostravam a pasta e continuam iguais nos dois layouts. O
  layout compacto, sem o estilo experimental, não muda e não mostra a pasta.
- O app do celular tem cards próprios e não muda. As seções chegam a ele pelas
  respostas do host (ver "No celular do próprio computador").

## No celular do próprio computador

O app do celular não muda. Ele agrupa as linhas do `worktree.ps` pelo `repoId` e
lê a lista de projetos de `mobileRelay.projectSections`; por isso o host serve
cada seção como um **projeto de mentira**. Só o celular deste computador
(`clientKind` `mobile` sem `pairedDeviceParentId`, o mesmo critério de
`isHostOwnPhone`) recebe isso. `repo.list`, o web pareado, os celulares
delegados, os desktops pareados e a CLI continuam como antes.

- `mobileRelay.projectSections` lista um projeto por seção com nome **e ao menos
  um membro**, antes dos projetos reais e na ordem guardada (`id`
  `custom-section:<id>`, com `path` próprio). Seções vazias (sem membros) são
  omitidas da projeção mobile. Projetos e setups do catálogo não mudam.
- `worktree.ps` troca `repoId` e `repo` das linhas membros pelo projeto da seção
  e põe `manualOrder` pela posição guardada (o primeiro membro tem o maior
  rank, porque o sort Manual do celular ordena do maior para o menor). Os filhos
  de linhagem acompanham o pai, como no desktop; membro fixado continua no
  Pinned; a cópia de mesmo id em outro host não se move. A troca vem antes do
  cálculo do snapshot e do delta de linhas, então o celular compara o que ele vê.
- O host casa a linha com o membro de duas formas, com e sem `local` como host,
  porque o `worktree.ps` omite o host de worktrees locais. Quando as duas
  grafias existem em seções diferentes, vale a que não tem host.
- Folder workspaces: o `worktree.ps` não manda o host das pastas, então só casam
  as pastas cuja chave guardada é `local|…` ou sem host. Uma pasta em outro host
  (`ssh:…|folder:…`) continua sob o projeto no celular.

O que não é igual ao desktop, **lido no código do app e não testado no
aparelho**:

- A ordem dentro da seção só vale com o sort Manual do celular; os outros sorts
  reordenam como em qualquer lista. Com a ordem de projetos por atividade
  (`recent`) as seções se misturam com os projetos reais. O Pinned do celular
  fica sempre primeiro, mesmo quando no desktop uma seção vem antes dele.
- Um projeto cujos workspaces estão todos em seções continua na lista como
  cabeçalho vazio. Os cards da seção não mostram o nome do projeto de origem, e a
  cor e o ícone do projeto no card e no cabeçalho ficam no padrão.
- **Excluir pelo celular um workspace que está numa seção.** O app lê o script de
  archive do projeto por `repo.hooks` com `id:<repoId>`, não acha o projeto da
  seção (`repo_not_found`) e, sozinho, pularia o script e excluiria. O host
  impede isso: o `worktree.rm` do próprio celular, sem rodar nem dispensar o
  script, é recusado com a falha de archive (`worktree_archive_hook_failed`,
  "outcome unverifiable") quando o projeto real tem script de archive, ou quando o
  host não consegue ler os hooks dele. O app mostra a falha e oferece "Delete
  Anyway", que dispensa o script de propósito (`allowFailedArchiveHook`). Projeto
  sem script exclui direto, e para rodar o script exclua pelo desktop. A guarda é
  `mobile-custom-section-removal.ts`, chamada no começo do `worktree.rm`.
  Limites da guarda, lidos no código e não testados no aparelho:
  - Ela decide pelas seções guardadas no momento do `worktree.rm`, e o
    `worktree.rm` não leva o `repoId` que o app mostrou. Se o card sai da seção no
    desktop com a confirmação já aberta no celular, o app ainda pergunta pelo
    projeto de mentira (`repo.hooks` com `id:custom-section:<id>`), pula o script
    e chama o `worktree.rm`; a guarda deixa passar porque o card já não está numa
    seção, e o script é pulado sem aviso para o usuário (o host só registra o
    aviso "archive hook skipped" no log). Há defesa possível: guardar por conexão,
    por poucos segundos, que o celular leu `repo.hooks` com um id `custom-section:`
    e recusar nesse intervalo. Não foi feita: exige um terceiro encaixe no
    upstream (`repo.hooks`) e estado em memória por conexão, não se verificou que a
    conexão do celular é estável entre as duas chamadas, e a janela pede que o
    próprio usuário tire o card da seção no desktop enquanto confirma a exclusão
    no celular. Outra defesa, sem encaixe novo no upstream nem estado por conexão:
    guardar em memória, por alguns minutos, a identidade de cada linha servida ao
    celular próprio sob uma seção (em `projectWorktreePsCustomSections`) e recusar
    também o card que não está numa seção agora mas foi servido como tal nesse
    intervalo; o falso positivo cai em "Delete Anyway". Também não foi feita.
  - O inverso também ocorre: um card posto numa seção depois de listado no projeto
    real, excluído com "Skip", é recusado com o texto de "não deu para verificar",
    e um toque em "Delete Anyway" resolve.
  - A mensagem que o app mostra começa com o texto genérico "Archive hook failed",
    mas o script não rodou; a nota do fork, no fim, diz o motivo.
  - `repo.hooks` não aceita host (nem o do app envia um). Um `repoId` registrado em
    dois hosts dá `selector_ambiguous`, e a guarda recusa o card de seção desse
    projeto mesmo que ele não tenha script; "Delete Anyway" resolve. Repo `ssh:`
    informa sem hooks, então passa.
  - Se o app da loja não tiver "Delete Anyway", o card de seção com script de
    archive só se exclui pelo desktop.
- Novo workspace: o composer do celular decide se um branch está ocupado pelos
  `repoId` das linhas que recebe, então o branch de um card de seção não conta
  como ocupado no projeto real. Quem barra é o host, que lista os worktrees do
  projeto (`runtime-worktree-create-git.ts`): com o reuso explícito do branch ele
  recusa com "Branch … is already checked out at …"; sem reuso ele considera o
  branch ocupado. Lido no código, não testado no aparelho.
- O detalhe do workspace casa o PR vinculado pelo `repoId`; num card de seção o PR
  do branch pode aparecer duas vezes. A issue vinculada não muda.
- Histórico de agentes: a aba do projeto de um card de seção cobre os workspaces
  da seção, não os do projeto real, e as sessões antigas de um workspace
  renomeado ou movido que esteja numa seção não casam (o app compara o `repoId`
  dos ids anteriores com o da linha).
- O filtro "Projetos" do celular passa a listar as seções e grava o id delas no
  filtro compartilhado com o desktop (`filterRepoIds`); o desktop descarta o id
  ao hidratar, então o filtro não volta igual. Filtrar um projeto real no
  celular esconde os membros dele que estão em seções.
- Recolher o cabeçalho de uma seção no celular grava `repo:custom-section:<id>`
  nos grupos recolhidos compartilhados com o desktop, que usa `custom-section:<id>`:
  o recolhido não vale nos dois lados, e a chave do celular fica guardada sem uso
  no desktop.
- O celular que monta a lista pelo feed da sidebar (`ORCA_SIDEBAR_INPUTS=main`)
  não recebe as linhas nas seções.

## Limitações conhecidas

- Arrastar para fora de uma seção não mostra linha de inserção: o card sai da
  seção ao soltar. Soltar num vão da lista, fora de qualquer card ou título,
  mantém o card na seção. O arrasto pelo board (HTML5) não conhece as seções.
- Uma seção cheia (500) ainda mostra a linha de inserção, mas o drop não muda
  nada.
- Com a opção que repete os fixados nos grupos, ou com a mesma seção em dois
  hosts, soltar sobre um card que fica fora dos grupos de arrasto segue o
  upstream (no agrupamento por status, muda o status).
- Folder workspaces não têm o menu de seção nesta entrega. Soltos no Pinned,
  são fixados pelo upstream mas não guardam a posição: entram no fim do Pinned.
- O fallback de `worktree-reveal-group-keys` não conhece as seções.
- Quanto a pasta e o branch truncam no card estreito não tem teste: depende de
  layout real, que o teste unitário não calcula e o e2e não mede. No estilo
  experimental, o chip da pasta foi conferido por captura de fixture (larguras
  de 220, 260, 288 e 440 px, título longo e pasta longa; claro e escuro a 288 e
  440 px), sem fixture versionada. O primeiro desenho do chip deixava encolher
  até o ícone e o título passava por cima; por isso ele não encolhe, e os
  testes prendem as classes `shrink-0` e `max-w-24` do chip.
- Largura estreita no estilo experimental: a sidebar nasce com 280 px e o mínimo
  é 220 px. Como o chip do projeto e a pasta não encolhem, o título é quem cede.
  A 260 px ele fica com 2 a 8 letras num projeto de nome longo (como
  `mcf-infra`); a 220 px, com 0 a 1. A pasta ficar sempre visível foi a escolha
  do dono. Se isso incomodar, a saída é esconder a pasta abaixo de uma largura.
- Um folder workspace guardado numa seção (só por estado editado à mão, já que o
  menu e o drop de seção excluem pastas) sai da lane de pastas antes de a
  linhagem ser calculada: um worktree filho dele não aninha sob ele e fica na
  raiz do projeto.
- Recolher uma seção vale para todos os hosts.
- Mover e subir uma seção contam o Pinned mesmo quando ele está escondido por
  não ter nenhum workspace fixado.

## Onde fica salvo

Só neste computador, no estado de interface do Orca desktop
(`customSidebarSections` em `PersistedUIState`, por perfil). O campo é local do
desktop: `FORK_LOCAL_UI_FIELDS` o tira do `ui.get` e do `ui.set` de clientes
pareados. O web pareado e os celulares delegados continuam mostrando o Pinned e
a lista normal de sempre; o celular do próprio computador recebe as seções (ver
a seção seguinte). O contrato do RPC `worktree.set` e o feed não mudam.

Mover um workspace para o WSL muda a chave dele; ele sai da seção e volta
para a lista normal.

## Código

Módulos do fork:

| Arquivo                                                                      | Papel                                                                                                                                           |
| ---------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/custom-sidebar-sections/custom-sidebar-sections-state.ts`        | Tipos, normalização e edições puras (criar, mover, apagar, reconciliar o Pinned)                                                                |
| `src/shared/custom-sidebar-sections/custom-section-plan.ts`                  | Encaixe na montagem da lista: `build` (plano de ocorrências com as seções), pastas e `emitPinnedGroup` (seções em volta do Pinned)              |
| `src/shared/custom-sidebar-sections/custom-section-order.ts`                 | Ordem dentro de uma seção: posição salva, filhos por criação, ordem de tela                                                                     |
| `src/renderer/src/store/slices/custom-sidebar-sections.ts`                   | Slice do store, ativação no primeiro uso, gravação, Pin/Unpin e `withCustomSectionsHydration`                                                   |
| `src/renderer/src/components/sidebar/custom-sections/`                       | Botão, diálogos, menu ⋯ da seção, menu do card e arrasto dentro da seção                                                                        |
| `src/renderer/src/components/sidebar/worktree-card-folder-label.tsx`         | Ícone (pasta amarela) e nome da pasta do worktree, sob o título (padrão) ou ao lado (novo)                                                      |
| `src/renderer/src/components/sidebar/workspace-card/card-fork-parts.tsx`     | Elemento `WorktreeFolder` do template do card, que desenha a pasta do worktree                                                                  |
| `src/renderer/src/components/sidebar/custom-sections/custom-section-drop.ts` | Arrasto entre grupos: alvo sob o ponteiro, linha de inserção, drop e saída para a lista                                                         |
| `src/shared/custom-sidebar-sections/mobile-section-projection.ts`            | Projeção pura: projeto de mentira por seção e troca do `repoId` das linhas                                                                      |
| `src/main/runtime/rpc/mobile-custom-sections.ts`                             | Lê as seções e aplica a projeção só ao celular do próprio computador                                                                            |
| `src/main/runtime/rpc/mobile-custom-section-removal.ts`                      | Recusa a exclusão pelo celular de card de seção sem rodar nem dispensar o script de archive; `withSectionRemovalGuard` embrulha o `worktree.rm` |

Pontos de encaixe em arquivos do upstream (conferir em todo sync que mexer neles):

| Arquivo                                                                                                                                                                    | Encaixe                                                                                                                                                                                                                                                                                       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/shared/sidebar-list/sidebar-row-plan.ts`                                                                                                                              | `customSidebarSections` nas entradas, `createCustomSectionPlan`, `renderableFolders`, `userSections.build` no lugar de `buildWorktreeOccurrencePlan`, `isPlacedOutsideGroups` no filtro, `userSections.emitPinnedGroup` no lugar de `emitPinnedGroup`. O arquivo está no limite de 300 linhas |
| `src/renderer/src/components/sidebar/worktree-list/listing/use-section-rows.ts`                                                                                            | `useCustomSidebarSectionsInput` e repasse ao `planSidebarRows`                                                                                                                                                                                                                                |
| `src/renderer/src/components/sidebar/worktree-list/listing/rendered-sidebar-worktree-order.ts`                                                                             | Mesma entrada, para a ordem dos atalhos de teclado                                                                                                                                                                                                                                            |
| `src/renderer/src/components/sidebar/worktree-list/rows/SectionHeader.tsx`                                                                                                 | `CustomSectionHeaderMenu` e seta de recolher das seções                                                                                                                                                                                                                                       |
| `src/renderer/src/components/sidebar/chrome/sidebar-header-actions.tsx`                                                                                                    | `CustomSectionHeaderSlot` antes de "Adicionar projeto" (com `inboxShowing`, oculta o botão mantendo `CustomSectionDialogHost` montado)                                                                                                                                                        |
| `src/renderer/src/components/sidebar/workspace-actions/context-menu/WorktreeContextMenuPopup.tsx`                                                                          | `CustomSectionCardMenuItems` depois de Pin/Unpin                                                                                                                                                                                                                                              |
| `src/renderer/src/components/sidebar/worktree-list/drag/use-status-mutations.ts`                                                                                           | `reorderCustomSectionByDrag` no início do `reorderWorktrees`                                                                                                                                                                                                                                  |
| `src/renderer/src/components/sidebar/worktree-list/drag/pointer-flush.ts`                                                                                                  | `previewCustomSectionDrop` logo depois da linhagem                                                                                                                                                                                                                                            |
| `src/renderer/src/components/sidebar/worktree-list/drag/pointer-commit.ts`                                                                                                 | `commitCustomSectionDrop` logo depois da linhagem                                                                                                                                                                                                                                             |
| `src/renderer/src/components/sidebar/worktree-list/drag/use-session.ts`                                                                                                    | `computeWorktreeGroupDrop` (qualquer grupo); `computeWorktreeStatusDrop` delega para ele                                                                                                                                                                                                      |
| `src/renderer/src/components/sidebar/worktree-list/drag/drop-commit-context.ts`, `use-drop-commit-context.ts`                                                              | Campo opcional `computeWorktreeGroupDrop` no contexto do drop                                                                                                                                                                                                                                 |
| `src/renderer/src/components/sidebar/worktree-list/rows/ProjectGroupNameDialog.tsx`                                                                                        | Prop opcional `nameLabel`; sem ela o rótulo continua "Group Name"                                                                                                                                                                                                                             |
| `src/renderer/src/components/sidebar/worktree-list/rows/item-row.tsx`                                                                                                      | `inPinnedSection` também nas seções `custom-section:*`, para o chip do projeto                                                                                                                                                                                                                |
| `src/renderer/src/components/sidebar/workspace-card/template/default-workspace-card.json`                                                                                  | Variáveis `worktreeFolder`, `folderUnderTitle`, `folderBesideTitle`, `folderUnderTitle` em `metaLead` e dois elementos `WorktreeFolder`                                                                                                                                                       |
| `src/renderer/src/components/sidebar/workspace-card/template/card-element-registry.ts`                                                                                     | `...CARD_FORK_PARTS` no registro de elementos                                                                                                                                                                                                                                                 |
| `src/renderer/src/store/index.ts`, `types.ts`, `testing/app-store-test-fixture.ts`                                                                                         | Registro do slice e `withCustomSectionsHydration` em volta do `createUISlice`, que hidrata o campo                                                                                                                                                                                            |
| `src/renderer/src/store/slices/ui/ui-slice-hydration-actions.ts`                                                                                                           | Fica igual ao upstream (no limite de 300 linhas); a hidratação do campo entra pela composição do store                                                                                                                                                                                        |
| `src/main/runtime/rpc/methods/workspaces/worktree-catalog-methods.ts`, `mobile-delivery/mobile-project-sections.ts`, `rpc-method-registry.ts`, `lazy-rpc-method-groups.ts` | Chamam a projeção em `worktree.ps` e `mobileRelay.projectSections`; o registro e o grupo lazy de `worktree.` embrulham `WORKTREE_METHODS` com a guarda do `worktree.rm` (o `workspaces/worktree.ts` fica igual ao upstream, no limite de 300 linhas)                                          |
| `src/shared/orca-profiles/persisted-ui-state-types.ts`, `remote-runtime/pairing/pairing-local-ui-fields.ts`                                                                | Campo persistido e bloqueio para pareados                                                                                                                                                                                                                                                     |
| `src/main/runtime/rpc/methods/client-state/ui-state-schema-parity-checks.ts`                                                                                               | Campo fora do schema do RPC                                                                                                                                                                                                                                                                   |
| `src/shared/wsl-move/wsl-move-ui-dispositions.ts`                                                                                                                          | Classificação do campo na migração para o WSL                                                                                                                                                                                                                                                 |
| `src/renderer/src/i18n/locales/en.json`, `pt.json`                                                                                                                         | Bloco `customSections`                                                                                                                                                                                                                                                                        |

O modo `ORCA_SIDEBAR_INPUTS=main` (chave escura, barrada no empacotamento) não
recebe as seções nas linhas da sidebar. O celular só as recebe pelo caminho
`worktree.ps` mais `mobileRelay.projectSections` (ver acima).

## Testes

- `src/shared/custom-sidebar-sections/*.test.ts`: ativar as seções não move
  nenhuma linha, em todos os agrupamentos; ordem fixa do Pinned; posição das
  seções; linhagem e irmãos por criação; membros escondidos; seção recolhida;
  seção cheia; arrasto dentro da seção e as edições puras.
- `src/renderer/src/store/slices/custom-sidebar-sections.test.ts`: nada é
  gravado antes do primeiro uso; leitura do disco antes da primeira gravação, e
  nenhuma gravação se ela falhar; Pin/Unpin ao mover; Pinned não apagável;
  arrasto assumido só nas seções; seção cheia não faz Unpin; eco de
  sincronização durante escrita; bloqueio no cliente web.
- `src/shared/custom-sidebar-sections/mobile-section-projection.test.ts`:
  membro, host local com e sem `local`, cópia em outro host, fixado, filhos de
  linhagem, seção em branco e sem membro (mesmo objeto de volta) e o catálogo
  que o celular lê com o schema dele.
- `mobile/src/worktree/custom-sections-phone-list.test.ts`: o `buildSections`
  real do app com as duas respostas projetadas (ordem do sort Manual, seção
  vazia, filho sob o pai). Roda com o vitest de `mobile/`, não com o da raiz.
- `src/main/runtime/rpc/mobile-custom-section-removal.test.ts`: a guarda recusa o
  card de seção (membro ou filho de linhagem) quando o projeto real tem script de
  archive ou os hooks não leem (também o card que está além da página padrão de
  200 linhas da listagem), e deixa passar com waiver, com `runHooks`, sem
  script, fora de seção, fixado, seletor que não é id, celular delegado, web e
  sem cliente; com `hostId` informado ela escolhe a cópia certa (e lê `local`
  como a linha sem host); o `worktree.rm` recusa antes de remover, remove depois
  do "Delete Anyway" e remove para web, delegado e sem cliente sem ler as linhas.
- `src/main/runtime/rpc/mobile-custom-sections.test.ts`: só o celular do próprio
  computador recebe a projeção; delegado, web e sem cliente não; os dois métodos
  RPC passam pela projeção.
- `src/main/runtime/rpc/methods/client-ui-fork-local-fields.test.ts`: o campo
  não entra pelo `ui.set` nem sai pelo `ui.get` de clientes pareados.
- `src/renderer/src/components/sidebar/custom-sections/custom-section-drop.test.ts`:
  drop num card de outra seção (antes do próximo membro guardado sob a linha,
  sem trocar pelo gêmeo de outro host), no título (topo, com a linha embaixo do
  título, inclusive com host no título), no título do Pinned (Pin pelo upstream)
  e não num status chamado "pinned", título de seção recolhida ou vazia, folder
  fora da seção (só o Pin do upstream), vão de outro grupo, ponteiro fora da
  sidebar (também acima ou abaixo dela), dentro da origem e antes do primeiro
  uso (fica com o upstream, sem linha de inserção), da seção para a lista (sai
  da seção, nunca um fixado), filhos de linhagem que não viram membros, drop no
  board (fica com o upstream), linhagem antes da seção, o limite exato de 8 px
  do vão, o alvo da prévia a até 6 px quando não há linha sob o ponteiro e a
  ordem de uma seleção múltipla, com filho de linhagem arrastado sozinho, drop em
  card do Pinned (fixa e guarda a posição sem mudar o status do card), título da
  lista (tira da seção), membro de outra seção numa seleção solta na lista,
  seção sem unidades de arrasto e seleção só de folder workspaces.
- `src/renderer/src/components/sidebar/custom-sections/custom-section-drag-reorder.test.ts`:
  o arrasto reordena por chave host-qualified (seção e Pinned) e move só a cópia
  arrastada, com o gêmeo de outro host no lugar; antes do primeiro uso e fora das
  seções, o arrasto fica com o upstream.
- `tests/e2e/custom-sidebar-sections-repo.ts`: preparo dos dois specs e2e abaixo
  (repo novo com N workspaces e gravação de metadados conferida no main). É
  cópia do fork dos helpers que o upstream apagou no sync de 2026-11-26.
- `tests/e2e/custom-sidebar-sections-drag.spec.ts`: no Orca real, com o mouse,
  arrasta da lista para o vão entre dois cards de uma seção, entre seções pelo
  título, do Pinned para uma seção (Unpin), da seção para a lista e para o
  Pinned entre dois fixados (Pin naquela posição), e confere o estado salvo; um
  segundo teste, no agrupamento por status, mostra que soltar sobre um card da
  seção não muda o status nem troca o sort para Manual, e que voltar para um card de outro status tira da
  seção e muda o status. Os testes emulam `prefers-reduced-motion`: na janela
  escondida, a animação de linhas do upstream congela e deixa cards sob o
  ponteiro.
- `src/renderer/src/components/sidebar/workspace-card/card-fork-parts.test.tsx`:
  compila o template padrão do upstream com o elemento `WorktreeFolder` real e
  as demais partes como stubs. O card padrão mostra a pasta antes do branch e do
  "Detached HEAD" e cria a linha de baixo num card que não tinha nada nela; o
  estilo novo mostra uma só pasta, depois do chip do projeto e antes do título,
  sem linha de meta e com as classes que a impedem de encolher; nos dois layouts
  o ícone é amarelo preenchido e o nome continua cinza; path vazio, compacto e
  folder workspace não mostram a pasta; nenhum nome do fork repete um elemento do
  upstream. Como a derivação do estilo (`compact` ou `new`) é do upstream, o
  teste parte do estilo já escolhido.
- `tests/e2e/custom-sidebar-sections.spec.ts`: no Orca real, com sort Recent,
  prova primeiro que a atividade reordena a lista normal e depois que a seção
  "MCF" criada pelo botão mantém a ordem escolhida; um segundo teste fecha e
  reabre o app e confere que a seção volta com o workspace; um terceiro, no
  agrupamento por projeto, confere que o card sem chip embaixo do projeto ganha
  o chip na seção e mostra o nome da pasta do worktree.
