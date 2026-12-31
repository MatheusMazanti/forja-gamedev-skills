# Recast Navigation no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: em um cenário fora da origem, um `CharacterBody3D` com gravidade contorna uma parede de 12 m, sobe uma rampa de 18° e para no alvo, a 4 m/s o caminho todo e sem nenhum quadro no ar depois da queda. O desvio entre agentes não entrou no teste.

O Godot embute só o Recast. A busca de caminho é código da própria engine, e o desvio usa a biblioteca RVO2: tutorial e ajuste de Detour não se aplicam aqui.

## O navmesh (testado em `demo/teste.gd`)

Assado a partir das formas de colisão dentro do nó `cenario`, que já precisa estar na árvore. A região entra como filha dele porque o navmesh sai no espaço local do cenário: pendurada em outro nó, ela só fica no lugar certo se o cenário estiver na origem, e nada avisa. Para refazer, apague a região antiga antes de chamar de novo.

```gdscript demo/teste.gd#navmesh
func assar(cenario: Node3D) -> NavigationRegion3D:
	var nav := NavigationMesh.new()
	nav.geometry_parsed_geometry_type = NavigationMesh.PARSED_GEOMETRY_STATIC_COLLIDERS
	nav.agent_radius = 0.5
	nav.agent_height = 1.75      # múltiplo de cell_height; outro valor é arredondado, com aviso
	nav.agent_max_climb = 0.25
	nav.agent_max_slope = 45.0
	nav.cell_size = 0.25
	nav.cell_height = 0.25       # igual a navigation/3d/default_cell_height; se for menor, o Godot avisa
	var geometria := NavigationMeshSourceGeometryData3D.new()
	NavigationServer3D.parse_source_geometry_data(nav, geometria, cenario)
	NavigationServer3D.bake_from_source_geometry_data(nav, geometria)
	var regiao := NavigationRegion3D.new()
	regiao.navigation_mesh = nav
	cenario.add_child(regiao)    # o navmesh sai no espaço do cenário: em outro pai, fica fora do lugar
	return regiao
```

## O agente e o corpo (testados em `demo/teste.gd`)

O agente, filho do corpo:

```gdscript demo/teste.gd#agente
func criar_agente() -> NavigationAgent3D:
	var agente := NavigationAgent3D.new()
	agente.name = "Agente"
	agente.path_height_offset = 0.4      # desconta a folga entre o navmesh e o piso
	agente.path_desired_distance = 0.4   # medida em 3D: precisa ser maior que a folga que sobrar
	agente.target_desired_distance = 0.6
	return agente
```

O corpo ([demo/inimigo.gd](../demo/inimigo.gd)). O caminho decide só para onde ir no plano; a altura é da gravidade e do piso:

```gdscript demo/inimigo.gd#inimigo
extends CharacterBody3D
# Origem do corpo nos pés. Precisa de um CollisionShape3D e de um NavigationAgent3D chamado "Agente".

@export var velocidade := 4.0
@onready var agente: NavigationAgent3D = $Agente

func _physics_process(delta: float) -> void:
	var rumo := Vector3.ZERO
	if not agente.is_navigation_finished():
		rumo = agente.get_next_path_position() - global_position
		rumo.y = 0.0                  # só o plano interessa: contar a altura do ponto deixa o corpo mais lento perto dele
		rumo = rumo.normalized() * velocidade
	velocity.x = rumo.x
	velocity.z = rumo.z
	if not is_on_floor():
		velocity += get_gravity() * delta # a altura é da gravidade e do piso: copiar a do caminho faz o corpo flutuar
	move_and_slide()
```

Pode dar o `target_position` logo depois de assar. O mapa ainda leva alguns passos de física para ficar pronto (4 ou 5 no teste), e o agente refaz o pedido sozinho quando ele muda. Nesse intervalo, `is_target_reachable()` dá falso mesmo com o alvo ao alcance.

## O desvio

Não entrou no teste. Ligue `avoidance_enabled`, atribua a velocidade desejada a `agente.velocity` e mova o corpo no sinal `velocity_computed`, com a velocidade que ele devolver. Troque só X e Z, e mantenha o Y da gravidade.

## Conferir

- `is_on_floor()` é verdadeiro enquanto o inimigo anda. Se for sempre falso, ele está flutuando.
- Veja o navmesh em jogo com *Debug → Visible Navigation*. Ilhas soltas indicam degrau ou raio errado.

## Só no Godot

- **Primeiro caminho vazio:** o mapa ainda não ficou pronto. Não trate como alvo inalcançável antes de `get_current_navigation_path()` trazer algum ponto.
- **Inimigo flutua, anda no ar ou não cai da plataforma:** o código copiou o Y do próximo ponto para a velocidade, ou trocou `velocity` inteiro. No teste, isso deixa o corpo até 24 cm acima do piso, e até 64 cm sem `path_height_offset`.
- **Agente vibra no meio do caminho e não avança:** o navmesh fica acima do piso, e a distância até o ponto é medida em 3D. Se a folga passa de `path_desired_distance`, o ponto nunca conta como alcançado. Use `path_height_offset`. Na cena do teste, com `cell_height` de 0,25, a folga vai de 41 a 66 cm (medida em todos os triângulos do navmesh); em um piso plano sozinho, 30 cm. Mudou a célula, meça de novo.
- **Agente corta a quina e prende na parede:** `path_desired_distance` alto. No teste, com 0,4 ele passa a 6,6 m do centro, para uma parede que vai até 6 m; com 2,0 ele trava nela.
- **Corpo parado na borda de um degrau:** `agent_max_climb` deixa o navmesh passar por cima, mas `CharacterBody3D` não sobe degrau sozinho.
- **Agente vibra no destino:** o alvo está no ar. Um ponto tirado do navmesh (`map_get_closest_point`, por exemplo) fica acima do piso, e a chegada também é medida em 3D. No teste, com o alvo 47 cm acima do piso e `target_desired_distance` de 0,45, o corpo chegou embaixo dele e ficou indo e voltando sem parar. Dê como alvo um ponto do piso.
- **Baixar `target_desired_distance` não faz o agente chegar mais perto:** ele para no último ponto do caminho, por `path_desired_distance`. No teste, com 0,05 parou a 33 cm do alvo, e `is_target_reachable()` passou a dar falso.
- **Ler malha visual durante o jogo** para assar trava o render, e o próprio Godot avisa.

Fonte: [bibliotecas embutidas no Godot 4.8](https://github.com/godotengine/godot/blob/4.8-stable/thirdparty/README.md) (aberta em 29/12/2026) e execução no Godot 4.8.
