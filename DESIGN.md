# Dyo

## Product
Ilha dinâmica presa à borda da tela no Windows. Permite consultar atividades, controlar a música atual e organizar widgets sem trocar de janela.

## Audience and voice
Quem usa mouse no desktop. Rótulos curtos em português brasileiro e horários de 24 horas.

## Mood
Discreta e musical. Evitar excesso de ícones e contornos de edição durante a reprodução.

## Brand
Fundo preto, texto branco e brilho suave derivado da capa. A interface usa Segoe UI Variable, corpo de 13 px e cantos livres de 18 px (16 px no Idle), com curvas côncavas de 12, 16 e 22 px junto à borda. Cores, tamanhos e movimento ficam em `src/shared/ui`.

## References
- Imagem 1 — aproveitar a hierarquia da música e a área lateral. Evitar que a arte de fundo prejudique a leitura.
- Imagem 2 — aproveitar a bandeja de widgets e o arraste. Reservar as linhas da grade para a edição.

## Constraints
- Idle de 120 × 28 px. Compact de 360 × 36 px com resumo da atividade.
- Expanded após 150 ms de hover, com Home, Mixer de som, Widgets e Notificações. A aba Notificações tem 432 px; o Mixer, 640 × 190 px. Altura de 190 px, ou 254 px em edição. Recolher 300 ms após a saída.
- Quando qualquer janela em um Display está maximizada ou em tela cheia, mesmo atrás de outras, a Island desse Display desliza para fora pela própria borda. Janelas que deixam o clique passar não contam. Bloquear hover e cliques desde o início da transição. Com movimento reduzido, ocultar imediatamente. Escondida, a Island não tem como ser revelada pelo ponteiro. Exceção: o Compact de atenção aparece por 5 s sobre um app apenas maximizado.
- Sem janela maximizada ou em tela cheia no Display, a Island fica visível e bloqueia a expansão por hover enquanto o app em foco oculta ou captura o ponteiro.
- Quando não resta no Display nenhuma janela maximizada ou em tela cheia (restauradas, minimizadas ou fechadas), a Island volta pela borda em Idle ou Compact, conforme a atividade atual. Se o Customize estava aberto, a Island volta à edição com o rascunho intacto.
- Ao alternar para outro monitor, a Island segue oculta enquanto houver janela maximizada ou em tela cheia no seu Display. Ao reaparecer ou quando o ponteiro é liberado, o hover exige uma nova entrada do ponteiro na Island.
- Uma fileira de até seis colunas de 96 px, intervalos de 8 px e altura útil de 132 px. A área de atividades da Home é fixa e ocupa de três a seis colunas. Relógio ocupa uma ou duas e Timer ocupa duas ou três.

## Decisions log
- 2026-12-13 — Na edição, exibir cinco widgets por vez. Setas e arraste horizontal percorrem o catálogo. Arrastar para cima leva o widget à grade. Cancelar e Concluir permanecem fixos.
- 2026-12-13 — Mostrar uma Home personalizada com quatro colunas para a música e duas para um widget. O padrão atual do app continua sendo apenas a área de atividades na Home.

- 2026-12-13 — Usar o Relógio ao lado do player na primeira composição aprovada.
- 2026-12-13 — Usar Inter no Pen como aproximação da Segoe UI. Reservar o azul para ações e ajustes e o brilho violeta para a música de exemplo.
- 2026-12-13 — Demonstrar o redimensionamento de 4 + 2 para 5 + 1 colunas. Encurtar a legenda do relógio para preservar a leitura em uma coluna.
- 2026-12-13 — Wallpaper 1920 × 1080 no Pen com o mesmo fundo noturno dos quadros do Dyo, sem a ilha, para servir de papel de parede. O topo escuro contrasta pouco com a ilha preta, mas mantém os ícones da área de trabalho legíveis.
- 2026-12-13 — Implementar o Mixer de som como segunda aba de todo Expanded, para ficar a um clique de qualquer lugar.
- 2026-12-13 — No Mixer, uma linha por app (sessões agrupadas pelo executável), como no mixer do Windows. Arrastar o volume de um app mudo tira o mudo e aplica.
- 2026-12-13 — Esconder os ícones de fila, fones e ajustes até terem função.
- 2026-12-13 — Trocar o fundo desfocado da música por um brilho com a cor extraída da capa, para a arte não atrapalhar a leitura.
- 2026-12-13 — O Customize edita um rascunho: Concluir salva; Cancelar, Esc ou trocar para uma aba sem grade descartam.
- 2026-12-13 — Animar com `motion` (o motor do Framer Motion, que só existe para React) e `solid-transition-group`. Com movimento reduzido no sistema, nada se anima.

- 2026-12-13 — Compact de atenção (360 × 132 px): quando um agente faz uma pergunta ou pede permissão, a Island cresce e mostra o card sem expandir. O hover não expande esse card, para os botões serem clicáveis; fechar no X volta ao Compact pequeno. Responder continua no terminal.
- 2026-12-13 — Com um app apenas maximizado, o Compact de atenção aparece por 5 s e some sozinho. Em tela cheia, inclusive sem bordas, não aparece, para não atrapalhar jogos.

## Open questions
- Incluir letras sincronizadas em uma versão futura?
