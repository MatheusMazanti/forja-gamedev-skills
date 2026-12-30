---
name: input-handling
description: Trata teclado, mouse, controle e toque como ações, com zona morta, botão guardado, remapeamento e troca automática de dispositivo. Use quando o jogo ignora toque rápido, o analógico puxa sozinho, o controle não funciona, ou quando pedirem "suporte a controle", "remapear teclas", "touch" ou "input buffer".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, script
---

# Input handling

O jogo não deveria saber que tecla foi apertada, só o que o jogador quis fazer. Com ações no meio do caminho, controle, toque, remapeamento e testes automáticos vêm quase de graça. Sem elas, cada dispositivo novo mexe em todo o código.

## Quando usar

- Antes de escrever o personagem.
- Reclamação de "apertei e não foi".

**Não é esta skill:** o que o pulo faz (`character-controller`); menus e foco por controle (`hud-ux`).

## Peça assim

> Crie as ações **[mover, pular, atacar, pausar]** em **[Godot 4.8]**, com teclado por posição física, controle e toque. Zona morta de **[0,2]** com reescala. Guarde o botão de pulo por **[0,12 s]** e gaste o aperto ao pular. Tela de remapeamento que troca só o aparelho mexido, recusa conflito, salva em arquivo e reaplica ao abrir o jogo. Troque os ícones conforme o último dispositivo usado. Teste simulando eventos de tecla, botão e toque, sem janela.

## Como fazer

1. **Liste ações, não teclas.** De 4 a 8 cobrem a maioria dos jogos.
2. **Use a posição física da tecla** (`physical_keycode`, `event.code`). WASD em teclado francês fica em outro lugar pela letra.
3. **Zona morta radial com reescala.** Corte pelo tamanho do vetor, não por eixo, e faça a saída começar em zero logo depois do corte.
4. **Guarde o botão** por 0,1 a 0,15 s. Quem aperta pulo 80 ms antes de pousar quis pular. Apague o aperto ao usá-lo, senão um toque vira vários ataques.
5. **Separe apertou, segurando e soltou.** Cada um pertence a uma ação diferente.
6. **Detecte o dispositivo ativo** e troque os ícones na hora.
7. **Toque:** área maior que o desenho (mínimo de 48 px), analógico que nasce onde o dedo encosta, nada embaixo do polegar.
8. **Remapeie por aparelho.** Trocar a tecla do pulo não pode apagar o botão do controle. Recuse entrada que já é de outra ação, grave em arquivo e **reaplique ao abrir o jogo**: a engine sempre começa com as teclas do projeto.
9. **Pause ao perder o foco** e ao desconectar o controle.

## Código

### Godot 4.8 (testado em `demo/teste.gd` e `demo/teste_render.gd`)

Copie os arquivos que for usar. Eles falam por ações, criadas no Mapa de Entrada do projeto com os nomes `esquerda`, `direita`, `cima`, `baixo` e `pular`.

| Arquivo | O que faz |
|---|---|
| [demo/botao_guardado.gd](demo/botao_guardado.gd) | guarda o aperto por 7 passos e o entrega uma vez |
| [demo/controles.gd](demo/controles.gd) | remapeia, acusa conflito, salva só o que foi trocado, recarrega e restaura o padrão; teclado e mouse contam como um aparelho, controle como outro |
| [demo/toque.gd](demo/toque.gd) | analógico que nasce sob o dedo e botão de pulo na tela, com um disco no lugar da sua imagem |

Andar e pular, no passo da física:

```gdscript demo/teste.gd#andar
var pulo := BotaoGuardado.new()

func mover() -> Vector2:
	return Input.get_vector("esquerda", "direita", "cima", "baixo", 0.2) # zona morta radial e reescala prontas

func pulou(no_chao: bool) -> bool: # chame uma vez por _physics_process, com is_on_floor()
	pulo.passo(Input.is_action_just_pressed("pular"))
	return no_chao and pulo.consumir()
```

Tela de controles, em qualquer nó dela. Quando o jogador clicar em uma linha, faça `esperando = &"pular"` (o nome da ação), e mostre `aviso` em um `Label`:

```gdscript demo/tela_controles.gd#tela
var esperando := &"" # ação em que o jogador clicou para trocar a tecla; vazio quando não há troca em curso
var aviso := "" # texto da tela

func _input(evento: InputEvent) -> void:
	if esperando == &"" or not evento.is_pressed():
		return
	aviso = "" # senão a recusa anterior continua na tela depois da tecla aceita
	get_viewport().set_input_as_handled() # senão Espaço também aperta o botão que está com o foco
	if evento is InputEventKey and evento.physical_keycode == KEY_ESCAPE:
		esperando = &"" # desistiu
	elif Controles.conflito(esperando, evento) != &"":
		aviso = "Já usado em: %s" % Controles.conflito(esperando, evento)
	elif Controles.remapear(esperando, evento):
		Controles.salvar()
		esperando = &""
```

- **Ao abrir o jogo,** chame `Controles.carregar()` no `_ready()` do primeiro autoload. Sem essa linha, o arquivo existe e o remapeamento some.
- **Restaurar o padrão:** `Controles.restaurar()` volta às teclas do projeto e já grava.
- **Dois jogadores na mesma tela:** crie ações por jogador (`p1_pular`, `p2_pular`), cada uma com o `device` do seu controle (0 e 1). O remapeamento mantém esse `device`, e os dois podem usar o mesmo botão.
- **Evento limpo:** `remapear()` recria o evento só com a posição da tecla. Guardar o evento como ele chegou prende a ação à letra e ao Shift daquele momento.
- **Atalho com Ctrl, Shift ou Alt:** deixe fora da lista de remapeamento. A tela troca por uma tecla só, e quem tenta Ctrl+K grava o Ctrl, que chega primeiro. S e Ctrl+S não contam como conflito, mas no Godot apertar Ctrl+S aciona também a ação do S.
- **Toque:** `add_child(Toque.new())` quando `DisplayServer.is_touchscreen_available()`. Usa o nó `VirtualJoystick`, que existe desde o Godot 4.7. Troque o disco pela sua imagem em `texture_normal`, e não apague a linha: sem textura, `TouchScreenButton` some da tela, e a área de toque vai para o canto dele, porque é a textura que a centraliza.

O teste manda eventos pela fila de entrada da engine: o analógico em 0,12 dá zero e em 0,6 dá 0,5; apertar 6 passos antes de pousar dá um pulo só, e 7 passos antes, nenhum; o dedo leva o personagem para os quatro lados; dois dedos andam e pulam juntos; e o remapeamento para tecla, botão do mouse, botão do controle e gatilho é conferido em outro processo, duas vezes seguidas, como quem fecha e abre o jogo. `demo/teste_render.gd` abre uma janela, conta os pixels do botão e do analógico e confere que a área de toque passa do desenho.

### Navegador (testado em `scripts/entrada.mjs`)

[scripts/entrada.mjs](scripts/entrada.mjs) é um módulo sem dependência:

```js scripts/entrada.mjs#entrada
export class Entrada {
  constructor(guardar = 7) { Object.assign(this, { guardar, agora: 0, seguradas: new Set(), apertos: new Map() }); }   // 7 passos são 0,12 s a 60 por segundo
  ligar(janela) {
    janela.addEventListener('keydown', (e) => { if (!e.repeat) { this.seguradas.add(e.code); this.apertos.set(e.code, this.agora); } });
    janela.addEventListener('keyup', (e) => this.seguradas.delete(e.code));
    janela.addEventListener('blur', () => { this.seguradas.clear(); this.apertos.clear(); });   // senão o personagem anda sozinho ao voltar
    return this;
  }
  /** Pergunte só quando a ação puder acontecer: responder "sim" gasta o aperto. */
  consumir(cod) {
    const sim = this.agora - (this.apertos.get(cod) ?? -Infinity) < this.guardar;
    if (sim) this.apertos.delete(cod);
    return sim;
  }
  fimDoPasso() { this.agora++; }
}

export function analogico(g) {                                // navigator.getGamepads()[i], lido a cada quadro
  const [x, y] = g.axes, m = Math.hypot(x, y), k = m < 0.2 ? 0 : Math.min(1, (m - 0.2) / 0.8) / m;
  return [x * k, y * k];
}
```

Uso: `const entrada = new Entrada().ligar(window)`. Em cada passo fixo, `if (noChao && entrada.consumir('Space')) pular()` e, no fim, `entrada.fimDoPasso()`.

### Unity e Unreal

Não executado aqui; confirme na sua versão. Unity: *Input System* com *Action Maps*. Unreal: *Enhanced Input*, com *Mapping Contexts*.

## Verifique

- Toque o botão por 1 quadro, 20 vezes: 20 respostas.
- Jogue uma fase só com teclado, só com controle e só com toque.
- Desconecte o controle no meio da ação: o jogo pausa.
- Remapeie uma tecla, feche, abra: continua remapeada, e o botão do controle ainda funciona.
- Tente dar a duas ações a mesma tecla: a tela recusa e diz qual ação já a usa.
- Quem usa o módulo do navegador roda `node scripts/entrada.mjs --teste` depois de mexer nele.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs input-handling` e `node bancada/scripts.mjs input-handling`.

## Armadilhas

- **Toque curto que some no passo fixo.** Acontece quando a tela é mais rápida que a física: o botão aperta e solta entre dois passos. Leia o aperto como evento, não como estado. Medido com 20 toques de um quadro e física a 30 por segundo:
  - Godot 4.8, tela a 240: em `_physics_process`, `is_action_just_pressed` viu 20 e `is_action_pressed` viu 3. Com o ajuste `legacy_just_pressed_behavior` ligado, `is_action_just_pressed` viu 3 ou 4.
  - Chromium, tela a 60: `consumir()` viu 20, e olhar só a tecla segurada viu 10.
  - Unity (não executado aqui; confirme na sua versão): com *Process Events in Dynamic Update*, `WasPressedThisFrame` só vale em `Update`. Em `FixedUpdate`, perde o toque se a tela é mais rápida que a física e o repete se é mais lenta. Leia em `Update`, guarde e gaste em `FixedUpdate`. [Documentação do Input System](https://github.com/Unity-Technologies/InputSystem/blob/develop/Packages/com.unity.inputsystem/Documentation~/timing-missed-duplicate-events.md), lida em 29/12/2026.
- **Tocar no analógico dispara o ataque.** O Godot emula o clique do mouse a partir do toque, e a ação ligada ao botão esquerdo em "todos os dispositivos" o aceita. Ponha `device = InputEvent.DEVICE_ID_MOUSE` nesse evento.
- **Reabrir o jogo estraga ação que ninguém remapeou.** Acontece quando se grava o mapa inteiro em formato curto: Ctrl+S volta como S, e o controle do segundo jogador vale para os dois. Grave só as trocas.
- **Só o primeiro controle funciona.** `InputEventJoypadButton` criado em código vale para o `device` 0. Use `-1` para qualquer controle.
- **Atalhos do navegador:** espaço rola a página, Ctrl+W fecha a aba. Use `preventDefault` e evite Ctrl.
- **Interface e jogo reagindo ao mesmo clique.** Consuma o evento na interface.
- **Diagonal mais rápida:** normalize o vetor quando o tamanho passar de 1.

## Skills vizinhas

`character-controller` consome as ações. `accessibility` pede remapeamento e alternativa a segurar botão. `automated-playtest` injeta intenções no mesmo ponto.
