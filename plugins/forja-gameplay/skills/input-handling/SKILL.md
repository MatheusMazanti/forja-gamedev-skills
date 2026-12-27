---
name: input-handling
description: Trata teclado, mouse, controle e toque como ações, com zona morta, botão guardado, remapeamento e troca automática de dispositivo. Use quando o jogo ignora toque rápido, o analógico puxa sozinho, o controle não funciona, ou quando pedirem "suporte a controle", "remapear teclas", "touch" ou "input buffer".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Input handling

O jogo não deveria saber que tecla foi apertada, só o que o jogador quis fazer. Com ações no meio do caminho, controle, toque, remapeamento e testes automáticos vêm quase de graça. Sem elas, cada dispositivo novo mexe em todo o código.

## Quando usar

- Antes de escrever o personagem.
- Reclamação de "apertei e não foi".

**Não é esta skill:** o que o pulo faz (`character-controller`); menus e foco por controle (`hud-ux`).

## Peça assim

> Crie as ações **[mover, pular, atacar, pausar]** em **[Godot 4.8]**, com teclado por posição física, controle e toque. Zona morta de **[0,2]** com reescala. Guarde o botão de pulo por **[0,12 s]**. Tela de remapeamento que recusa conflito e salva em arquivo. Troque os ícones conforme o último dispositivo usado. Teste simulando eventos, sem janela.

## Como fazer

1. **Liste ações, não teclas.** De 4 a 8 cobrem a maioria dos jogos.
2. **Use a posição física da tecla** (`physical_keycode`, `event.code`). WASD em teclado francês fica em outro lugar pela letra.
3. **Zona morta radial com reescala.** Corte pelo tamanho do vetor, não por eixo, e faça a saída começar em zero logo depois do corte.
4. **Guarde o botão** por 0,1 a 0,15 s. Quem aperta pulo 80 ms antes de pousar quis pular.
5. **Separe apertou, segurando e soltou.** Cada um pertence a uma ação diferente.
6. **Detecte o dispositivo ativo** e troque os ícones na hora.
7. **Toque:** área maior que o desenho (mínimo de 48 px), analógico que nasce onde o dedo encosta, nada embaixo do polegar.
8. **Pause ao perder o foco** e ao desconectar o controle.

## Código

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
var v := Input.get_vector("esquerda", "direita", "cima", "baixo", 0.2) # zona morta radial e reescala prontas

# Remapear
var nova := InputEventKey.new()
nova.physical_keycode = KEY_J
InputMap.action_erase_events("pular")
InputMap.action_add_event("pular", nova)
var cfg := ConfigFile.new()
cfg.set_value("teclas", "pular", InputMap.action_get_events("pular"))
cfg.save("user://controles.cfg")
```

No teste, o analógico em 0,12 devolve zero e em 0,6 devolve 0,5.

### Navegador

```js
const apertadas = new Set(), quando = new Map();
addEventListener('keydown', (e) => { if (!e.repeat) { apertadas.add(e.code); quando.set(e.code, passoAtual); } });
addEventListener('keyup', (e) => apertadas.delete(e.code));
addEventListener('blur', () => apertadas.clear());           // senão o personagem anda sozinho ao voltar
const guardado = (cod, n = 7) => passoAtual - (quando.get(cod) ?? -999) <= n;
function analogico(g) {                                      // navigator.getGamepads()[i], lido a cada quadro
  const [x, y] = g.axes, m = Math.hypot(x, y), k = m < 0.2 ? 0 : Math.min(1, (m - 0.2) / 0.8) / m;
  return [x * k, y * k];
}
```

Unity: *Input System* com *Action Maps*. Unreal: *Enhanced Input*, com *Mapping Contexts*.

## Verifique

- `node bancada/godot.mjs input-handling` passa.
- Toque o botão por 1 quadro, 20 vezes: 20 respostas.
- Jogue uma fase só com teclado, só com controle e só com toque.
- Desconecte o controle no meio da ação: o jogo pausa.
- Remapeie, feche, abra: continua remapeado.

## Armadilhas

- **Entrada lida em `_physics_process` ou `FixedUpdate`** perde toques curtos quando o passo é menor que o quadro.
- **Atalhos do navegador:** espaço rola a página, Ctrl+W fecha a aba. Use `preventDefault` e evite Ctrl.
- **Interface e jogo reagindo ao mesmo clique.** Consuma o evento na interface.
- **Diagonal mais rápida:** normalize o vetor quando o tamanho passar de 1.

## Skills vizinhas

`character-controller` consome as ações. `accessibility` pede remapeamento e alternativa a segurar botão. `automated-playtest` injeta intenções no mesmo ponto.
