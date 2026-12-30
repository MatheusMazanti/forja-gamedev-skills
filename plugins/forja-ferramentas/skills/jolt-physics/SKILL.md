---
name: jolt-physics
description: Ativa e ajusta o motor de física Jolt no Godot ou na web para pilhas estáveis, veículos, ragdolls e muitos corpos. Use quando caixas tremem ou explodem, objetos rápidos atravessam paredes, a física fica lenta com muitos corpos, ou quando pedirem "Jolt", "física realista" ou "trocar o motor de física".
metadata:
  forja-origem: reel
  forja-fontes: cinco-ferramentas
  forja-verificacao: godot, fonte
---

# Jolt Physics

Jolt é um motor de corpos rígidos em C++, livre (licença MIT). O vídeo diz que é o mesmo de Horizon Forbidden West e Death Stranding 2, e o repositório oficial confirma os dois. No Godot ele já vem embutido, então não há nada para instalar. Há algo para ligar.

## Quando usar

- Jogo 3D no Godot com corpos rígidos, empilhamento, veículos ou ragdoll.
- Projeto web que precisa de física 3D sólida (pacote `jolt-physics` no npm).

**Não é esta skill:** jogo 2D (o Jolt é só 3D); personagem controlado por código (`character-controller`); dirigibilidade de carro (`vehicle-handling`).

## Peça assim

> Ative o Jolt como motor de física 3D em **[projeto Godot 4.8]** e prove que ele está rodando, sem confiar só na configuração. Depois monte um teste sem janela: uma pilha de **[6]** caixas que não pode sair do lugar em 2 s e um projétil a **[200 m/s]** que não pode atravessar uma parede de 10 cm. Corrija massas e escalas fora do razoável.

## Como fazer

1. **Escolha o motor de forma explícita.** Em um `project.godot` escrito à mão ou por IA, o valor `DEFAULT` significa GodotPhysics, e não Jolt. Testamos no 4.8: a configuração parece certa e o motor é o outro. O gerenciador de projetos do editor pode gravar Jolt por você; confira o arquivo.
2. **Trabalhe em escala real.** Corpos dinâmicos de 0,1 a 10 m e gravidade de 9,8. Caixa de 200 m "que cai devagar" é erro de escala.
3. **Mantenha a razão de massas** abaixo de uns 10 para 1 entre corpos que se apoiam.
4. **Ligue CCD só em objetos rápidos.** A 60 passos por segundo, 200 m/s são 3,3 m por passo.
5. **Suba os passos do solver só se precisar:** `velocity_steps` (padrão 10) e `position_steps` (padrão 2).
6. **Trate o limite de corpos.** O padrão é 10.240 (`limits/max_bodies`).

## Código

### Godot 4.8 (testado em `demo/teste.gd`)

No `project.godot`:

```ini
[physics]
3d/physics_engine="Jolt Physics"
```

No jogo ou no teste:

```gdscript
func motor_ativo(corpo: PhysicsBody3D) -> String:
	# Chame depois do primeiro passo de física. O nome da classe entrega o motor:
	# JoltPhysicsDirectBodyState3D com o Jolt, GodotPhysicsDirectBodyState3D com o motor antigo.
	return PhysicsServer3D.body_get_direct_state(corpo.get_rid()).get_class()

func disparar(bala: RigidBody3D, velocidade: Vector3) -> void:
	bala.continuous_cd = true # a 200 m/s são 3,3 m por passo: sem CCD ela atravessa a parede de 10 cm
	bala.linear_velocity = velocidade
```

A pilha e o projétil passam nos dois motores. Por isso o teste lê o nome da classe e reprova se o motor ativo não for o Jolt. Na bancada, quem liga o Jolt é `demo/override.cfg`, um arquivo que o Godot lê por cima do `project.godot`.

### Web (pacote conferido no npm, não executado)

`jolt-physics` 1.1.2 (MIT) é a versão WebAssembly. É uma API de C++ exposta em JavaScript: os objetos criados precisam de `Jolt.destroy(obj)`, senão a memória cresce. Para um jogo web menor, `@dimforge/rapier3d-compat` tem API mais simples.

### Unity e Unreal

Já têm motor próprio (PhysX e Chaos). Trocar por Jolt pede plugin de terceiros e raramente compensa.

## Verifique

- `motor_ativo` devolve um nome que começa com `Jolt`. Ler só o ajuste do projeto não prova nada.
- `node bancada/godot.mjs jolt-physics` passa. Troque o motor em `demo/override.cfg` e ele reprova.
- Rode o teste da pilha 10 vezes: o resultado é o mesmo.
- Com o número máximo de corpos do jogo, o tempo de física fica abaixo de 4 ms no aparelho alvo.

## Armadilhas

- **Migrar no meio do projeto** muda atrito, quique e juntas. Refaça os ajustes e teste as fases.
- **Mover `RigidBody3D` por `position`** briga com o solver. Use forças, velocidade ou `AnimatableBody3D`.
- **Malha côncava em corpo dinâmico** não colide direito. Use formas convexas combinadas.
- **Determinismo entre plataformas** exige opção de compilação própria do Jolt. Não prometa replay idêntico entre PC e celular sem testar.

## Skills vizinhas

`fixed-timestep` cuida do passo e da interpolação. `vehicle-handling` e `character-controller` constroem por cima.

Fontes: [github.com/jrouwe/JoltPhysics](https://github.com/jrouwe/JoltPhysics) (v5.7.0 e lista de projetos, lidos em 27/12/2026) e execução no Godot 4.8.
