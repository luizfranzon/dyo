# Plano 0002: agentes de IA e uso das assinaturas

Design de referência: `dyo.pen`, quadro `Guide · Agentes e assinaturas` (node `XPtA7`).

## O que o design pede

| Peça | Onde | Colunas |
|---|---|---|
| Widget Agentes de IA | Home e Widgets | 2 a 3 (com 2, some o nome do agente e fica o projeto) |
| Widget Uso · Claude | Home e Widgets | 2 |
| Widget Uso · Codex | Home e Widgets | 2 |
| Widget Uso combinado | Home e Widgets | 3 |
| Activity de agente: aguardando, trabalhando, concluído | Activity Slot | 3 a 6 |

São três Widgets de uso porque o `board` não aceita dois itens do mesmo `kind`.

## De onde vêm os dados

| Dado | Claude Code | Codex |
|---|---|---|
| Estado das sessões | Hooks | Hooks |
| Uso de 5h e 7d | `rate_limits` no JSON da statusline | `account/rateLimits/read` do `codex app-server` |

- O `rate_limits` não chega aos hooks. Só a statusline o recebe, e só depois da primeira resposta de uma sessão. Sem sessão aberta, o número do Claude envelhece.
- A máquina já tem `statusLine` (`node ~/.claude/statusline-command.js`) e hooks do Orca e do RTK. A instalação da Dyo **soma** a eles, nunca substitui.
- O método do Codex foi confirmado no schema gerado pelo `codex-cli 0.177.4`. Classificar a janela por `windowDurationMins` (300 = 5h, 10080 = 7d), não pela posição primária ou secundária.
- Hooks novos do Codex precisam ser aprovados em `/hooks` antes de rodar.
- Nenhum dos dois documenta como abrir uma sessão existente. "Abrir sessão" só consegue **focar a janela do terminal** (no Windows Terminal, sem escolher a aba).

## Arquitetura

Duas fatias novas, sem import entre elas: `agents` (sessões, Activities, widget) e `usage` (limites, três widgets).

```
Claude/Codex ─ hook ─► dyo.exe hook <agente> ─► %LOCALAPPDATA%\Dyo\inbox\*.json
                                                        │
Rust observa a pasta e avisa ──► agent_events_drain ──► AgentSource (TS)
                                                        ├─► ActivityPublisher ─► Island
                                                        └─► subscribe ─► Widget
```

- **Rust só transporta** (ADR 0002). O modo `hook` grava o JSON cru, o horário e o PID da janela ancestral, e sai antes de iniciar o Tauri. Interpretar o evento é do TypeScript.
- Fila em disco em vez de porta HTTP: não abre porta local e não perde eventos enquanto o webview sobe. O TS descarta eventos velhos, e o Rust apaga cada arquivo depois de entregar (podem conter comandos).
- Hooks registrados com `async: true`, para nunca atrasar o agente. Ordenar pelo horário gravado, pois podem chegar fora de ordem.
- Uso do Claude: `dyo.exe statusline -- <comando original>` copia o stdin para a fila e executa o comando que já existia.
- Uso do Codex: um comando Rust abre o `app-server`, faz a leitura e devolve a resposta crua. Consultar ao abrir o Expanded e a cada 5 min.

### Estado de uma sessão

| Evento | Estado |
|---|---|
| `SessionStart` | registrada, sem linha no widget até o primeiro prompt |
| `UserPromptSubmit`, `PreToolUse`, `PostToolUse` | Trabalhando |
| `PermissionRequest` | Pendente |
| `Stop` | Concluído |
| `StopFailure` (só Claude) | Falhou |
| `Interrupt` | Parado (sai do widget) |
| `SessionEnd`, ou 30 min sem eventos | removida |

Eventos de subagente (`agent_id`) só contam quando pedem permissão.

### Prioridade das Activities

Referência atual: timer esgotado 200, Now Playing 100, timer rodando 50.

| Activity | Prioridade | Fim |
|---|---|---|
| Aguardando aprovação | 150 | quando a sessão volta a andar |
| Concluído ou falhou | 120 | 60 s, dispensável |
| Trabalhando | 40 | quando muda de estado |

Assim a música continua enquanto o agente trabalha, e só o pedido de aprovação ou o fim tomam o lugar dela.

### Mudança no contrato da Activity

A Island continua sem saber o que é um agente. `ActivityContent` ganha um campo opcional, só com dados:

```ts
readonly report?: {
  readonly origin: string;   // "Claude"
  readonly context: string;  // "dyo"
  readonly state: "waiting" | "working" | "done" | "failed";
  readonly elapsed: string;  // "Há 2 min", "1min 08s"
};
```

Com `report`, o `ActivityView` usa o layout do design (cabeçalho, título, descrição, rodapé com "Abrir sessão"). `IconName` ganha `claude` e `codex`, e `Tone` ganha `teal`.

### O que os textos conseguem dizer

O design mostra "Executando testes" e "42 testes passaram em 18 segundos". Os hooks não entregam esses resumos. O que dá para montar:

| Estado | Título | Descrição |
|---|---|---|
| Aguardando | Aguardando aprovação | "Claude pediu para executar `pnpm test`." (`tool_input`) |
| Trabalhando | Executando comando, Editando arquivo, Lendo (pelo `tool_name`) | `tool_input.description` ou o nome do arquivo |
| Concluído | Concluído | primeira linha de `last_assistant_message` |

## Compact de atenção

Quadros 24 a 26. É o que aparece quando um agente faz uma pergunta ou pede permissão: 360 × 132 px, com agente, projeto, até duas linhas de texto, tempo de espera, "Abrir sessão" e um X.

| Regra | Comportamento |
|---|---|
| Quando | a sessão está Pendente e o card não foi recolhido |
| Hover | não expande; clique fora dos botões expande |
| X | recolhe para o Compact pequeno. Não é Dismiss: a Activity continua viva |
| Várias pendências | a mais antiga, com "1 de 3" |
| Resposta no terminal | o card sai sozinho |
| App só maximizado | aparece por 5 s, uma vez por pergunta, e some |
| Tela cheia, exclusiva ou sem bordas | não aparece |

- Hoje `IslandController.updateConcealment` junta maximizado e tela cheia em `hideForApp`. Separar os dois: tela cheia é o monitor exclusivo, ou janela sem barra de título cobrindo o Display inteiro, e vale mais que "maximizada". Os dados já vêm do `DesktopSnapshot`.
- A pergunta chega como `PreToolUse` com `tool_name` `AskUserQuestion`, e o texto vem do `tool_input`.
- ⚠ Verificar na fase 0: se `AskUserQuestion` também dispara `PermissionRequest`, se o Codex tem um evento de pergunta, e como um jogo em janela sem bordas aparece no `DesktopSnapshot`.
- Entra na fase 4, junto com o termo no `GLOSSARY.md`.

## Fases

**0. Provas.** Gravar payloads reais dos hooks dos dois agentes (incluindo negar uma permissão e apertar Esc), o JSON da statusline e a resposta de `rateLimits/read`; testar o foco da janela do terminal.
Pronto quando: os payloads viram fixtures e cada ⚠ abaixo tem resposta.

- ⚠ `Interrupt` dispara ao negar permissão e ao apertar Esc, nos dois?
- ⚠ `StopFailure`, `SessionEnd` e `last_assistant_message` têm o formato esperado?
- ⚠ `codex` é `.cmd` no Windows? Como o Rust deve chamá-lo?
- ⚠ Hook assíncrono ainda enxerga o processo pai para achar a janela?

**1. Domínio `agents`.** Máquina de estados, ordenação por urgência, textos, expiração. Schemas Valibot.
Pronto quando: testes cobrem a tabela de eventos, com as fixtures da fase 0.

**2. Ponte.** `agents.rs`, modos `hook` e `statusline`, `agent_events_drain`, `agent_focus`, gateway Tauri e dublê em memória.
Pronto quando: um prompt real aparece no log da Dyo, e o agente não fica mais lento.

**3. Widget Agentes de IA.** Componente, `ItemSpec`, `TabContent`, ícones, tokens `--teal` (#78dfca) e `--amber` (#ffd184). Usar `--coral` e `--accent` já existentes em vez dos hex próximos do Pen.
Pronto quando: bate com o quadro em 2 e 3 colunas, com três sessões reais.

**4. Activities.** Campo `report`, layout no `ActivityView`, resumo no Compact, "Abrir sessão".
Pronto quando: um pedido de permissão toma o lugar da música e sai sozinho depois de aprovado.

**5. Fatia `usage`.** Domínio das janelas, dois adaptadores, três widgets. Cor âmbar só em 100%.
Pronto quando: os números batem com `/usage` do Claude e `/status` do Codex.

**6. Conectar.** O botão do widget instala hooks e statusline, com backup e sem apagar o que existe; o TS faz o merge, o Rust só lê e grava. Registrar o ADR 0007 (hooks como fonte), e os termos **Agent**, **Agent Session** e **Usage Window** no `GLOSSARY.md`.
Pronto quando: instalar duas vezes não duplica nada, e Orca e RTK continuam funcionando.

## Telas e estados no design

| Quadro | Conteúdo |
|---|---|
| 15, 16, 19, 20 | Home com agentes, aprovação, conclusão e em andamento |
| 17 | Compact com resumo (uso de 5h dos dois e total de sessões) |
| 18 | Compact com aprovação |
| 21 | Estados do widget de agentes |
| 22 | Estados dos widgets de uso |
| 23 | Estados das Activities e do Compact |

⚠ A tela 17 é um Compact sem nenhuma Activity em destaque, o que hoje não existe (sem Activity, a Island fica em Idle). Decidir na fase 4 como ele entra.

Ícones das marcas: `src/shared/ui/brand/{claude,codex}.svg`, já registrados como `data-icon="claude"` e `data-icon="codex"`. Os quadros do Pen usam os mesmos desenhos.

| Estado | O que fazer |
|---|---|
| Nenhuma sessão | "Nenhum agente ativo" |
| Integração não configurada | texto e botão "Configurar" |
| Mais de 3 sessões | mostra as 3 mais urgentes; o cabeçalho conta todas |
| Projeto com nome longo | reticências, com o nome inteiro no `title` |
| Sessão com falha | "Falhou" em `--danger` |
| Uso sem dados ainda (Claude) | "Abra uma sessão para ver o uso" |
| Uso lendo (Codex) | esqueleto, como no player |
| Uso desatualizado | número esmaecido e "há 3h" |
| Janela já renovada | "—", sem inventar 0% |
| Só uma janela (plano sem 5h) | uma coluna centralizada |
| Sem limites (chave de API) | "Sem limite de assinatura" |
| Uso combinado com um lado sem dados | o estado fica só naquela metade |
| Activity no Compact | ícone do agente, título e projeto |
| Terminal já fechado ao abrir | a ação some |

Dados de outra pessoa e permissões de acesso não se aplicam: o app é local e de um usuário. Hover e foco seguem os widgets atuais.

## Situação

Fases 1 a 6 implementadas. Diferenças em relação ao texto acima:

- A statusline é encadeada com `dyo.exe statusline | <comando original>`, e sem comando anterior usa `statusline --quiet`. O Rust só guarda leituras que trazem `rate_limits`.
- O `report` da Activity leva também título, descrição, posição, `attention` e as ações de abrir e recolher.
- `SessionEnd` é registrado sem `async`, para o processo não morrer antes de rodar.

Confirmado: o Claude Code 2.1.346 aceita todos os eventos registrados, inclusive `Interrupt`, e apenas ignora um nome desconhecido.

Falta conferir com uso real:

- se `Interrupt` dispara ao negar uma permissão e ao apertar Esc;
- se `AskUserQuestion` dispara `PermissionRequest`, e o formato de `PermissionRequest` nos dois agentes;
- o formato de `~/.codex/hooks.json` e dos payloads do Codex (os hooks precisam ser aprovados em `/hooks`);
- o foco da janela do terminal e a detecção de um jogo em janela sem bordas;
- os números de uso contra `/usage` e `/status`.

A tela 17 (Compact sem Activity em destaque) ficou fora.

## Decisões fechadas

1. **Claude usa "Configurar".** A Dyo não enxerga o login do Claude, só se a integração existe. "Conectar conta" (roda `codex login`) é só do Codex.
2. **Prioridades** 150, 120 e 40, como na tabela.
3. **Aprovar pela Island** fica fora. O design só tem "Abrir sessão", e o hook assíncrono não decide nada.

A Activity de conclusão do guia tem 424 px, largura que não existe na grade; vale a largura do Activity Slot.
