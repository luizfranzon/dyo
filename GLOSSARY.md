# Dyo

Dyo (Dynamic Overlay) é uma ilha dinâmica presa à borda da tela, como um notch, que exibe o que está acontecendo no computador.

## Island

**Island**:
A superfície, presa a um Placement, onde as Activities são exibidas. Não conhece o significado de nenhuma Activity.
_Avoid_: Notch, overlay, barra, widget

**Idle**:
Estado de repouso da Island sem nenhuma Activity: uma barra legível na borda quando a Island está visível.
_Avoid_: Oculta, vazia, dormindo

**Compact**:
Estado da Island que mostra um resumo da Primary Activity e, havendo, um indicador da Secondary Activity.
_Avoid_: Mini, recolhida

**Expanded**:
Estado da Island que mostra o conteúdo por inteiro, em abas: Home, Mixer de som, Widgets e Notificações.
_Avoid_: Aberta, detalhada, full

**Compact de atenção**:
O Compact em tamanho maior, para uma Activity que espera uma resposta da pessoa. Não expande com o ponteiro.
_Avoid_: Popup, alerta, toast

**Display**:
Um monitor conectado ao computador, com a sua área útil (descontada a barra de tarefas).
_Avoid_: Tela, monitor, screen

**Tela cheia**:
Modo em que um app ocupa toda a área física de um Display, em modo exclusivo ou em uma janela sem bordas. A Island desse Display fica oculta enquanto houver um app nesse modo, mesmo atrás de outras janelas. Um app apenas maximizado não é tela cheia: a Island também se esconde, mas mostra o Compact de atenção por 5 s.

**Edge**:
A borda de um Display onde uma Island fica: cima, baixo, esquerda ou direita.
_Avoid_: Lado, posição

**Placement**:
Onde uma Island vive: um Display, uma Edge e o alinhamento ao longo dela (início, centro, fim). Cada Placement tem exatamente uma Island, e cada Display tem no máximo um Placement.
_Avoid_: Posição, slot, âncora

**Layout**:
O conjunto de Placements desejados; define quantas Islands deveriam existir e onde.
_Avoid_: Configuração, setup, arranjo

**Dormant Placement**:
Um Placement cujo Display não está conectado; não tem Island até o Display voltar.
_Avoid_: Placement inválido, órfão, desativado

**Dismiss**:
A operação da própria Island de encerrar uma Activity a pedido do usuário; só vale para Activities marcadas como dispensáveis.
_Avoid_: Fechar, remover, descartar

**Home**:
A primeira aba do Expanded: o Activity Slot, sempre presente, e os Widgets que o usuário colocar.
_Avoid_: Dashboard, painel, tela inicial

**Mixer de som**:
A aba do Expanded que ajusta o volume de cada app que tem áudio, um por linha.
_Avoid_: Equalizador, controle de volume, painel de som

**Widget**:
Um elemento que o usuário coloca e configura, e que permanece onde está, haja ou não algo acontecendo.
_Avoid_: Card, Activity, app, plugin

**Activity Slot**:
O lugar fixo na Home onde as Activities vivas aparecem e somem sozinhas; não pode ser tirado.
_Avoid_: Player, widget de mídia

**Slot**:
Um trecho livre de uma grade, onde um Widget pode ser solto.
_Avoid_: Espaço vazio, célula, placeholder

**Notification**:
Um aviso da própria Dyo sobre algo que aconteceu, guardado na aba Notificações.
_Avoid_: Alerta, toast, mensagem

**Customize**:
O modo de uma aba em que o usuário coloca, move, redimensiona e tira o que há na sua grade.
_Avoid_: Editar, configurar, personalizar

## Activities

**Activity**:
Algo que reivindica espaço na Island por um período, com identidade, prioridade e ciclo de vida (início, atualização, fim).
_Avoid_: Widget, card, notificação, evento

**Activity Source**:
A origem que cria uma Activity e é a única a responder por ela (por exemplo: mídia, timer, bateria).
_Avoid_: Produtor, provider, plugin, app

**Action**:
Uma operação que uma Activity Source oferece sobre a sua Activity e que o usuário pode acionar pela Island (por exemplo: pausar, pular).
_Avoid_: Botão, comando, callback

**Primary Activity**:
A Activity escolhida para ser exibida em uma Island em um dado momento; cada Island tem a sua, embora hoje todas escolham a mesma.
_Avoid_: Activity ativa, atual

**Secondary Activity**:
A segunda Activity em prioridade, indicada em Compact ao lado da Primary Activity.
_Avoid_: Activity menor, segunda Primary

**Pending Activity**:
Uma Activity viva que aguarda, por ter prioridade menor, a vez de ser a Primary ou a Secondary Activity.
_Avoid_: Fila, Activity em background

## Agentes

**Agent**:
Um assistente de código que roda no computador e informa à Dyo o que está fazendo: Claude Code ou Codex.
_Avoid_: IA, bot, assistente

**Agent Session**:
Uma conversa em andamento de um Agent em um projeto. Está trabalhando, pendente, concluída ou com falha.
_Avoid_: Chat, thread, terminal, tarefa

**Usage Window**:
Um período do limite de uma assinatura (5 horas ou 7 dias), com o percentual usado e o horário em que renova.
_Avoid_: Cota, crédito, saldo

## Mídia

**Media Session**:
A reprodução de um player qualquer do computador (Spotify, navegador, VLC…), como o sistema operacional a expõe.
_Avoid_: Player, Spotify, música

**Current Media Session**:
A Media Session que o sistema operacional elege como a atual; é a única que a Dyo acompanha.
_Avoid_: Sessão ativa, sessão principal

**Now Playing**:
A Activity que representa a Current Media Session, viva enquanto ela toca ou está pausada há pouco tempo.
_Avoid_: Media Activity, Spotify Activity, player
