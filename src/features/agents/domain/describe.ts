import type { ToolInput } from "./agent-event";

export interface ToolText {
  /** What the agent is doing while the tool runs. */
  readonly doing: string;
  readonly detail: string;
  /** Completes "pediu para …" when the tool needs approval. */
  readonly ask: string;
}

const baseName = (path: string): string => path.split(/[\\/]/).at(-1) ?? path;

export const firstLine = (text: string): string =>
  text
    .split("\n")
    .map((line) => line.replaceAll(/[*_`#>]/g, "").trim())
    .find((line) => line.length > 0) ?? "";

const COMMANDS = new Set(["Bash", "PowerShell", "shell", "exec_command", "local_shell"]);
const EDITS = new Set(["Edit", "Write", "MultiEdit", "NotebookEdit", "apply_patch"]);
const SEARCHES = new Set(["Grep", "Glob"]);
const WEB = new Set(["WebFetch", "WebSearch", "web_search"]);

export const describeTool = (tool: string, input: ToolInput = {}): ToolText => {
  const file = input.path ? baseName(input.path) : "";
  const command = input.command ? firstLine(input.command) : "";

  if (COMMANDS.has(tool)) {
    return {
      doing: "Executando comando",
      detail: input.description ?? command,
      ask: command ? `executar ${command}` : "executar um comando",
    };
  }
  if (EDITS.has(tool)) {
    return {
      doing: "Editando arquivo",
      detail: file,
      ask: file ? `editar ${file}` : "editar um arquivo",
    };
  }
  if (tool === "Read") {
    return { doing: "Lendo arquivo", detail: file, ask: file ? `ler ${file}` : "ler um arquivo" };
  }
  if (SEARCHES.has(tool)) {
    return { doing: "Pesquisando no código", detail: "", ask: "pesquisar no código" };
  }
  if (WEB.has(tool)) {
    return { doing: "Pesquisando na web", detail: "", ask: "acessar a web" };
  }

  return { doing: `Usando ${tool}`, detail: input.description ?? "", ask: `usar ${tool}` };
};

const MINUTE = 60_000;

export const ago = (elapsedMs: number): string => {
  const minutes = Math.floor(elapsedMs / MINUTE);
  if (minutes < 1) return "Agora";

  return minutes < 60 ? `Há ${minutes} min` : `Há ${Math.floor(minutes / 60)} h`;
};

export const duration = (elapsedMs: number): string => {
  const seconds = Math.max(Math.floor(elapsedMs / 1000), 0);
  if (seconds < 60) return `${seconds}s`;

  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}min ${String(seconds % 60).padStart(2, "0")}s`;

  return `${Math.floor(minutes / 60)}h ${String(minutes % 60).padStart(2, "0")}min`;
};
