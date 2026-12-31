# Input handling no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd` (eventos de tecla, botão e dedo pela fila de entrada da engine, e o remapeamento em outro processo) e `demo/teste_render.gd` (o que aparece na tela).

## O código (testado em `demo/teste.gd` e `demo/teste_render.gd`)

Copie os arquivos que for usar. Eles falam por ações, criadas no Mapa de Entrada do projeto com os nomes `esquerda`, `direita`, `cima`, `baixo` e `pular`.

| Arquivo | O que faz |
|---|---|
| [demo/botao_guardado.gd](../demo/botao_guardado.gd) | guarda o aperto por 7 passos e o entrega uma vez |
| [demo/controles.gd](../demo/controles.gd) | remapeia, acusa conflito, salva só o que foi trocado, recarrega e restaura o padrão; teclado e mouse contam como um aparelho, controle como outro |
| [demo/toque.gd](../demo/toque.gd) | analógico que nasce sob o dedo e botão de pulo na tela, com um disco no lugar da sua imagem |

Andar e pular, no passo da física:

```gdscript demo/teste.gd#andar
var pulo := BotaoGuardado.new()

func mover() -> Vector2:
	return Input.get_vector("esquerda", "direita", "cima", "baixo", 0.2) # zona morta radial e reescala prontas

func pulou(no_chao: bool) -> bool: # chame uma vez por _physics_process, com is_on_floor()
	pulo.passo(Input.is_action_just_pressed("pular"))
	return no_chao and pulo.consumir()
```

**Com o `jogador.gd` de `character-controller`, não use `pulou()`:** a memória de 0,12 s já está lá, junto com a borda. Chame `apertar_pulo()` quando `Input.is_action_just_pressed("pular")` e `soltar_pulo()` quando `is_action_just_released`, sem olhar o chão. O `BotaoGuardado` fica para o que ele não faz, como o ataque.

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
- **Toque:** `add_child(Toque.new())` quando `DisplayServer.is_touchscreen_available()`. Usa o nó `VirtualJoystick`, que existe desde o Godot 4.7. Os dois se arrumam quando a tela gira, e o dedo que escorrega até o botão também aperta: é o `passby_press`, que vem desligado. Ligue-o em todo botão que você criar. Troque o disco pela sua imagem em `texture_normal`, e não apague a linha: sem textura, `TouchScreenButton` some da tela, e a área de toque vai para o canto dele, porque é a textura que a centraliza.

O teste manda eventos pela fila de entrada da engine: o analógico em 0,12 dá zero e em 0,6 dá 0,5; apertar 6 passos antes de pousar dá um pulo só, e 7 passos antes, nenhum; o dedo leva o personagem para os quatro lados; dois dedos andam e pulam juntos; o dedo entra e sai do botão escorregando; o botão de pausa ouve o segundo dedo; com a tela girada, os dois controles respondem no lugar novo; e o remapeamento para tecla, botão do mouse, botão do controle e gatilho é conferido em outro processo, duas vezes seguidas, como quem fecha e abre o jogo. `demo/teste_render.gd` abre uma janela, conta os pixels do botão e do analógico e confere que a área de toque passa do desenho.

## Só no Godot

- **Ler o aperto no passo fixo.** Medido com 20 toques de um quadro, física a 30 por segundo e tela a 240: em `_physics_process`, `is_action_just_pressed` viu 20 e `is_action_pressed` viu 3. Com o ajuste `legacy_just_pressed_behavior` ligado, `is_action_just_pressed` viu 3 ou 4.
- **Tocar no analógico dispara o ataque.** O Godot emula o clique do mouse a partir do toque, e a ação ligada ao botão esquerdo em "todos os dispositivos" o aceita. Ponha `device = InputEvent.DEVICE_ID_MOUSE` nesse evento.
- **O segundo dedo aperta `Button`,** com o primeiro no analógico: medido no 4.8, com `Button` e com `TouchScreenButton`. Um botão de pausa comum serve, ao contrário do navegador. Só o primeiro dedo chega também como mouse: código seu que escuta `InputEventMouseButton` não vê o segundo.
- **Só o primeiro controle funciona.** `InputEventJoypadButton` criado em código vale para o `device` 0. Use `-1` para qualquer controle.
