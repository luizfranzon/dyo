# Widget e Activity são conceitos separados, e as Activities aparecem num Activity Slot

Um Widget é algo que o usuário coloca e que fica; uma Activity é algo que acontece e termina. Por isso a música não é um Widget: ela aparece no Activity Slot, o único lugar fixo da Home, que mostra uma Activity viva por vez. Um Widget pode dar origem a uma Activity (o Timer em contagem), mas continua sendo outra coisa.

## Considered Options

- **Todo Widget é uma Activity:** relógio e calendário disputariam prioridade com a música na mesma fila.
- **Um Widget de mídia com estado vazio:** cada nova Activity Source exigiria que o usuário a colocasse na Home antes de vê-la.
