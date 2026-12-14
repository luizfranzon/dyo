# Rust apenas como ponte fina com o sistema operacional

O código do projeto é TypeScript. O Rust fica fora do oxc, do Vitest e do knip, então nenhuma regra de negócio mora nele: a ponte só traduz eventos e comandos do sistema operacional. A qualidade do Rust é coberta por `cargo fmt` e `clippy`.
