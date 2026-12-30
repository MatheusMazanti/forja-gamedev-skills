---
name: input-handling
description: Trata teclado, mouse, controle e toque como ações, com zona morta, botão guardado, remapeamento e troca automática de dispositivo. Use quando o jogo ignora toque rápido, o analógico puxa sozinho, o controle não funciona, ou quando pedirem "suporte a controle", "remapear teclas", "touch" ou "input buffer".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, script, unity, unreal
---

# Input handling

O jogo não deveria saber que tecla foi apertada, só o que o jogador quis fazer. Com ações no meio do caminho, controle, toque, remapeamento e testes automáticos vêm quase de graça. Sem elas, cada dispositivo novo mexe em todo o código.

## Quando usar

- Antes de escrever o personagem.
- Reclamação de "apertei e não foi".

**Não é esta skill:** o que o pulo faz (`character-controller`); menus e foco por controle (`game-ui`).

## Peça assim

> Crie as ações **[mover, pular, atacar, pausar]** em **[Godot 4.8]**, com teclado por posição física, controle e toque. Zona morta de **[0,2]** com reescala. Guarde o botão de pulo por **[0,12 s]** e gaste o aperto ao pular. Tela de remapeamento que troca só o aparelho mexido, recusa conflito, salva em arquivo e reaplica ao abrir o jogo. Troque os ícones conforme o último dispositivo usado. Teste simulando eventos de tecla, botão e toque, sem janela.

## Como fazer

1. **Liste ações, não teclas.** De 4 a 8 cobrem a maioria dos jogos.
2. **Use a posição física da tecla** (`physical_keycode`, `event.code`). WASD em teclado francês fica em outro lugar pela letra.
3. **Zona morta radial com reescala.** Corte pelo tamanho do vetor, não por eixo, e faça a saída começar em zero logo depois do corte.
4. **Guarde o botão** por 0,1 a 0,15 s. Quem aperta pulo 80 ms antes de pousar quis pular. Apague o aperto ao usá-lo, senão um toque vira vários ataques. Com `character-controller`, a memória do pulo é a de lá: entregue o aperto em todo passo, sem olhar o chão, e use a daqui para o resto (ataque, esquiva).
5. **Separe apertou, segurando e soltou.** Cada um pertence a uma ação diferente.
6. **Detecte o dispositivo ativo** e troque os ícones na hora.
7. **Toque:** área maior que o desenho (mínimo de 48 px), analógico que nasce onde o dedo encosta, nada embaixo do polegar. Um dedo por ação, e o dedo vale pelo que está embaixo dele agora: ele escorrega de um botão para o outro, e a tela gira. Toque cancelado pelo sistema solta o botão. No navegador, com um dedo na tela, o segundo não gera `click`: botão usado durante o jogo, como o de pausa, escuta `pointerdown`.
8. **Remapeie por aparelho.** Trocar a tecla do pulo não pode apagar o botão do controle. Recuse entrada que já é de outra ação, grave em arquivo e **reaplique ao abrir o jogo**: a engine sempre começa com as teclas do projeto.
9. **Pause ao perder o foco** e ao desconectar o controle.
10. **Uma tela, um dono.** No jogo, as teclas são da entrada; com menu aberto, são do menu, até o botão que o fechou ser solto. Sem isso, o Espaço não aperta "Continuar", ou aperta e vira pulo.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado |
| Navegador (Canvas, Phaser, three.js) | [references/web.md](references/web.md) | executado |
| Unity, com o Input System | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal, com o Enhanced Input | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |

Em qualquer uma, a conta é a mesma:

```text
zona morta:  m = tamanho do vetor;  saída = 0 se m < 0,2, senão vetor ÷ m × mínimo(1, (m − 0,2) ÷ 0,8)
aperto:      ao apertar, guarde o instante; ao poder agir, vale se passou até 0,12 s, e então apague
conflito:    mesma entrada, no mesmo aparelho, em outra ação do jogo; os menus podem repetir
```

## Verifique

- Toque o botão por 1 quadro, 20 vezes: 20 respostas.
- Jogue uma fase só com teclado, só com controle e só com toque. No toque, corra com um dedo e pule com o outro, pause sem soltar o primeiro, e gire o celular no meio.
- Feche o menu com a tecla do pulo: ele fecha, e o personagem não pula.
- Desconecte o controle no meio da ação: o jogo pausa.
- Remapeie uma tecla, feche, abra: continua remapeada, e o botão do controle ainda funciona.
- Tente dar a duas ações a mesma tecla: a tela recusa e diz qual ação já a usa.
- Quem usa o módulo do navegador roda, depois de mexer nele, `node scripts/entrada.mjs --teste` e `node scripts/navegador.mjs --teste`, que abre o Chrome e manda tecla e dedo de verdade.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs input-handling`, `node bancada/scripts.mjs input-handling`, `node bancada/csharp.mjs input-handling` e `node bancada/cpp.mjs input-handling`.

## Armadilhas

- **Toque curto que some no passo fixo.** Acontece quando a tela é mais rápida que a física: o botão aperta e solta entre dois passos. Quem olha só se a tecla está segurada vê 3 de 20 toques no Godot, com a tela a 240 e a física a 30, e 10 de 20 no Chromium, com a tela a 60. Leia o aperto como evento, não como estado. Cada engine tem o lugar certo de ler, e a referência dela diz qual.
- **Reabrir o jogo estraga ação que ninguém remapeou.** Acontece quando se grava o mapa inteiro em formato curto: Ctrl+S volta como S, e o controle do segundo jogador vale para os dois. Grave só as trocas.
- **Interface e jogo reagindo ao mesmo aperto.** Consuma o evento na interface, e não deixe o jogo guardar o que foi apertado com ela aberta.
- **Diagonal mais rápida:** normalize o vetor quando o tamanho passar de 1.

## Skills vizinhas

`character-controller` consome as ações. `accessibility` pede remapeamento e alternativa a segurar botão. `automated-playtest` injeta intenções no mesmo ponto.
