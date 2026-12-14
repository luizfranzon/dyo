# Fronteiras de arquitetura garantidas por um `oxlint.config.ts` gerado

As fatias verticais e suas camadas precisam ser verificadas pelo lint, mas o oxlint não tem `import/no-restricted-paths`. Usamos `no-restricted-imports` em `overrides`, gerados pelo `oxlint.config.ts` a partir das pastas de `src/features/`, de modo que uma fatia nova não exige mudança na config.

## Considered Options

- **`eslint-plugin-boundaries`:** os plugins JS do oxlint estão em alpha.
- **dependency-cruiser:** mais uma ferramenta no projeto.
