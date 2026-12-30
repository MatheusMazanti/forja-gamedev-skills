# Performance triage no Godot

**Prova:** executado no Godot 4.8. Em `demo/teste.gd`: a troca de qualidade em cinco aparelhos simulados e em um jogo que trava de verdade. Em `demo/teste_render.gd`, nos três renderizadores: o que cada nível muda na imagem e na memória de vídeo.

## Medir

*Debugger → Profiler* e *Monitors*, ou `Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)`. Meça o jogo exportado, fora do editor. Para `scripts/quadros.py`, grave um tempo em ms por linha, com `Time.get_ticks_usec()`, e não com o `delta`: em um quadro de 400 ms, o `delta` do teste veio com 143.

## Qualidade automática (testada em `demo/teste.gd`)

Salve como `qualidade_automatica.gd` e registre em *Project Settings → Globals → Autoload*. É a mesma regra do navegador, explicada no `SKILL.md`:

```gdscript demo/qualidade_automatica.gd#automatica
extends Node
## Autoload. Escolhe a qualidade pelo tempo de quadro, com o jogo rodando: desce rápido, sobe com cuidado e não fica indo e voltando.
signal mudou(nivel: int)

var nivel := 1        # onde começa, e 0 é o mais leve
var maximo := 2       # o nível mais alto
var alvo := 60.0      # o FPS que o jogo quer
var _tempos: Array[float] = []
var _soma := 0.0
var _boas := 0
var _pular := 5
var _antes := 0

func _process(_delta: float) -> void:
	var agora := Time.get_ticks_usec()  # delta não serve: o Godot corta o dele quando o quadro demora
	if _antes > 0:
		quadro((agora - _antes) / 1000.0)
	_antes = agora

func _notification(o_que: int) -> void:
	if o_que == NOTIFICATION_UNPAUSED:
		limpar()

## Joga fora a medida em curso. A volta da pausa chama sozinha: o tempo parado não é um quadro, e os primeiros depois dele engasgam.
func limpar() -> void:
	_tempos.clear()
	_soma = 0.0
	_pular = 5

## Uma vez por quadro. ms: o tempo desde o quadro anterior.
func quadro(ms: float) -> void:
	if _pular > 0:                           # os primeiros quadros depois da troca compilam shader
		_pular -= 1
		return
	_tempos.append(ms)
	_soma += ms
	if _soma < 1500.0 or _tempos.size() < 8:  # decide a cada 1,5 s
		return
	_tempos.sort()
	var tres_quartos := _tempos[int(_tempos.size() * 0.75)]
	var quase_todos := _tempos[int(_tempos.size() * 0.9)]
	_tempos.clear()
	_soma = 0.0
	if tres_quartos > 1250.0 / alvo:         # 20,8 ms a 60 FPS: um quarto dos quadros atrasou
		_boas = 0
		if nivel > 0:
			maximo = nivel - 1               # não volta ao nível que engasgou: é o que impede o vaivém
			_ir(nivel - 1)
	elif quase_todos > 1110.0 / alvo:        # 18,5 ms a 60 FPS
		_boas = 0
	else:
		_boas += 1
		if _boas >= 3 and nivel < maximo:
			_ir(nivel + 1)

func _ir(novo: int) -> void:
	nivel = novo
	_boas = 0
	_pular = 5
	mudou.emit(nivel)
```

- **A pausa não conta:** o nó para com `get_tree().paused`, e a medida recomeça na volta. Menu que não pausa a árvore pede `set_process(false)` e, ao fechar, `limpar()` e `set_process(true)`.
- **Se a pessoa escolher um nível nas opções,** chame `set_process(false)` e aplique o dela.
- **Guarde `nivel`** com `save-system`, e comece por ele. No celular, sem nada guardado, comece em 0.

## Os três níveis (testados em `demo/teste_render.gd`)

No mesmo arquivo. Ligue com `QualidadeAutomatica.mudou.connect(func(n): QualidadeAutomatica.aplicar(n, get_viewport(), ambiente))` na fase, e chame `aplicar` uma vez ao abrir:

```gdscript demo/qualidade_automatica.gd#niveis
const NIVEIS := [
	{escala = 0.6, sombra = 1024, msaa = Viewport.MSAA_DISABLED, glow = false},
	{escala = 0.8, sombra = 2048, msaa = Viewport.MSAA_DISABLED, glow = true},
	{escala = 1.0, sombra = 4096, msaa = Viewport.MSAA_4X, glow = true},
]

## O que cada nível muda na imagem. ambiente: o Environment da fase.
static func aplicar(qual: int, viewport: Viewport, ambiente: Environment) -> void:
	var q: Dictionary = NIVEIS[qual]
	viewport.scaling_3d_scale = q.escala     # só o 3D: a interface continua nítida
	viewport.msaa_3d = q.msaa
	RenderingServer.directional_shadow_atlas_set_size(q.sombra, true)
	ambiente.glow_enabled = q.glow
```

| Renderizador | Nível 0 | Nível 1 | Nível 2 |
|---|---|---|---|
| Forward+ | 16 MB | 25 MB | 66 MB |
| Mobile | 12 MB | 20 MB | 53 MB |
| Compatibility | 10 MB | 10 MB | 18 MB |

Memória de vídeo a 640 × 360, em uma cena com um sol e uma peça. Trocar nove vezes não deixou sobra.

- **Em 2D, `scaling_3d_scale` e o MSAA 3D não fazem nada.** Os níveis mudam `amount_ratio` das `GPUParticles2D`, `shadow_enabled` das `PointLight2D` e o `glow_enabled` do ambiente.
- **No Forward+,** `ssao_enabled`, `ssil_enabled`, `sdfgi_enabled` e `volumetric_fog_enabled` costumam ser os mais caros: deixe-os só no nível mais alto.
