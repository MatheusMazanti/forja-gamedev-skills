---
name: recast-navigation
description: Faz inimigos e multidões acharem caminho e desviarem uns dos outros com navmesh do Recast, já embutido em Godot, Unity e Unreal e disponível na web. Use quando o inimigo trava na parede, anda em linha reta, todos se empilham, ou quando pedirem "pathfinding", "navmesh", "Recast" ou "multidão".
metadata:
  forja-origem: reel
  forja-fontes: cinco-ferramentas
  forja-verificacao: godot, fonte
---

# Recast Navigation

O Recast transforma o cenário em uma malha de área caminhável, o navmesh. A licença é livre (zlib). O repositório oficial diz que ele está por trás da navegação de Unity, Unreal e Godot, então nessas engines você já o tem: o trabalho é configurar, não instalar.

O que vem depois do navmesh muda por engine. A biblioteca traz também o Detour, que acha caminhos e desvia agentes, mas o Godot embute só o Recast: lá a busca de caminho é código da própria engine e o desvio usa a biblioteca RVO2. Tutorial e ajuste de Detour não se aplicam ao Godot. O que está testado aqui é o Godot; as notas de Unity e Unreal não foram executadas, então confirme na sua versão.

## Quando usar

- Inimigos ou NPCs que andam em cenário com obstáculo.
- Dezenas de agentes que não podem se empilhar.

**Não é esta skill:** o que o inimigo decide fazer (`enemy-ai`); grade 2D de tiles (A* em grade, como `AStarGrid2D`, é mais simples); voo livre (o navmesh é uma superfície).

## Peça assim

> Configure navegação para **[inimigos]** com raio de **[0,5 m]**, altura **[1,75 m]**, degrau de **[25 cm]** e rampa de até **[45°]**. Asse o navmesh a partir das formas de colisão. Os agentes recalculam o caminho no máximo **[4]** vezes por segundo, em quadros alternados, e desviam entre si. O corpo tem gravidade e anda com os pés no piso. Teste sem janela: ele contorna uma parede de 12 m, sobe uma rampa e chega ao alvo. Trate alvo inalcançável.

## Como fazer

1. **Meça o agente primeiro.** Raio, altura, degrau e rampa definem o que é caminhável. Cada tamanho muito diferente precisa de um navmesh próprio.
2. **Asse a partir da colisão**, não da malha visual. É mais rápido, e o caminho combina com a física.
3. **Ajuste a célula:** de 1/2 a 1/3 do raio do agente. Menor dá precisão e demora mais.
4. **Limite o recálculo.** Um caminho por agente a cada 0,25 s, em quadros diferentes, basta.
5. **Ligue o desvio** só para quem está perto do jogador.
6. **Trate o fracasso.** Alvo inalcançável devolve o caminho até o ponto mais próximo; o inimigo precisa de um comportamento para isso.
7. **Refaça por região** quando uma porta fecha ou um muro cai.

## Código

### Godot 4.8 (testado em `demo/teste.gd`)

O navmesh, assado a partir das formas de colisão dentro do nó `cenario`, que já precisa estar na árvore. A região entra como filha dele porque o navmesh sai no espaço local do cenário: pendurada em outro nó, ela só fica no lugar certo se o cenário estiver na origem, e nada avisa. Para refazer, apague a região antiga antes de chamar de novo.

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

O corpo ([demo/inimigo.gd](demo/inimigo.gd)). O caminho decide só para onde ir no plano; a altura é da gravidade e do piso:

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

Para o desvio (não entrou no teste), ligue `avoidance_enabled`, atribua a velocidade desejada a `agente.velocity` e mova o corpo no sinal `velocity_computed`, com a velocidade que ele devolver. Troque só X e Z, e mantenha o Y da gravidade.

### Web (pacote conferido no npm, não executado aqui)

[recast-navigation](https://www.npmjs.com/package/recast-navigation) 0.44.0 (MIT) traz Recast, Detour e DetourCrowd em WebAssembly, com `@recast-navigation/three` para gerar a partir de malhas do three.js.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** pacote *AI Navigation*, com `NavMeshSurface`, `NavMeshAgent` e `NavMeshObstacle` com *Carve*.
- **Unreal:** *Nav Mesh Bounds Volume* e *Detour Crowd AI Controller* para multidão.

## Verifique

- `is_on_floor()` é verdadeiro enquanto o inimigo anda. Se for sempre falso, ele está flutuando.
- Veja o navmesh em jogo (*Debug → Visible Navigation*). Ilhas soltas indicam degrau ou raio errado.
- Solte 50 agentes para o mesmo alvo e meça o quadro. Eles param em volta, não no mesmo ponto.
- Ponha o alvo em cima de um telhado sem acesso. Nada trava.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs recast-navigation`. Em um cenário fora da origem, um `CharacterBody3D` cai no chão, contorna a parede, sobe uma rampa de 18° e para no alvo, a 4 m/s o caminho todo e sem nenhum quadro no ar depois da queda.

## Armadilhas

- **Primeiro caminho vazio:** o mapa ainda não ficou pronto. Não trate como alvo inalcançável antes de `get_current_navigation_path()` trazer algum ponto.
- **Inimigo flutua, anda no ar ou não cai da plataforma:** o código copiou o Y do próximo ponto para a velocidade, ou trocou `velocity` inteiro. No teste, isso deixa o corpo até 24 cm acima do piso, e até 64 cm sem `path_height_offset`.
- **Agente vibra no meio do caminho e não avança:** o navmesh fica acima do piso, e a distância até o ponto é medida em 3D. Se a folga passa de `path_desired_distance`, o ponto nunca conta como alcançado. Use `path_height_offset`. Na cena do teste, com `cell_height` de 0,25, a folga vai de 41 a 66 cm (medida em todos os triângulos do navmesh); em um piso plano sozinho, 30 cm. Mudou a célula, meça de novo.
- **Agente corta a quina e prende na parede:** `path_desired_distance` alto. No teste, com 0,4 ele passa a 6,6 m do centro, para uma parede que vai até 6 m; com 2,0 ele trava nela.
- **Corpo parado na borda de um degrau:** `agent_max_climb` deixa o navmesh passar por cima, mas `CharacterBody3D` não sobe degrau sozinho. Use só a altura que o seu controlador vence (`character-controller`).
- **Agente vibra no destino:** o alvo está no ar. Um ponto tirado do navmesh (`map_get_closest_point`, por exemplo) fica acima do piso, e a chegada também é medida em 3D. No teste, com o alvo 47 cm acima do piso e `target_desired_distance` de 0,45, o corpo chegou embaixo dele e ficou indo e voltando sem parar. Dê como alvo um ponto do piso.
- **Baixar `target_desired_distance` não faz o agente chegar mais perto:** ele para no último ponto do caminho, por `path_desired_distance`. No teste, com 0,05 parou a 33 cm do alvo, e `is_target_reachable()` passou a dar falso.
- **Navmesh sobe na mesa:** `agent_max_climb` maior que a altura dela.
- **Ler malha visual durante o jogo** para assar trava o render, e o próprio Godot avisa.

## Skills vizinhas

`enemy-ai` decide o alvo. `performance-triage` quando há centenas de agentes. `level-design` mantém passagens com 2 vezes o raio ou mais.

Fontes: [recastnavigation](https://github.com/recastnavigation/recastnavigation), [bibliotecas embutidas no Godot 4.8](https://github.com/godotengine/godot/blob/4.8-stable/thirdparty/README.md) (lidas em 29/12/2026) e execução no Godot 4.8.
