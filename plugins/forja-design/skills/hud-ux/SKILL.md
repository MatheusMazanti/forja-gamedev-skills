---
name: hud-ux
description: Projeta o HUD e o fluxo de telas que se leem de relance, com informação por urgência, âncoras e área segura em qualquer resolução. Use quando a interface está poluída, ninguém vê a vida baixa, a munição some em outra tela, ou quando pedirem "HUD", "UI", "barra de vida" ou "fluxo de telas".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, conhecimento
---

# HUD and UX

O jogador olha para o centro da tela e percebe o resto de canto de olho. Uma boa interface aceita isso: informação urgente chega ao centro, informação calma fica na borda, e o que não muda decisão nenhuma sai da tela.

## Quando usar

- Vai criar ou reformar o HUD, ou decidir que telas o jogo tem e como se passa de uma para outra.

**Não é esta skill:** construir menu, pausa, opções, loja e inventário na engine (`game-ui`); texto em outros idiomas (`localization`); contraste, tamanho e daltonismo em detalhe (`accessibility`); ensinar a jogar (`onboarding-tutorial`).

## Peça assim

> Projete o HUD de **[ação em terceira pessoa]**. Liste cada informação, quando ela importa e o que o jogador decide com ela; corte o que não muda decisão. Vida e munição lidas em **[0,2 s]** sem tirar o olho do centro. Menus navegáveis só com controle, com foco sempre visível. Teste em 1280×720, 3440×1440 e celular, com texto 40% maior. Entregue o fluxo de telas e o protótipo.

## Como fazer

1. **Pergunte de cada elemento: que decisão muda?** Sem resposta, corte.
2. **Classifique:**

| Urgência | Onde | Como |
|---|---|---|
| agora (levei dano, sem bala) | perto da mira, na tela toda | movimento, som, cor |
| em breve (vida, recarga) | canto fixo | forma e tamanho, não só número |
| quando eu quiser (mapa, missão) | sob comando | texto |

3. **Prefira mostrar no mundo:** munição na arma, dano no personagem, objetivo no cenário.
4. **Esconda o que está cheio ou parado.** Vida completa não precisa de barra.
5. **Desenhe o fluxo das telas.** Do ícone ao jogo em até 3 toques; tentar de novo em 1.
6. **Foco antes de mouse.** Se funciona com direcional, funciona com tudo. Todo menu abre com algo focado, e voltar devolve o foco anterior.
7. **Ancore e respeite a área segura:** 5% de margem em TV e o recorte do celular. Contêiner no lugar de posição fixa, senão a munição some em outra resolução.
8. **Responda em 100 ms** a todo toque, com som e movimento.

## Código

### Godot 4 (testado em `demo/teste.gd`)

O teste mede o HUD em 1280×720, 3440×1440 e 844×390, com a letra e o texto 40% maiores, com o recorte do celular em pé e deitado e com a área segura de outro monitor. Também clica em um botão coberto pelo HUD. Depois percorre o menu só com botões de controle.

HUD, em `demo/hud.gd`. Ponha o nó dentro de um `CanvasLayer`:

```gdscript demo/hud.gd#hud
extends MarginContainer
# HUD por contêiner: cada informação vai para um canto e cresce sem sair da tela. Nenhuma posição fixa.

const LETRA := 24

func _init() -> void:
	set_anchors_and_offsets_preset(PRESET_FULL_RECT)
	mouse_filter = MOUSE_FILTER_IGNORE # sem isto, o HUD cobre os botões que estão embaixo dele
	theme = Theme.new() # um tema só: a opção de tamanho da letra muda tudo de uma vez
	theme.default_font_size = LETRA

func _ready() -> void:
	get_viewport().size_changed.connect(_ajustar)
	_ajustar()

func texto(horizontal: SizeFlags, vertical: SizeFlags, largura := 0.0) -> Label:
	var l := Label.new()
	l.size_flags_horizontal = horizontal
	l.size_flags_vertical = vertical
	if largura > 0.0: # frase longa quebra em linhas; número curto não precisa
		l.custom_minimum_size.x = largura
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	add_child(l)
	return l

func aumentar_letra(fator: float) -> void:
	theme.default_font_size = roundi(LETRA * fator)

func _ajustar() -> void:
	afastar_das_bordas(Rect2(DisplayServer.window_get_position(), DisplayServer.window_get_size()), DisplayServer.get_display_safe_area())

# 5% da tela de cada lado, ou o recorte do aparelho quando ele for maior.
func afastar_das_bordas(janela: Rect2, segura: Rect2) -> void:
	var tela := get_viewport_rect().size
	var livre := segura.intersection(janela)
	if livre.get_area() < janela.get_area() * 0.7: # o recorte do celular deixa perto de 80% livres; menos que 70% é a área de outro monitor, ou nenhuma
		livre = janela
	var escala := tela / janela.size # a área segura vem em pixels; a margem, em unidades da interface
	var antes := ((livre.position - janela.position) * escala).max(tela * 0.05)
	var depois := ((janela.end - livre.end) * escala).max(tela * 0.05)
	add_theme_constant_override("margin_left", ceili(antes.x))
	add_theme_constant_override("margin_top", ceili(antes.y))
	add_theme_constant_override("margin_right", ceili(depois.x))
	add_theme_constant_override("margin_bottom", ceili(depois.y))
```

Uso: `hud.texto(Control.SIZE_SHRINK_END, Control.SIZE_SHRINK_END)` cria um texto no canto de baixo, à direita. A opção de tamanho da letra chama `hud.aumentar_letra(1.4)`.

Esta pilha é a versão mínima, para protótipo: abre, volta e cuida do foco, e não pausa nem trava o jogo. Em menu de verdade, use a de `game-ui`.

Pilha de telas, em `demo/telas.gd`. Cada tela é um `Control` filho deste nó, e começa escondida:

```gdscript demo/telas.gd#telas
extends CanvasLayer
# Pilha de telas: abrir foca o primeiro botão da tela, e voltar devolve o foco ao botão de onde a pessoa saiu.

var _pilha: Array[Control] = []
var _foco := {} # tela -> botão focado quando outra tela a cobriu

func _ready() -> void:
	# De fábrica, ui_accept e ui_cancel só têm teclado: o controle anda pelo menu, mas não confirma nem volta.
	for par in [["ui_accept", JOY_BUTTON_A], ["ui_cancel", JOY_BUTTON_B]]:
		var botao := InputEventJoypadButton.new()
		botao.button_index = par[1]
		botao.device = -1 # qualquer controle
		InputMap.action_add_event(par[0], botao)

func abrir(tela: Control) -> void:
	if not _pilha.is_empty():
		_foco[_pilha.back()] = get_viewport().gui_get_focus_owner()
		_pilha.back().hide()
	_pilha.append(tela)
	tela.show()
	_focar(tela)

func voltar() -> void:
	if _pilha.size() < 2: # a primeira tela não tem para onde voltar
		return
	_pilha.pop_back().hide()
	_pilha.back().show()
	_focar(_pilha.back(), _foco[_pilha.back()])

# Foca o botão de origem. Se ele sumiu, ou se a pessoa usava o mouse, foca o primeiro da tela. Tela só de texto fica sem foco.
func _focar(tela: Control, origem = null) -> void:
	for no in [origem, tela] + tela.find_children("*", "Control", true, false):
		if _vivo(no) and no.focus_mode == Control.FOCUS_ALL and no.is_visible_in_tree():
			no.grab_focus()
			return

# queue_free() só apaga no fim do quadro e só marca o nó que recebeu a chamada: o botão de uma linha apagada ainda parece vivo.
func _vivo(no) -> bool:
	if not is_instance_valid(no) or no.is_queued_for_deletion():
		return false
	return no.get_parent() == null or _vivo(no.get_parent())

func _unhandled_input(evento: InputEvent) -> void:
	if evento.is_action_pressed("ui_cancel"):
		voltar()
```

Uso: `telas.abrir(titulo)` mostra a primeira tela, `botao.pressed.connect(func(): telas.abrir(ajustes))` leva à próxima, e o botão B volta. Tela sem botão, como os créditos, abre sem foco e também volta com B.

Em jogo só de monitor e console, use *Stretch Mode* `canvas_items` e *Aspect* `expand`, com 1280×720 de base. Se o jogo também sai em celular em pé, essa base deixa a letra de 22 com 6,7 pontos: use `Escala`, de `game-ui`. Com `keep`, a tela de 3440×1440 ganha uma faixa preta de 440 pixels de cada lado.

### Outras engines (não executado aqui; confirme na sua versão)

- **Web:** HTML e CSS sobre o canvas são mais nítidos e acessíveis que texto dentro do WebGL. Use `pointer-events: none` no HUD.
- **Unity:** UI Toolkit ou uGUI com *Canvas Scaler* em *Scale With Screen Size*.
- **Unreal:** UMG com CommonUI, para foco e ícones por dispositivo.

## Verifique

- Mostre uma captura por meio segundo. A pessoa diz quanto de vida havia.
- Desligue o mouse e percorra todas as telas.
- Troque o idioma por textos 40% mais longos e aumente a letra em 40%: nada corta. No Godot, copie a medição de `demo/teste.gd`.
- Abra o menu, entre em uma opção e volte: o foco está no botão de onde você saiu.
- Reduza a captura a 25%: o importante ainda se destaca.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs hud-ux`.

## Armadilhas

- **Controle anda no menu do Godot e não confirma.** Na 4.8, `ui_accept` e `ui_cancel` vêm só com teclado. Some os botões A e B, como no código.
- **Apagar o botão focado com a tela aberta** deixa o controle sem foco. Foque o vizinho antes: o código acima só cuida do foco ao abrir e ao voltar.
- **HUD em um `Control` comum engole o clique** dos botões que estão embaixo dele, porque o filtro de fábrica é `STOP`. Em contêiner é `PASS`: o clique chega ao código do jogo, mas não ao botão de outra camada. O `MOUSE_FILTER_IGNORE` resolve os dois.
- **`set_anchors_preset` em nó que já está na cena** muda a âncora e mantém o tamanho antigo, que é zero em nó novo. Use `set_anchors_and_offsets_preset`.
- **Animar números com atraso:** a vida real já é zero e a barra ainda desce. Mostre o valor real na hora e anime um rastro.
- **Confirmar com botão diferente** em cada tela.
- **HUD com tone mapping e bloom.** Desenhe-o depois do pós-processamento.
- **Interface atualizada por quadro** gera lixo e lentidão. Atualize quando o valor muda.

## Skills vizinhas

`accessibility` completa. `input-handling` cuida do foco e dos ícones. `game-feel` dá resposta aos botões. `game-ui` constrói os menus.
