---
name: recast-navigation
description: Faz inimigos e multidões acharem caminho e desviarem uns dos outros com navmesh do Recast, já embutido em Godot, Unity e Unreal e disponível na web. Use quando o inimigo trava na parede, anda em linha reta, todos se empilham, ou quando pedirem "pathfinding", "navmesh", "Recast" ou "multidão".
metadata:
  forja-origem: reel
  forja-fontes: cinco-ferramentas
  forja-verificacao: godot, fonte
---

# Recast Navigation

O Recast transforma o cenário em uma malha de área caminhável; o Detour, da mesma biblioteca, acha caminhos nela e desvia agentes entre si. A licença é livre (zlib). O repositório oficial diz que ele está por trás da navegação de Unity, Unreal e Godot, então nessas engines você já o tem: o trabalho é configurar, não instalar.

## Quando usar

- Inimigos ou NPCs que andam em cenário com obstáculo.
- Dezenas de agentes que não podem se empilhar.

**Não é esta skill:** o que o inimigo decide fazer (`enemy-ai`); grade 2D de tiles (A* em grade, como `AStarGrid2D`, é mais simples); voo livre (o navmesh é uma superfície).

## Peça assim

> Configure navegação para **[inimigos]** com raio de **[0,5 m]**, altura **[1,75 m]**, degrau de **[25 cm]** e rampa de até **[45°]**. Asse o navmesh a partir das formas de colisão. Os agentes recalculam o caminho no máximo **[4]** vezes por segundo, em quadros alternados, e desviam entre si. Teste sem janela: um agente contorna uma parede de 12 m e chega ao alvo. Trate alvo inalcançável.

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

```gdscript
var nav := NavigationMesh.new()
nav.agent_radius = 0.5
nav.agent_height = 1.75      # múltiplo de cell_height; outro valor é arredondado, com aviso
nav.agent_max_climb = 0.25
nav.agent_max_slope = 45.0
nav.cell_size = 0.25
nav.cell_height = 0.25       # precisa bater com navigation/3d/default_cell_height
NavigationServer3D.bake_from_source_geometry_data(nav, geometria)
regiao.navigation_mesh = nav # NavigationRegion3D

# Agente: NavigationAgent3D como filho do corpo
await get_tree().physics_frame          # o mapa só fica pronto depois do primeiro passo
agente.target_position = alvo
func _physics_process(_d):
	if agente.is_navigation_finished(): return
	var direcao := global_position.direction_to(agente.get_next_path_position())
	velocity = direcao * velocidade
	move_and_slide()
```

Para o desvio, ligue `avoidance_enabled`, atribua `agente.velocity = velocidade_desejada` e mova o corpo no sinal `velocity_computed`, com a velocidade que ele devolver.

### Web (pacote conferido no npm, não executado)

`recast-navigation` 0.44.0 (MIT) traz Recast, Detour e DetourCrowd em WebAssembly, com `@recast-navigation/three` para gerar a partir de malhas do three.js.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** pacote *AI Navigation*, com `NavMeshSurface`, `NavMeshAgent` e `NavMeshObstacle` com *Carve*.
- **Unreal:** *Nav Mesh Bounds Volume* e *Detour Crowd AI Controller* para multidão.

## Verifique

- `node bancada/godot.mjs recast-navigation`: o agente desvia mais de 6,1 m de lado e chega.
- Veja o navmesh em jogo (*Debug → Visible Navigation*). Ilhas soltas indicam degrau ou raio errado.
- Solte 50 agentes para o mesmo alvo e meça o quadro. Eles param em volta, não no mesmo ponto.
- Ponha o alvo em cima de um telhado sem acesso. Nada trava.

## Armadilhas

- **Primeiro caminho vazio:** pedido antes do primeiro passo de física.
- **Agente corta a quina e raspa na parede:** `path_desired_distance` alto. No teste, com 0,5, ele passou 20 cm mais perto do que o caminho calculado.
- **Agente vibra no destino:** `target_desired_distance` menor que o passo por quadro.
- **Navmesh sobe na mesa:** `agent_max_climb` maior que a altura dela.
- **Ler malha visual durante o jogo** para assar trava o render, e o próprio Godot avisa.

## Skills vizinhas

`enemy-ai` decide o alvo. `performance-triage` quando há centenas de agentes. `level-design` mantém passagens com 2 vezes o raio ou mais.

Fontes: [recastnavigation](https://github.com/recastnavigation/recastnavigation) e execução no Godot 4.8.
