# VR e AR no Godot, com OpenXR

**Prova:** executado no Godot 4.8 (`demo/teste.gd`), com o Jolt e com cabeça e controles de mentira, sem headset. O `inicio_xr.gd` rodou à parte, em 30/12/2026, em uma sessão de verdade do OpenXR: a do Monado, um runtime livre com aparelho simulado. As armadilhas do Godot XR Tools foram reproduzidas com a versão 4.6.0.

## Ligue no projeto

O bloco não foi executado pela bancada. Os nomes foram lidos no executável da 4.8, e as [opções explicadas](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/xr/openxr_settings.rst), na documentação, aberta em 30/12/2026.

```ini
[xr]
openxr/enabled=true
openxr/startup_alert=false      ; o jogo trata a falta de headset, sem janela de aviso
openxr/reference_space=1        ; 1 é Stage, para andar pela sala; 0 é Local, para cockpit; 2 é Local Floor
openxr/foveation_level=3        ; 0 a 3; comece no máximo e desça se a borda incomodar
openxr/foveation_dynamic=true
openxr/extensions/hand_interaction_profile=true  ; só se o jogo aceita dedos; veja "Só com as mãos"
shaders/enabled=true            ; sem isto, a imagem sai errada nos dois olhos
```

O foveation se desliga sozinho com glow ou DOF ligados. Para headset com Android, a documentação pede o renderer Compatibility por enquanto.

A cena: `XROrigin3D` com uma `XRCamera3D` e dois `XRController3D` (tracker `left_hand` e `right_hand`, pose `grip`). Nos três filhos, `Process Mode` em `Always`: sem isso, o jogo pausado congela a cabeça da pessoa. Com a interpolação da física ligada no projeto, desligue-a neles, ou a vista treme.

## Escreva ou use o Godot XR Tools

O [Godot XR Tools](https://github.com/GodotVR/godot-xr-tools) (MIT) traz teleporte, corpo que não atravessa parede, ponteiro para menu, encaixes, escalada e mãos com pose. Para um jogo inteiro, comece por ele. Quatro ajustes, porque o valor de fábrica não é o desta skill:

| Nó | Mude | Por quê |
|---|---|---|
| `MovementTurn` | `step_turn_angle` 30, `step_turn_delay` 0 | de fábrica, segurar o analógico gira 20° a cada 0,2 s |
| `Vignette` | `auto_adjust` desligado; `radius` de 1 a 0,35 pelo seu código, só quando o analógico move | de fábrica, a 3 m/s ela para em 0,80, fora da borda da tela, e conta os passos que a pessoa dá na sala |
| `MovementDirect` | `max_speed` 1,5 | de fábrica, 3 m/s |
| `FunctionPickup` | depois de teleportar, `_velocity_averager.clear()` | a média é no espaço do mundo: soltar logo depois de um teleporte de 6 m jogou a bola a 108 m/s |

Copiar a pasta não basta. Quem cria os autoloads `XRToolsUserSettings` e `XRToolsRumbleManager` é o plugin, ao ser ligado no editor. Projeto montado por linha de comando precisa dos dois em `[autoload]`, ou nada do addon compila.

O código abaixo é para quem quer só o essencial, ou precisa do arremesso certo.

## Começar a sessão (rodou no Monado)

```gdscript demo/inicio_xr.gd#inicio
extends Node
## Autoload ou nó na cena principal. Sem headset, o jogo segue na tela comum, com sem_aparelho para você ligar a câmera de mesa.

signal sem_aparelho
signal recentrar  ## a pessoa segurou o botão de recentrar: reponha a altura e os painéis

@export var taxa_alvo := 90.0  ## a maior taxa que o SEU jogo sustenta
var xr: OpenXRInterface
var _pausei := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	xr = XRServer.find_interface("OpenXR") as OpenXRInterface
	if not xr or not xr.is_initialized():
		sem_aparelho.emit.call_deferred()
		return
	var tela := get_viewport()
	tela.use_xr = true
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)  # quem dá o ritmo é o aparelho
	if RenderingServer.get_rendering_device():
		tela.vrs_mode = Viewport.VRS_XR  # sem isto, o foveation do projeto não vale no Mobile nem no Forward+
	xr.session_begun.connect(_ao_comecar)
	xr.session_visible.connect(perder_foco)
	xr.session_focussed.connect(voltar_foco)
	xr.pose_recentered.connect(func() -> void: recentrar.emit())


## Menu do sistema aberto, ou aparelho fora da cabeça.
func perder_foco() -> void:
	_pausei = _pausei or not get_tree().paused
	get_tree().paused = true


## Só desfaz a pausa que é daqui: quem abriu o menu do sistema com o jogo pausado volta para o jogo pausado.
func voltar_foco() -> void:
	if _pausei:
		get_tree().paused = false
	_pausei = false


func _ao_comecar() -> void:
	var taxa := escolher_taxa(xr.get_available_display_refresh_rates(), xr.get_display_refresh_rate())
	if taxa > 0.0:
		xr.set_display_refresh_rate(taxa)
		Engine.physics_ticks_per_second = roundi(taxa)  # a 60, o que a mão empurra treme em um aparelho de 72 ou 90


## A maior oferta que não passa do alvo. Sem lista, fica a que o aparelho já usa; 0 é "ele não diz".
func escolher_taxa(ofertas: Array, atual: float) -> float:
	var cabem := ofertas.filter(func(x: float) -> bool: return x <= taxa_alvo + 0.5)
	return atual if ofertas.is_empty() else ofertas.min() if cabem.is_empty() else cabem.max()
```

`session_visible` chega também logo antes de `session_focussed`, no começo: por isso o jogo pausa e despausa em um piscar.

## O corpo (testado)

```gdscript demo/corpo_xr.gd#corpo
class_name CorpoXR
extends XROrigin3D
## Locomoção mexe no XROrigin3D. A XRCamera3D é da cabeça da pessoa: o código nunca encosta nela.

@export var cabeca: XRCamera3D
@export var graus_por_passo := 30.0
@export var altura_do_jogo := 1.65  ## m dos olhos para os quais o jogo foi desenhado; usada só no modo sentado

var _armado := true
var _subida := 0.0  # m que quem joga sentado está acima do chão do jogo


## Um passo por empurrão do analógico. Chame a cada quadro com o Vector2 de "primary".
func girar_em_passos(analogico: Vector2) -> void:
	if analogico.length() < 0.3:
		_armado = true
	if not _armado or absf(analogico.x) < 0.7 or absf(analogico.x) < absf(analogico.y):
		return
	_armado = false
	girar(-signf(analogico.x) * graus_por_passo)


## Gira em volta da CABEÇA. Girar o nó direto arrasta para o lado quem andou pela sala.
func girar(graus: float) -> void:
	var eixo := cabeca.global_position
	var giro := Basis(Vector3.UP, deg_to_rad(graus))
	global_transform = Transform3D(giro * global_basis, eixo + giro * (global_position - eixo))


## Põe a cabeça em cima do destino, que é um ponto do chão. Quem joga sentado continua na altura do jogo.
func teleportar(destino: Vector3) -> void:
	var desvio := cabeca.global_position - global_position
	global_position = destino + Vector3(-desvio.x, _subida, -desvio.z)


## Quem joga sentado vê da altura do jogo. Chame com a pessoa olhando para a frente, e de novo no pose_recentered.
func ajustar_altura(sentado: bool, chao: float) -> void:
	_subida = maxf(0.0, altura_do_jogo - cabeca.position.y) if sentado else 0.0
	global_position.y = chao + _subida
```

## Pegar e arremessar (testado)

Ligue `destacou` ao contorno ou ao brilho do objeto: sem isso, a pessoa não sabe o que vai pegar. Falta aqui pegar de longe, por raio. O `FunctionPickup` do Godot XR Tools já vem com isso (`ranged_enable`, 5 m).

```gdscript demo/mao_xr.gd#mao
class_name MaoXR
extends XRController3D
## Pega e larga RigidBody3D que esteja no grupo "pegavel". Fica dentro do XROrigin3D, com tracker e pose "grip" escolhidos no Inspector.

const Arremesso := preload("arremesso.gd")  # na mesma pasta

signal destacou(corpo: RigidBody3D)  ## o que ela pegaria agora, ou null: acenda-o antes do aperto
signal pegou(corpo: RigidBody3D)
signal largou(corpo: RigidBody3D, velocidade: Vector3)

@export var alcance := 0.1        ## m da mão até a superfície do objeto
@export_flags_3d_physics var camada := 1
@export var aperta := 0.6         ## o gatilho treme: fecha acima deste
@export var larga := 0.4          ## e abre abaixo deste
@export var guarda := 2.0         ## s que o objeto espera a mão que as câmeras perderam

var presa: RigidBody3D
var destaque: RigidBody3D
var velocidade_do_corpo := Vector3.ZERO  ## a de quem anda no analógico; o jogo mantém em dia, e o objeto largado a herda
var _encaixe: Transform3D         # o objeto visto da mão
var _fechada := false
var _memoria := Arremesso.new()
var _esfera := SphereShape3D.new()
var _t := 0.0
var _sumida := 0.0                # s sem ver a mão


func _process(delta: float) -> void:
	_t += delta
	if presa:
		presa.global_transform = global_transform * _encaixe  # aqui, e não no passo da física: a mão que se vê anda por quadro
		if get_has_tracking_data():
			var no_corpo := transform * _encaixe
			_memoria.guardar(_t, no_corpo * _centro(), no_corpo.basis)
	# Com o menu do sistema aberto, ou sem ver os dedos, o OpenXR manda o grip em 0. Não é a mão que abriu.
	if get_tree().paused:
		return
	_sumida = 0.0 if get_has_tracking_data() else _sumida + delta
	if _sumida > 0.0 and _sumida < guarda:
		return
	var valor := get_float(&"grip")
	if _fechada and valor <= larga:
		_fechada = false
		soltar()
	if not presa:
		_destacar(_procurar())
	if not _fechada and valor >= aperta:
		_fechada = true
		_pegar()


func _destacar(corpo: RigidBody3D) -> void:
	if corpo == destaque:
		return
	destaque = corpo
	destacou.emit(corpo)
	if corpo:
		trigger_haptic_pulse("haptic", 0.0, 0.2, 0.015, 0.0)


## O mais perto da palma, pela superfície. O destaque atual só perde para quem ganha com folga: sem ela, ele pisca entre dois vizinhos.
func _procurar() -> RigidBody3D:
	var busca := PhysicsShapeQueryParameters3D.new()
	_esfera.radius = alcance
	busca.shape = _esfera
	busca.transform = Transform3D(Basis.IDENTITY, global_position)
	busca.collision_mask = camada
	var melhor: RigidBody3D = null
	var menor := INF
	while true:
		var perto := get_world_3d().direct_space_state.get_rest_info(busca)  # um corpo por vez; intersect_shape devolve todos, sem ordem
		if perto.is_empty():
			break
		busca.exclude += [perto.rid]
		var corpo := instance_from_id(perto.collider_id) as RigidBody3D
		if not corpo or not corpo.is_in_group(&"pegavel") or corpo.has_meta(&"mao"):
			continue
		var d := global_position.distance_to(perto.point) * (0.7 if corpo == destaque else 1.0)
		if d < menor:
			menor = d
			melhor = corpo
	return melhor


func _pegar() -> void:
	if not destaque:
		return
	presa = destaque
	_destacar(null)
	presa.set_meta(&"mao", self)
	presa.freeze_mode = RigidBody3D.FREEZE_MODE_KINEMATIC
	presa.freeze = true
	_encaixe = global_transform.affine_inverse() * presa.global_transform
	_memoria.esquecer()
	trigger_haptic_pulse("haptic", 0.0, 0.5, 0.03, 0.0)
	pegou.emit(presa)


## Chame também quando o jogo tirar o objeto da mão.
func soltar() -> void:
	if not presa:
		return
	var corpo := presa
	var saida := _memoria.soltar(_t)
	var espaco := (get_parent() as Node3D).global_basis.orthonormalized()
	presa = null
	corpo.remove_meta(&"mao")
	corpo.freeze = false
	corpo.linear_velocity = espaco * saida[0] + velocidade_do_corpo
	corpo.angular_velocity = espaco * saida[1]
	largou.emit(corpo, corpo.linear_velocity)


## linear_velocity é a do centro de massa. Em uma espada, ele anda bem mais do que o cabo.
## RigidBody3D.center_of_mass e body_get_param respondem zero no Jolt, o motor de física dos projetos novos.
func _centro() -> Vector3:
	return PhysicsServer3D.body_get_direct_state(presa.get_rid()).center_of_mass_local
```

```gdscript demo/arremesso.gd#arremesso
class_name ArremessoXR
extends RefCounted
## A velocidade do que a mão larga. Guarde o centro de massa do OBJETO, no espaço do XROrigin3D: teleporte e giro não entram na conta.

var memoria := 0.12  ## s de amostras guardadas
var janela := 0.04   ## s do trecho em que a velocidade é medida
var cego := 0.2      ## s que a memória ainda vale depois de perder a mão de vista
var _t: Array[float] = []
var _p: Array[Vector3] = []
var _q: Array[Quaternion] = []


func esquecer() -> void:
	_t.clear(); _p.clear(); _q.clear()


## Uma vez por quadro, com o objeto na mão. t em segundos.
func guardar(t: float, p: Vector3, base: Basis) -> void:
	_t.push_back(t); _p.push_back(p); _q.push_back(base.get_rotation_quaternion())
	while t - _t[0] > memoria:
		_t.pop_front(); _p.pop_front(); _q.pop_front()


## O trecho mais rápido da memória: quando o dedo abre, a mão já está freando. t é o instante de agora: sem ver a mão, a memória para no tempo e vence. Devolve [m/s, rad/s].
func soltar(t: float) -> Array[Vector3]:
	var melhor: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
	if _t.is_empty() or t - _t[-1] > cego:
		return melhor
	for i in _t.size():
		var j := i + 1
		while j < _t.size() and _t[j] - _t[i] < janela - 1e-6:
			j += 1
		if j >= _t.size():
			break
		var dt := _t[j] - _t[i]
		var v := (_p[j] - _p[i]) / dt
		if v.length() >= melhor[0].length():
			var d := _q[j] * _q[i].inverse()
			if d.w < 0.0:
				d = -d  # q e -q são a mesma rotação; esta é a do lado curto
			melhor = [v, d.get_axis() * d.get_angle() / dt if d.get_angle() > 1e-5 else Vector3.ZERO]
	return melhor
```

## Só com as mãos

Não executado aqui em um headset; as ações foram lidas no [código do action map](https://github.com/godotengine/godot/blob/4.8-stable/modules/openxr/action_map/openxr_action_map.cpp) e na [documentação](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/xr/openxr_hand_tracking.rst), em 30/12/2026.

- Com `hand_interaction_profile` ligado, os dedos chegam pelos mesmos `left_hand` e `right_hand`. No action map padrão, **fechar o punho é `grip`** e **a pinça é `trigger`**: a `MaoXR` pega sem mudar nada. Action map antigo, salvo no projeto, precisa ganhar o perfil *Hand Interaction*. O preset do headset também precisa pedir rastreamento de mãos.
- **`primary` não existe.** Dê outro gesto ao teleporte, como mirar com a pinça fechada e soltar, e ponha o giro em um botão no mundo.
- **Mão fora da vista manda `grip` em 0,** como a mão que abriu. A `MaoXR` espera `guarda` segundos antes de largar.

## Testar sem o aparelho (testado)

A `XRCamera3D` e os `XRController3D` não conhecem o OpenXR: eles escutam *trackers* do `XRServer`. Um tracker de mentira move a cena inteira, sem janela e sem runtime.

```gdscript demo/aparelho_falso.gd#falso
class_name AparelhoFalso
extends RefCounted
## Cabeça e controles de mentira para testar sem headset: a XRCamera3D e os XRController3D da cena obedecem a eles.
## Ponha antes uma Camera3D comum na cena e deixe-a como atual: sem aparelho, a XRCamera3D atual acusa "p_projections.is_empty()" a cada quadro.

var cabeca := XRPositionalTracker.new()
var maos: Dictionary[StringName, XRControllerTracker] = {}


func _init() -> void:
	cabeca.type = XRServer.TRACKER_HEAD
	cabeca.name = &"head"
	XRServer.add_tracker(cabeca)
	for nome: StringName in [&"left_hand", &"right_hand"]:
		var mao := XRControllerTracker.new()
		mao.name = nome
		mao.hand = XRPositionalTracker.TRACKER_HAND_LEFT if nome == &"left_hand" else XRPositionalTracker.TRACKER_HAND_RIGHT
		XRServer.add_tracker(mao)
		maos[nome] = mao


## As poses são do espaço do XROrigin3D, como as do aparelho.
func por_cabeca(xf: Transform3D) -> void:
	cabeca.set_pose(&"default", xf, Vector3.ZERO, Vector3.ZERO, XRPose.XR_TRACKING_CONFIDENCE_HIGH)


func por_mao(nome: StringName, xf: Transform3D) -> void:
	for pose: StringName in [&"default", &"aim", &"grip"]:
		maos[nome].set_pose(pose, xf, Vector3.ZERO, Vector3.ZERO, XRPose.XR_TRACKING_CONFIDENCE_HIGH)


## valor: float para "grip" e "trigger", Vector2 para "primary", bool para os botões. São os nomes do action map.
func apertar(nome: StringName, acao: StringName, valor: Variant) -> void:
	maos[nome].set_input(acao, valor)


## As câmeras perderam a mão: o nó fica na última pose, e get_has_tracking_data() passa a falso. Com dedos, mande junto o "grip" em 0.
func sumir(nome: StringName) -> void:
	for pose: StringName in [&"default", &"aim", &"grip"]:
		maos[nome].invalidate_pose(pose)


## Tire no fim do teste: enquanto existem, o aparelho de verdade disputa a mesma câmera.
func remover() -> void:
	XRServer.remove_tracker(cabeca)
	for mao: XRControllerTracker in maos.values():
		XRServer.remove_tracker(mao)
```

Ponha a pose, aperte, espere **dois** `process_frame` e pergunte: o nó só lê o botão no quadro seguinte. Para arremessar, mova a mão um pouco a cada quadro, pelo tempo que passou, e não por quadro. Comece o teste com `Engine.max_physics_steps_per_frame = 1`: sem ele, um engasgo da máquina vira um quadro de 0,1 s com até oito passos da física, a mão salta, e o teste certo reprova de vez em quando. O [teste.gd](../demo/teste.gd) faz o caminho inteiro, com uma espada de verdade na física.

Para provar também a sessão, o caminho no Linux é o Monado, que não foi executado pela bancada, mas rodou aqui com o Mobile e o Vulkan por software:

```bash
apt-get install -y monado-service libopenxr1-monado xvfb mesa-vulkan-drivers
export XDG_RUNTIME_DIR=/tmp/xr XRT_COMPOSITOR_NULL=1 SIMULATED_ENABLE=1; mkdir -pm 700 $XDG_RUNTIME_DIR
sleep 600 | monado-service &              # sem entrada aberta, ele fecha na hora
XR_RUNTIME_JSON=/usr/share/openxr/1/openxr_monado.json xvfb-run -a godot --path . --rendering-method mobile
```

A cabeça simulada anda sozinha. Os controles existem e não têm pose. O aparelho simulado é de 20 Hz, e o `inicio_xr.gd` leva a física para 20: não meça desempenho nele. Para ver as lentes e jogar com controles simulados no Linux, a Meta tem um caminho pronto para agentes, o [XR Simulator com Godot](https://github.com/meta-quest/agentic-tools/tree/main/skills/hz-godot-vr-on-xr-simulator), lido em 30/12/2026 e não executado aqui.

## AR

- **Ver a sala (passthrough):** `xr.environment_blend_mode = XRInterface.XR_ENV_BLEND_MODE_ALPHA_BLEND`, depois de conferir que ele está em `get_supported_environment_blend_modes()`, com `get_viewport().transparent_bg = true` e fundo do `Environment` em cor preta com alfa 0. No Quest, precisa do plugin [OpenXR Vendors](https://github.com/GodotVR/godot_openxr_vendors) e da opção no preset de exportação.
- **Luz:** com o fundo transparente, o céu deixa de iluminar. Ponha luz ambiente por cor, ou tudo fica preto.
- **Chão, mesa e âncora:** ligue `openxr/extensions/spatial_entity/enabled`, `enable_plane_tracking`, `enable_builtin_plane_detection` e `enable_spatial_anchors`. Cada plano e cada âncora vira um tracker, que um nó `XRAnchor3D` segue.
- **Sombra no chão de verdade:** um plano com `render_mode shadow_to_opacity`.

Da [documentação de passthrough](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/xr/ar_passthrough.rst) e da de [entidades espaciais](https://github.com/godotengine/godot-docs/blob/4.8/tutorials/xr/openxr_spatial_entities.rst), abertas em 30/12/2026. O Monado daqui só oferece o modo opaco, então a AR não foi executada.

## Exportar

- **Headset com Android:** *Project > Install Android Build Template*, preset com *Use Gradle Build* e *XR Mode* em *OpenXR*, um preset por marca. Desde a 4.6 o plugin de cada marca é opcional para rodar, e continua recomendado para a loja.
- **Navegador:** só o Compatibility, com a interface `WebXR` no lugar da `OpenXR`: `session_mode`, `required_features = "local-floor"` e `initialize()` dentro do clique. Os nomes `grip` e `trigger` são os mesmos, mas o analógico é `thumbstick`, e não `primary`.
- **Vision Pro:** a interface é `visionOS`, e precisa de `initialize()`.

## Só no Godot

- **`Condition "p_projections.is_empty()" is true` a cada quadro:** a `XRCamera3D` é a câmera atual e não há aparelho. Sem headset, deixe outra câmera atual.
- **Física a 60 Hz:** é o padrão, e o que a mão empurra treme em um headset de 72 ou 90. O `inicio_xr.gd` acerta.
- **Nunca use `--headless` para uma sessão de XR.** Sem desenho, o OpenXR não começa. Ele serve para o teste com o aparelho falso.
- **O `openxr_action_map.tres` padrão não traz o controle do Quest 3** (`meta/touch_plus_controller`). Lido no executável da 4.8. No simulador da Meta, nenhum botão chega sem ele: acrescente o perfil no editor de Action Map.
- **Pós-processo:** muitos efeitos ainda não desenham certo em dois olhos. Teste um por um no headset.
