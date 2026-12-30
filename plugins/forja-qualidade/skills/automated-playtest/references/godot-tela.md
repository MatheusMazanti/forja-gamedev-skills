# Jogar pela interface no Godot

**Prova:** executado no Godot 4.8. `demo/teste.gd` clica, toca, arrasta e aperta tecla e botão do controle, sem janela. `demo/teste_render.gd` roda o exemplo desta página no Xvfb e confere as fotos pixel a pixel.

O bot de [godot.md](godot.md) prova as regras. Este teste prova o caminho do dedo até a regra: botão coberto por um painel invisível, menu que só responde ao mouse, tela que não cabe no celular. `botao.pressed.emit()` não acha nada disso, porque chama o botão mesmo coberto ou desligado.

## O que copiar

Para `res://testes/`: [demo/dedos.gd](../demo/dedos.gd), que aperta e fotografa, e o `demo/rodar.gd` da skill `godot-workflow`, que abre o teste com os autoloads prontos e sai com 1 se houver erro.

| `await dedos...` | Faz |
|---|---|
| `clicar(no)`, `tocar(no)` | mouse ou dedo no meio do nó: um `Control`, um `Area2D` do tabuleiro |
| `arrastar(no, Vector2(0, -170))` | dedo, em pixels da janela |
| `tecla(KEY_ESCAPE)`, `tecla(KEY_D, 1.0)` | aperta e solta, ou segura por 1 s |
| `controle(JOY_BUTTON_DPAD_DOWN)` | aperta e solta o botão do controle |
| `foto("res://capturas/1.png")` | desenha agora, grava e devolve a `Image` |

Sem `await`: `botao("JOGAR")` acha o botão pelo texto dele (com tradução, a chave), e `onde(no)` diz o pixel. Alvo que não existe, está escondido ou fora da janela dá `push_error` com o motivo, e o teste reprova. O `clicar()` acusa também o que está coberto, e por quem; no toque, só o estado do jogo mostra.

## O teste (testado em `demo/teste_render.gd`)

```gdscript demo/exemplo_tela.gd#exemplo
extends Node
# testes/tela.gd: abre o jogo, aperta JOGAR e fotografa. Abra com o rodar.gd de godot-workflow.
const Dedos := preload("dedos.gd")

func testar() -> void:
	RenderingServer.render_loop_enabled = false # só desenha na hora da foto
	var arvore := get_tree()
	arvore.root.size = Vector2i(1280, 720) # com --headless, a janela nasce com 64x64
	var dedos := Dedos.new(arvore.root)
	arvore.change_scene_to_file("res://principal.tscn")
	await arvore.create_timer(0.5).timeout
	await dedos.foto("res://capturas/1-titulo.png")
	await dedos.clicar(dedos.botao("JOGAR"))
	await arvore.create_timer(0.5).timeout
	if arvore.current_scene.get("fase") != 1: # o que o jogo diz, e não o que a tela mostra
		push_error("JOGAR não abriu a fase 1")
	arvore.root.size = Vector2i(844, 390) # celular deitado
	await dedos.tocar(dedos.botao("PAUSA"))
	await dedos.foto("res://capturas/2-pausa-celular.png")
```

```bash
godot --headless --import --path .
timeout 600 xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --audio-driver Dummy --fixed-fps 60 --quit-after 36000 --path . --script res://testes/rodar.gd -- res://testes/tela.gd
```

O `xvfb-run` dá uma tela de mentira ao Linux sem monitor. Em computador com tela, tire essa parte. Sem as fotos, troque por `--headless`: cliques, toques e botões funcionam igual.

Olhe as fotos: o teste não sabe que o texto vazou do botão.

## Desligue o desenho enquanto espera

Sem placa de vídeo, quase todo o tempo vai para desenhar quadro que ninguém guarda. Medido em 1280×720 por software, com a máquina ocupada: 60 quadros levaram de 4 a 8,5 s desenhando e de 0,02 a 0,6 s sem desenhar. `RenderingServer.render_loop_enabled = false` no começo resolve, e `foto()` liga o desenho só na hora dela. A lógica, os timers, a física e os cliques continuam.

O que para junto, porque só anda em quadro desenhado:

- **Partícula de GPU, `TIME` do shader, TAA e SDFGI.** A foto sai com o efeito no começo. Peça mais quadros: `foto(arquivo, 60)` dá 1 s de fagulha.
- **`VisibleOnScreenNotifier` e `VisibleOnScreenEnabler`.** O inimigo que acorda ao entrar na tela não acorda. Nesse jogo, deixe o desenho ligado.
- **`await RenderingServer.frame_post_draw`:** com o desenho desligado, nunca volta.

## O que faz o teste mentir

- **Esperar em quadros sem `--fixed-fps 60`:** sem desenho, 60 quadros passam em poucos ms, e não em 1 s. Com ele, `create_timer(0.5)` vale 0,5 s de jogo.
- **Conferir pelo botão, e não pelo jogo.** Depois do clique, leia o estado: a fase, a mão, o dinheiro.
- **Janela pequena:** com `--headless`, ela nasce com 64×64. Dê o tamanho antes de clicar, e repita com 844×390, um celular deitado.
- **Clicar durante a animação de entrada:** o alvo ainda anda. Espere ela acabar.
- **Save e opções da rodada passada** em `user://` mudam o começo. No Linux, `XDG_DATA_HOME=$(mktemp -d)` antes do comando dá uma pasta vazia.
- **Sorteio:** chame `seed(12)` antes de apertar "novo jogo", se o jogo usa o sorteio global.
- **Peça com `Area2D`:** a física entrega o clique no passo dela. Espere dois `physics_frame` antes de conferir.

`foto()` cria a pasta com `.gdignore` dentro, para as fotos não entrarem no jogo exportado (`godot-workflow`).
