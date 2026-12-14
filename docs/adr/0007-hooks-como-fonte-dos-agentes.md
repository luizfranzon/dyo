# Hooks como fonte do estado dos agentes

A Dyo precisa saber o que as sessões do Claude Code e do Codex estão fazendo. Os dois executam comandos em hooks, então a integração registra `dyo.exe hook <agente>` neles. Esse modo grava o JSON recebido em `%LOCALAPPDATA%\Dyo\inbox` e sai antes de iniciar o Tauri; o app lê a pasta, apaga cada arquivo e interpreta o evento no TypeScript (ADR 0002).

Preferimos a fila em disco a uma porta HTTP local: não abre porta, não perde eventos enquanto o webview sobe e não depende de o app estar rodando quando o hook dispara. Ler os transcripts em disco foi descartado porque o formato não é documentado e não diz quando há um pedido pendente.

O limite de uso do Claude só chega à status line, então `dyo.exe statusline` guarda o JSON e o repassa ao comando que já existia. O do Codex é pedido ao `codex app-server` quando um widget de uso está em tela.

A configuração só acrescenta: hooks de outras ferramentas e a status line anterior são mantidos, e cada arquivo alterado ganha uma cópia `.dyo-backup` na primeira vez.

Consequências: "Abrir sessão" só consegue focar a janela do terminal; aprovar um pedido pela Island não é possível com hooks assíncronos; mover o executável da Dyo exige configurar de novo.
