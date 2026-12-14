# Tauri v2 em vez de Electron, Electrobun e scriptc

A Dyo é um overlay que fica sempre aberto no Windows, então precisa ser leve e ter controle da janela (transparência, sempre no topo, sem decoração). Usamos Tauri v2, que expõe essa API de janela em TypeScript (`setAlwaysOnTop`, `setDecorations`, `setIgnoreCursorEvents`, `setPosition`, `setSize`).

## Considered Options

- **Electron:** rejeitado pelo peso.
- **Electrobun:** leve e 100% TypeScript, mas as capacidades de overlay (transparência, sempre no topo, clique que passa) não foram confirmadas na documentação.
- **scriptc:** experimental, sem GUI nem DOM, e a FFI não suporta o loop de janela do Win32 (callbacks sem retorno, sem struct por valor).
