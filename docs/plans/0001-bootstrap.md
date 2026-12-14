# Plano 0001: base de código da Dyo

Este plano foi fechado numa sessão de design (grilling) e deve ser executado numa sessão nova. Ele é autossuficiente: tudo o que foi decidido está aqui ou no `GLOSSARY.md`.

## Como usar este plano

1. Leia o `GLOSSARY.md` antes de escrever qualquer código. Os nomes do código vêm dele, em inglês, exatamente como estão lá.
2. Execute as fases em ordem. Cada fase termina com um **critério de pronto**. Não avance enquanto ele não passar.
3. Versões de pacotes **não** estão fixadas aqui. Use as últimas estáveis, conferindo com `pnpm view <pacote> version`.
4. Os pontos marcados com **⚠ Verificar** são fatos que não foram confirmados na documentação durante o design. Confira na documentação oficial antes de implementar.
5. **Não faça commits** sem o usuário pedir. Comite direto na `main` quando ele pedir, sem atribuição ao Claude.
6. Nunca use heredoc no shell. Crie arquivos sempre com a ferramenta de escrita.

## Ambiente já confirmado na máquina

- Windows 11
- Node v26.13.1. O Node 26 "Lithium" é a Active LTS atual. O Corepack **não** vem com o Node 26.
- pnpm 12.3.4
- Rust/cargo 1.100

## Decisões fechadas

| # | Tema | Decisão |
|---|---|---|
| 1 | Runtime | **Tauri v2**, com foco em Windows. Todo o código do projeto em TypeScript. **Rust só como ponte fina com o sistema operacional, sem regra de negócio.** |
| 2 | Arquitetura | **Fatias verticais** em `src/features/<fatia>/{domain,application,infrastructure,presentation}`, mais `src/shared/` (núcleo compartilhado) e `src/app/` (composition root). |
| 3 | Costura central | As fatias produzem **Activities** e a fatia `island` as exibe. O contrato vive em `src/shared/activity/`. **Uma fatia nunca importa outra.** |
| 4 | Conteúdo de uma Activity | Somente **dados estruturados** (título, subtítulo, progresso, ícone, artwork). Nunca componente de UI. A `island` decide como desenhar. |
| 5 | Exibição | Uma **Primary Activity** por Island, escolhida por prioridade. As demais ficam como **Pending**. |
| 6 | Estados da Island | **Idle** (notch mínimo, sempre visível), **Compact** e **Expanded** (aberto ao passar o mouse ou clicar). Em Expanded, a troca de Primary Activity é **adiada**. |
| 7 | Actions | São declaradas como dados. O clique é roteado **só para a Activity Source dona** da Activity. Clique numa Activity já encerrada é **descartado em silêncio**. |
| 8 | Dismiss | É uma operação **da própria Island**. Só vale para Activities com `dismissible: true`, e a origem é avisada. |
| 9 | UI | **SolidJS + Vite**, confinado às pastas `presentation/`. |
| 10 | Pacotes | **pnpm**, fixado via `packageManager`, com **Node 26 LTS** (`engines` + `.nvmrc`). |
| 11 | Fronteiras | Garantidas pelo **oxlint**, num `oxlint.config.ts` que **gera as regras a partir das pastas**. Nada de dependency-cruiser nem de plugins JS. |
| 12 | Testes | **Vitest** com testes ao lado do código e dois projetos: `unit` (node) e `ui` (happy-dom + `@solidjs/testing-library`). Portas testadas com **dublês em memória de verdade**, em vez de `vi.fn()`. Porta de tempo (`Clock`/`Scheduler`). **Cobertura mínima de 90%** só em `domain/` e `application/`. |
| 13 | Primeira Activity Source | A fatia **`media`**: **Now Playing** de **qualquer** player, lido da sessão de mídia do Windows (GSMTC) por uma ponte Rust. Não é só o Spotify, e não usa a Spotify Web API. |
| 14 | Ciclo de vida do Now Playing | Uma única Activity, que segue a **Current Media Session** eleita pelo Windows. **Pausada, continua viva** e encerra após **5 min** (configurável) ou quando a sessão fecha. É **dispensável** e **volta quando uma nova faixa começa a tocar**. |
| 15 | Posição | Na primeira versão: **uma única Island**, no **monitor principal**, **centralizada na borda de cima**, dentro da área útil do monitor. |
| 16 | Extensibilidade da posição | O domínio já modela **Display, Edge, Placement e Layout**, com **no máximo uma Island por Display**. O Layout vem de uma porta (`LayoutProvider`) com um padrão fixo. Configurações, vários monitores e outras bordas entram depois **só trocando o adaptador**. **Não implemente nada de vários monitores agora.** |
| 17 | Janela | **Uma janela Tauri por Island**, transparente, sem borda e sempre no topo. A **janela acompanha o tamanho da Island** em cada estado, então fora da Island não há janela e o clique passa naturalmente. A animação é feita por CSS dentro da janela. Tudo isso fica atrás da porta `IslandSurface`. |
| 18 | Convenções | DI **manual**, sem container nem decorators. `Result<T, E>` para erros esperados. **Valibot** na fronteira de `infrastructure/`. TypeScript no modo mais estrito, ESM. Aliases `@shared/*` e `@app/*` (sem `@features/*`). Código em inglês. |
| 19 | Qualidade | Scripts `verify` (corrige), `verify:ci` (só confere) e `check` (tudo). Pre-commit leve. CI no GitHub Actions em `windows-latest`. Recomendações para o VS Code. |

Pontos assumidos que o usuário não contestou:
- UI só em **pt-BR**, sem i18n agora.
- Identificador do app: `dev.dyo.app`.
- README curto, sem licença.

## Estrutura de pastas alvo

```
dyo/
├── .github/workflows/ci.yml
├── .vscode/{extensions.json,settings.json}
├── docs/
│   ├── adr/0001..0004-*.md
│   └── plans/0001-bootstrap.md          ← este arquivo
├── GLOSSARY.md
├── README.md
├── index.html
├── package.json  .nvmrc  tsconfig.json  vite.config.ts  vitest.config.ts
├── knip.json  .oxfmtrc.json  oxlint.config.ts
├── src-tauri/
│   ├── Cargo.toml  build.rs  tauri.conf.json
│   ├── capabilities/default.json
│   └── src/{main.rs, lib.rs, media.rs}
└── src/
    ├── app/
    │   ├── main.tsx                     ← entrada do Vite: chama compose() e renderiza
    │   ├── compose.ts                   ← composition root: o único lugar que instancia adaptadores
    │   └── config.ts                    ← valores padrão (tempo de pausa, tamanhos, Layout padrão)
    ├── shared/
    │   ├── kernel/{result.ts, brand.ts}
    │   ├── time/{clock.ts, scheduler.ts, system-clock.ts, system-scheduler.ts}
    │   ├── time/testing/{fake-clock.ts, manual-scheduler.ts}
    │   └── activity/{activity.ts, activity-publisher.ts, activity-feed.ts, in-memory-activity-channel.ts}
    └── features/
        ├── island/
        │   ├── domain/{edge.ts, display.ts, placement.ts, layout.ts, geometry.ts,
        │   │           island-state.ts, activity-queue.ts, selection-policy.ts}
        │   ├── application/{island-surface.ts, display-gateway.ts, layout-provider.ts,
        │   │                island-controller.ts}
        │   ├── infrastructure/{tauri-island-surface.ts, tauri-display-gateway.ts,
        │   │                   static-layout-provider.ts}
        │   └── presentation/{IslandView.tsx, IdleNotch.tsx, CompactView.tsx,
        │                     ExpandedView.tsx, icons.tsx, island.css}
        └── media/
            ├── domain/{media-session.ts, now-playing.ts}
            ├── application/{playback-gateway.ts, now-playing-source.ts}
            └── infrastructure/{tauri-playback-gateway.ts, media-session.schema.ts}
```

Os nomes de arquivo são sugestões. As fronteiras entre pastas são obrigatórias.

---

## Fase 0: ADRs e README

Crie `docs/adr/` no formato do skill `domain-modeling` (`ADR-FORMAT.md`). São quatro ADRs curtos:

1. **0001: Tauri v2 em vez de Electron, Electrobun e scriptc.**
   - O Electron foi rejeitado pelo peso, já que a Dyo fica sempre aberta.
   - O Electrobun era leve e 100% TS, mas as capacidades de overlay (transparência, sempre no topo, clique que passa) não foram confirmadas na documentação.
   - O scriptc é experimental, não tem GUI nem DOM, e a FFI dele não suporta o loop de janela do Win32 (callbacks sem retorno, sem struct por valor).
   - O Tauri tem a API de janela confirmada em TS (`setAlwaysOnTop`, `setDecorations`, `setIgnoreCursorEvents`, `setPosition`, `setSize`).
2. **0002: Rust apenas como ponte fina com o sistema operacional.** O Rust fica fora do oxc, do vitest e do knip, então nenhuma regra de negócio mora nele. A ponte só traduz eventos e comandos. A qualidade do Rust fica com `cargo fmt` + `clippy`.
3. **0003: Fronteiras de arquitetura garantidas por um `oxlint.config.ts` gerado.** O oxlint não tem `import/no-restricted-paths`. Os plugins JS (para usar `eslint-plugin-boundaries`) estão em alpha. O dependency-cruiser seria uma ferramenta extra. A solução escolhida foi `no-restricted-imports` + `overrides`, gerados lendo `src/features/`.
4. **0004: Sessão de mídia do Windows (GSMTC) em vez da Spotify Web API.** A Web API em modo de desenvolvimento, desde fevereiro de 2026, exige Premium do dono do app, limita a 5 usuários e a 1 Client ID por desenvolvedor, e os controles exigem Premium. Ela também exige login e funciona por polling. A GSMTC cobre qualquer player, não exige conta e funciona por eventos.

O README deve ser curto: o que é a Dyo, os pré-requisitos (Node 26, pnpm, Rust, WebView2), os comandos e links para o `GLOSSARY.md` e os ADRs.

**Pronto quando:** os quatro ADRs e o README existirem.

---

## Fase 1: Esqueleto do projeto e ferramentas

1. `git init` na branch `main`. `.gitignore` com `node_modules`, `dist`, `coverage`, `src-tauri/target` e `src-tauri/gen`.
2. `package.json`:
   - `"type": "module"`, `"private": true`;
   - `"packageManager": "pnpm@<versão instalada>"`, `"engines": { "node": ">=26" }`;
   - `.nvmrc` com `26`.
3. Dependências:
   - runtime: `solid-js`, `@tauri-apps/api`, `valibot`;
   - dev: `vite`, `vite-plugin-solid`, `typescript`, `@tauri-apps/cli`, `vitest`, `@vitest/coverage-v8`, `happy-dom`, `@solidjs/testing-library`, `oxlint`, `oxfmt`, `knip`, `simple-git-hooks`, `lint-staged`.
4. `pnpm tauri init`, ou a criação manual de `src-tauri/`, apontando o frontend para o Vite (`devUrl` http://localhost:1420, `frontendDist` `../dist`). Identificador `dev.dyo.app` e nome do produto `Dyo`.
5. `tsconfig.json`:
   - `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, `noImplicitOverride`, `noFallthroughCasesInSwitch`;
   - `verbatimModuleSyntax`, `isolatedModules`, `module`/`moduleResolution` `"ESNext"`/`"Bundler"`, `target` `ES2023`;
   - `jsx: "preserve"`, `jsxImportSource: "solid-js"`;
   - `paths`: `@shared/*` → `src/shared/*` e `@app/*` → `src/app/*`.
6. `vite.config.ts`:
   - `vite-plugin-solid`;
   - os mesmos aliases em `resolve.alias`;
   - `server.port 1420`, `strictPort`, `clearScreen: false`, e ignorar `src-tauri` no watcher, como no template oficial do Tauri.
7. `.oxfmtrc.json`: `sortImports` ligado. O resto fica no padrão.
8. `oxlint.config.ts` inicial, só com as categorias `correctness`/`suspicious` e os plugins `typescript`, `import`, `unicorn` e `vitest`. As fronteiras entram na Fase 2.
9. `knip.json`:
   - entry: `src/app/main.tsx`;
   - project: `src/**/*.{ts,tsx}`;
   - ignorar `src-tauri/**`.
   - ⚠ Verificar se os plugins do knip para vite e vitest detectam a config sozinhos.
10. `vitest.config.ts`, que estende a config do Vite:
    - `test.projects`:
      - `unit`: `environment: "node"`, include `src/{shared,features/*/domain,features/*/application}/**/*.test.ts`;
      - `ui`: `environment: "happy-dom"`, include `src/**/presentation/**/*.test.tsx`.
    - `coverage`: provider `v8`, com `thresholds` por glob para `src/features/*/domain/**`, `src/features/*/application/**` e `src/shared/**`, em 90% de linhas, funções, branches e statements.
    - ⚠ Verificar o formato atual de `test.projects` e dos thresholds por glob na documentação do Vitest.
11. Scripts:
    ```jsonc
    "dev": "tauri dev",
    "dev:web": "vite",
    "build": "tauri build",
    "build:web": "vite build",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "coverage": "vitest run --coverage",
    "format": "oxfmt",
    "format:check": "oxfmt --check",
    "lint": "oxlint",
    "lint:fix": "oxlint --fix",
    "knip": "knip",
    "verify": "oxfmt && oxlint --fix && knip",
    "verify:ci": "oxfmt --check && oxlint && knip",
    "rust:check": "cargo fmt --manifest-path src-tauri/Cargo.toml --check && cargo clippy --manifest-path src-tauri/Cargo.toml -- -D warnings",
    "check": "pnpm verify:ci && pnpm typecheck && pnpm coverage && pnpm rust:check"
    ```
    - A ordem do `verify` foi decidida assim: **formata → lint com correção → knip**. O knip roda **sem `--fix`**, porque ele apagaria exports e portas criadas para extensão.
    - ⚠ Verificar a sintaxe da CLI do oxfmt (se `oxfmt` sem argumentos formata o projeto e se `--check` é o nome da flag).
12. Pre-commit: `simple-git-hooks` com `pre-commit: pnpm lint-staged`. O `lint-staged` roda `oxfmt` e `oxlint --fix` só nos arquivos staged.

**Pronto quando:** `pnpm verify`, `pnpm typecheck`, `pnpm test` (pode passar sem testes, com `--passWithNoTests` se precisar) e `pnpm tauri dev` abrindo uma janela em branco funcionarem.

---

## Fase 2: Fronteiras da arquitetura no `oxlint.config.ts`

O `oxlint.config.ts` lê `src/features/` com `fs.readdirSync` e gera um bloco em `overrides` para cada combinação de **fatia × camada**. Ao criar uma fatia nova, não é preciso mexer na config.

Regras de `no-restricted-imports`:

| Arquivos | Proibido importar |
|---|---|
| `src/features/<X>/domain/**` | `../application`, `../infrastructure` e `../presentation` da própria fatia; qualquer outra fatia; `@app/*`; `solid-js`; `@tauri-apps/*`; `valibot` |
| `src/features/<X>/application/**` | `infrastructure` e `presentation` da própria fatia; outras fatias; `@app/*`; `solid-js`; `@tauri-apps/*`; `valibot` |
| `src/features/<X>/infrastructure/**` | `presentation` da própria fatia; outras fatias; `@app/*`; `solid-js` |
| `src/features/<X>/presentation/**` | `infrastructure` da própria fatia; outras fatias; `@app/*`; `@tauri-apps/*` |
| `src/shared/**` | `src/features/**`, `@app/*`, `solid-js`, `@tauri-apps/*`, `valibot` |
| `src/app/**` | livre (é o composition root) |

Cuidados:
- As **opções de uma regra num override substituem as anteriores**, não se somam. Por isso cada bloco gerado precisa conter **todos** os padrões que se aplicam àquele glob.
  - ⚠ Verificar no oxlint se o merge de `overrides` funciona igual ao ESLint.
- Os padrões casam com o **texto do import**, não com o caminho resolvido. Cubra imports relativos que sobem de pasta (`../../media/...`) e os por alias. Como não existe alias `@features/*`, a fuga de uma fatia só pode acontecer por caminho relativo.
- Escreva a função geradora como uma função pura, por exemplo `buildBoundaryOverrides(slices)`, num arquivo à parte. O `oxlint.config.ts` só a chama. Isso permite testá-la com o Vitest.
  - ⚠ Verificar se o `oxlint.config.ts` aceita importar um módulo local.

**Pronto quando:** criar de propósito, num arquivo temporário, **cada tipo de violação da tabela** (fatia → fatia, domain → solid-js, application → infrastructure etc.) faz o `pnpm lint` falhar, e o `pnpm lint` passa depois de apagar o arquivo. Registre essa verificação num teste da função geradora.

---

## Fase 3: Núcleo compartilhado (`src/shared/`)

TS puro, sem dependências.

1. `kernel/result.ts`: `Result<T, E>` = `{ ok: true; value: T } | { ok: false; error: E }`, com os helpers `ok()` e `err()`. Só o necessário, sem biblioteca.
2. `kernel/brand.ts`: um tipo `Brand<T, Name>` para ids (`ActivityId`, `SourceId`, `ActionId`, `DisplayId`).
3. `time/`:
   - `Clock` (`now(): number`) e `Scheduler` (`schedule(delayMs, fn): Cancel`);
   - as implementações de sistema;
   - em `time/testing/`, `FakeClock` e `ManualScheduler` com `advanceBy(ms)`.
4. `activity/`, o contrato central. Esboço:

   ```ts
   export interface ActivityContent {
     readonly title: string;
     readonly subtitle?: string;
     readonly status?: string;                 // ex.: "Pausado"
     readonly progress?: { readonly current: number; readonly total: number };
     readonly icon?: IconName;                 // nome de ícone conhecido pela island
     readonly artwork?: string;                // URL/data URL de imagem
   }

   export interface ActionDescriptor {
     readonly id: ActionId;
     readonly label: string;
     readonly icon?: IconName;
   }

   export interface Activity {
     readonly id: ActivityId;
     readonly source: SourceId;
     readonly priority: number;                // maior vence; empate → a mais recente
     readonly dismissible: boolean;
     readonly content: ActivityContent;
     readonly actions: readonly ActionDescriptor[];
   }

   // Lado das Activity Sources
   export interface ActivityPublisher {
     start(activity: Activity): void;
     update(activity: Activity): void;
     end(id: ActivityId): void;
     onActionInvoked(source: SourceId, handler: (id: ActivityId, action: ActionId) => void): Unsubscribe;
     onDismissed(source: SourceId, handler: (id: ActivityId) => void): Unsubscribe;
   }

   // Lado da Island
   export interface ActivityFeed {
     subscribe(listener: (activities: readonly Activity[]) => void): Unsubscribe;
     invokeAction(id: ActivityId, action: ActionId): void;   // Activity encerrada → descarta em silêncio
     dismiss(id: ActivityId): void;                           // só se dismissible; encerra e avisa a origem
   }
   ```

   - São duas portas separadas, pela segregação de interfaces. As fontes só enxergam o `ActivityPublisher` e a Island só o `ActivityFeed`.
   - `InMemoryActivityChannel` implementa as duas. Ele é o adaptador real em produção e também o dublê nos testes.
   - `IconName` é uma união fechada de strings definida no `shared` (`"music" | "play" | "pause" | "next" | "previous"`), e a `island` a mapeia para SVGs. Isso mantém o conteúdo livre de UI.

**Pronto quando:** houver testes unitários do `InMemoryActivityChannel` cobrindo:
- start, update e end;
- roteamento de Action só para a origem dona;
- Action em Activity encerrada sendo descartada;
- Dismiss que respeita `dismissible` e avisa a origem.

---

## Fase 4: Fatia `island`

### Domain (funções puras, testadas sem DOM)

- `edge.ts`: `Edge = "top" | "bottom" | "left" | "right"` e `Alignment = "start" | "center" | "end"`.
- `display.ts`: `Display { id, isPrimary, bounds, workArea, scaleFactor }`.
- `placement.ts` / `layout.ts`:
  - `Placement { display: DisplayRef, edge, alignment }`, onde `DisplayRef = "primary" | DisplayId`;
  - `Layout = readonly Placement[]`, com a invariante de **no máximo um Placement por Display** (validar ao construir);
  - `resolveLayout(layout, displays)` devolve os Placements ativos. Placement com Display ausente vira Dormant. Se nada sobrar, assume o padrão no Display principal.
  - Implemente essa resolução porque ela é barata e pura, mas **nada de vários monitores na infraestrutura agora**.
- `geometry.ts`: `islandBounds(state, placement, display, sizes)` devolve o retângulo da janela.
  - Leva em conta a Edge (nas laterais, largura e altura se invertem), o alinhamento e a **workArea**.
  - Teste com tabela para as 4 Edges × 3 alinhamentos.
- `island-state.ts`: a máquina de estados **Idle / Compact / Expanded**.
  - Eventos: `activitiesChanged`, `pointerEntered`, `pointerLeft`, `clicked`.
  - Regras:
    - sem Primary Activity → Idle;
    - com Primary Activity → Compact;
    - hover (com intenção, por exemplo 150 ms via `Scheduler`) ou clique → Expanded;
    - saída do mouse (com atraso, por exemplo 300 ms) → Compact;
    - **em Expanded, a troca de Primary Activity fica pendente** e é aplicada ao recolher;
    - se a Primary Activity **encerrar** enquanto está Expanded, a troca é imediata, porque não há o que preservar.
- `activity-queue.ts` + `selection-policy.ts`:
  - `ActivitySelectionPolicy` escolhe a Primary entre as Activities vivas;
  - política padrão: maior `priority`, e no empate a mais recente;
  - as demais são Pending.
  - Uma política é por Island, para permitir filtros no futuro. Hoje há uma só.

### Application

- Portas:
  - `IslandSurface`: `show()`, `hide()`, `setBounds(rect)`. A janela acompanha o tamanho do estado.
  - `DisplayGateway`: `getDisplays()` e `onDisplaysChanged(cb)`.
  - `LayoutProvider`: `getLayout()` e `onLayoutChanged(cb)`.
- `IslandController`, o caso de uso que orquestra:
  - assina o `ActivityFeed`, o `DisplayGateway` e o `LayoutProvider`;
  - alimenta a máquina de estados;
  - calcula a geometria e chama o `IslandSurface`;
  - expõe para a apresentação um **view model observável** (`subscribe(listener)`) com estado, Primary Activity e `can dismiss`;
  - recebe as intenções da UI: `pointerEntered`, `pointerLeft`, `clicked`, `invokeAction` e `dismiss`.
- Ordem ao **expandir**: chama `setBounds` com o tamanho de Expanded **antes** de a UI animar. Ao **recolher**: a UI anima e só depois vem o `setBounds` com o tamanho menor. A UI avisa o controller quando a transição termina (`transitionEnded`).

### Infrastructure

- `TauriIslandSurface`: controla a janela atual (`getCurrentWindow()`) com `setPosition`, `setSize`, `show` e `hide`.
  - Converta corretamente entre pixels lógicos e físicos, usando o `scaleFactor` do monitor.
  - ⚠ Verificar se `PhysicalPosition`/`LogicalPosition` são os tipos certos no Tauri v2.
- `TauriDisplayGateway`: `primaryMonitor()` / `availableMonitors()` mapeados para `Display`, com eventos de mudança.
  - ⚠ Verificar se o tipo `Monitor` do Tauri v2 expõe `workArea`. Se não expuser, a ponte Rust deve fornecer isso.
  - ⚠ Verificar se existe um evento de mudança de monitores. Se não existir, reaja a `onScaleChanged`/`onMoved` e reconsulte, sem polling contínuo.
- `StaticLayoutProvider`: devolve o Layout padrão de `config.ts`, que é `[{ display: "primary", edge: "top", alignment: "center" }]`. É o ponto de encaixe para uma futura fatia `settings`.

### Presentation (Solid)

- `IslandView` recebe o controller (por prop ou contexto criado no `app/`) e converte o view model em signal com `from()`.
- `IdleNotch`, `CompactView` (ícone, título curto, progresso) e `ExpandedView` (conteúdo completo, botões das Actions e Dismiss quando `dismissible`).
- `icons.tsx` mapeia `IconName` para SVG.
- `island.css`:
  - fundo preto, cantos arredondados só no lado oposto à Edge, transições de largura e altura;
  - `prefers-reduced-motion` respeitado;
  - `html` e `body` com fundo transparente.
- A UI só emite intenções para o controller. Nenhuma regra fica no componente.
- O visual da primeira versão é mínimo e funcional. Um passe de design fica para depois.

**Pronto quando:**
- os testes de domain e application passam com 90% ou mais de cobertura;
- existe um teste `ui` mínimo do `IslandView` com um controller em memória;
- o `pnpm lint` passa sem violar fronteiras.

---

## Fase 5: Ponte Rust da sessão de mídia (`src-tauri/src/media.rs`)

Só ponte, sem regra de negócio.

- Dependências: o crate `windows`, com as features `Media_Control`, `Foundation` e `Storage_Streams`; mais `serde`/`serde_json`. Tudo sob `#[cfg(windows)]`, com fallback vazio nos outros sistemas operacionais.
  - ⚠ Verificar os nomes exatos das features e a versão atual do crate.
- Comportamento:
  - Obtém o `GlobalSystemMediaTransportControlsSessionManager` (`RequestAsync`).
  - Escuta `CurrentSessionChanged`, e na sessão atual escuta `MediaPropertiesChanged`, `PlaybackInfoChanged` e `TimelinePropertiesChanged`.
  - A cada mudança, monta um **snapshot** e emite o evento `media://snapshot` para o frontend.
  - Faça as chamadas `.get()` do WinRT fora da thread principal.
- Snapshot (serde, camelCase), com `null` quando não há sessão atual:
  ```jsonc
  {
    "sourceAppId": "Spotify.exe",
    "title": "…", "artist": "…", "album": "…",
    "status": "playing" | "paused" | "stopped" | "other",
    "positionMs": 0, "durationMs": 0,
    "canPlay": true, "canPause": true, "canNext": true, "canPrevious": true
  }
  ```
- Comandos Tauri:
  - `media_snapshot()` devolve o snapshot atual, para o estado inicial;
  - `media_control(action: "play" | "pause" | "next" | "previous")`.
- Registre os comandos no `lib.rs` e as permissões em `capabilities/default.json`.
- O artwork (miniatura) fica **fora da primeira versão**. Depois entra como um campo opcional, em data URL, no snapshot.

**Pronto quando:** `pnpm rust:check` passa e um `console.log` temporário no frontend mostra os snapshots chegando ao tocar e pausar no Spotify e num vídeo do YouTube.

---

## Fase 6: Fatia `media`

### Domain

- `media-session.ts`: o tipo `MediaSession`, a versão de domínio do snapshot, e `TrackKey`, a identidade da faixa (app de origem + título + artista + álbum).
- `now-playing.ts`: regras puras, como uma máquina de estados ou uma função `decide(state, input) → { state, effects }`.
  - **Sem sessão** → encerra a Activity.
  - **Tocando** → inicia ou atualiza a Activity, **a menos que** esta faixa tenha sido dispensada.
  - **Pausada** → atualiza (status "Pausado", ação de tocar) e agenda o encerramento em `pauseTimeoutMs` (padrão 5 min, vindo de `config.ts`).
  - **Voltou a tocar** → cancela o encerramento agendado.
  - **Dismiss** → guarda o `TrackKey` dispensado. A Activity só volta quando outra faixa **começar a tocar**.
  - **Encerrada por tempo de pausa** → volta se a reprodução retomar.
  - **Actions** conforme as capacidades: pausar (tocando) ou tocar (pausada), próxima e anterior. Sem capacidade, sem Action.
  - Prioridade: uma constante da fatia, por exemplo `100`. `dismissible: true`.
  - O conteúdo usa o título como `title`, "artista · álbum" como `subtitle`, `icon: "music"` e o progresso a partir de `positionMs`/`durationMs`.

### Application

- Porta `PlaybackGateway`: `current(): Promise<MediaSession | null>`, `onChanged(cb): Unsubscribe` e `control(action): Promise<Result<void, PlaybackError>>`.
- `NowPlayingSource`, o caso de uso:
  - liga o `PlaybackGateway` às regras do domínio e ao `ActivityPublisher`;
  - usa o `Scheduler` para o tempo de pausa;
  - escuta `onActionInvoked` e `onDismissed` do próprio `SourceId`.

### Infrastructure

- `media-session.schema.ts`: um schema Valibot do snapshot da ponte.
- `TauriPlaybackGateway`:
  - usa `invoke`/`listen` de `@tauri-apps/api`;
  - valida cada payload. Um payload inválido é descartado e logado, nunca chega ao domínio;
  - mapeia o payload para `MediaSession`.

**Pronto quando:** a cobertura de domain e application for de 90% ou mais, com testes usando `FakeClock`/`ManualScheduler` e um `PlaybackGateway` em memória para:
- pausa → 5 min → encerra;
- Dismiss → mesma faixa não volta → nova faixa volta;
- Actions conforme as capacidades.

---

## Fase 7: Composition root e janela

1. `src/app/config.ts`: `pauseTimeoutMs: 300_000`, os tamanhos por estado (Idle, Compact e Expanded, em pixels lógicos), o atraso de hover e o Layout padrão.
2. `src/app/compose.ts`: instancia os adaptadores na ordem `SystemClock`/`SystemScheduler` → `InMemoryActivityChannel` → `TauriPlaybackGateway` → `NowPlayingSource` → `TauriDisplayGateway`/`StaticLayoutProvider`/`TauriIslandSurface` → `IslandController`. Devolve o que a UI precisa e uma função `dispose()`.
3. `src/app/main.tsx`: chama `compose()`, renderiza o `IslandView` e libera tudo no `dispose` (HMR).
4. `tauri.conf.json`, com uma janela de label `island`:
   - `transparent: true`, `decorations: false`, `alwaysOnTop: true`, `skipTaskbar: true`;
   - `resizable: false`, `shadow: false` (no Windows, a sombra põe uma borda branca de 1px em janela sem decoração), `focus: false`;
   - `visible: false`. O `IslandSurface` mostra a janela depois de posicioná-la.
   - ⚠ Verificar se `noRedirectionBitmap` está disponível e evita o flash branco da janela transparente no Windows.
5. `capabilities/default.json`: `core:default` + `core:window:allow-set-position`, `allow-set-size`, `allow-show`, `allow-hide` e `allow-set-always-on-top`, mais os getters de monitor e as permissões dos comandos de mídia. A permissão padrão de janela libera **só leitura**.
6. Nesta versão, o núcleo inteiro (canal, Island e media) roda no webview da própria janela da Island. **Quando houver várias Islands**, o núcleo deve sair para um processo ou janela compartilhada, e cada Island passa a receber o view model por um transporte. A porta do view model do `IslandController` é a costura para isso. Não implemente agora.

**Pronto quando**, rodando `pnpm tauri dev`:
- a Island aparece em Idle, centralizada no topo do monitor principal, dentro da área útil;
- dar play no Spotify (ou no YouTube) mostra o Now Playing em Compact;
- o hover expande, e os botões tocar/pausar e próxima funcionam;
- o Dismiss some com a Activity, e ela volta na próxima faixa;
- pausado por 5 min, a Island volta ao Idle (teste com `pauseTimeoutMs` reduzido);
- fora da Island, os cliques atingem as janelas de baixo.

---

## Fase 8: CI e editor

1. `.github/workflows/ci.yml` em `windows-latest`:
   - checkout;
   - pnpm (`pnpm/action-setup`, lendo o `packageManager`) e Node 26 (`actions/setup-node` com `node-version-file: .nvmrc` e cache do pnpm);
   - toolchain Rust com `rustfmt` e `clippy`, e cache do cargo;
   - `pnpm install --frozen-lockfile`, `pnpm check` e `pnpm build`.
2. `.vscode/extensions.json`: `oxc.oxc-vscode`, `tauri-apps.tauri-vscode` e `rust-lang.rust-analyzer`.
3. `.vscode/settings.json`: oxfmt como formatador padrão de TS/TSX/JSON, formatação ao salvar e fix do oxlint ao salvar.
   - ⚠ Verificar os ids e as chaves de configuração atuais da extensão do oxc.

**Pronto quando:** `pnpm check` e `pnpm build` passarem localmente do zero (com `node_modules` e `target` apagados).

---

## Fora do escopo desta base (pontos de encaixe já previstos)

| Futuro | Onde encaixa |
|---|---|
| Configurações (tempo de pausa, Layout, Edge, alinhamento) | Nova fatia `settings`, com um adaptador de `LayoutProvider` lendo as configurações salvas. O `config.ts` passa a ser só o padrão. |
| Vários monitores | O `resolveLayout` já existe. Falta o núcleo compartilhado entre janelas (ver Fase 7, item 6) e uma janela por Placement ativo. |
| Esconder em tela cheia | Uma porta `FullscreenDetector` + uma função na ponte Rust. |
| Novas Activity Sources (timer, bateria, notificações) | Uma nova fatia que usa o `ActivityPublisher`. Nenhuma mudança na `island`. |
| Duas Activities lado a lado | Uma nova `ActivitySelectionPolicy` e uma view. O contrato `Activity` não muda. |
| Artwork do Now Playing | Um campo opcional no snapshot da ponte e o `content.artwork`. |
| i18n | A UI está em pt-BR. Os textos das Actions vêm das fontes, então i18n começa nelas. |
| macOS/Linux | Novos adaptadores para `PlaybackGateway` e `DisplayGateway`. A ponte Rust já está sob `cfg(windows)`. |
