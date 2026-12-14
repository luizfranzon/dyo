# Sessões de áudio lidas por consulta periódica

O Mixer de som precisa saber quando um app abre, fecha ou muda de volume por fora do Dyo. A ponte Rust relê as sessões do dispositivo de saída padrão a cada 1 s (WASAPI) e emite `audio://sessions` só quando algo muda, em vez de registrar os callbacks COM (`IAudioSessionNotification` e `IAudioSessionEvents`).

Os callbacks exigem objetos COM implementados em Rust, um registro por sessão e refazer tudo quando o dispositivo padrão troca. A consulta cobre esses casos sem estado na ponte, ao custo de até 1 s de atraso para mudanças feitas fora do Dyo. As mudanças feitas no Dyo aparecem na hora, porque o front as aplica antes da resposta. Se o atraso ou o consumo incomodarem, a troca fica contida em `src-tauri/src/audio.rs`.
