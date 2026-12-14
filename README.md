# Dyo

Dyo (Dynamic Overlay) é uma ilha dinâmica presa à borda da tela.

![Demonstração da ilha do Dyo](.github/media/demo.gif)

## Pré-requisitos

- Node 26 (ver `.nvmrc`)
- pnpm (versão fixada em `packageManager`)
- Rust (cargo), com `rustfmt` e `clippy`
- WebView2 (já vem no Windows 11)

## Comandos

| Comando        | O que faz                                                  |
| -------------- | ---------------------------------------------------------- |
| `pnpm install` | Instala as dependências                                    |
| `pnpm dev`     | Abre o app (Tauri + Vite)                                  |
| `pnpm build`   | Gera o instalador                                          |
| `pnpm test`    | Roda os testes                                             |
| `pnpm verify`  | Formata, corrige o lint e roda o knip                      |
| `pnpm check`   | Confere tudo: formato, lint, knip, tipos, cobertura e Rust |

## Leia mais

- [Glossário](GLOSSARY.md)
- [Decisões de arquitetura](docs/adr/)
