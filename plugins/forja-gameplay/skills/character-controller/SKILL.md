---
name: character-controller
description: Cria movimento de personagem com resposta boa, com pulo definido por altura e tempo, tolerância de borda, memória do botão e pulo variável, em um controlador 2D testado. Use quando o pulo flutua, o personagem escorrega, "cai antes de pular", gruda na parede, ou quando pedirem "movimento", "plataforma", "coyote time" ou "controle do personagem".
metadata:
  forja-origem: complementar
  forja-verificacao: godot
---

# Character controller

O jogador não mede física, mede obediência. Bons controladores mentem a favor dele: aceitam o pulo atrasado na borda, lembram o botão apertado cedo e caem mais rápido do que sobem. Ninguém percebe a ajuda, só a falta dela.

## Quando usar

- Personagem andando e pulando, em 2D ou 3D.
- O movimento funciona e ninguém gosta dele.

**Não é esta skill:** veículo (`vehicle-handling`); animação do corpo (`character-animation`); poeira e tremor no pouso (`game-feel`).

## Peça assim

> Crie o controlador de **[plataforma 2D no Godot 4.8]** com estes números de design: pulo de **[72 px]** em **[0,36 s]**, queda em **[0,28 s]**, velocidade de **[220 px/s]** alcançada em 0,10 s, pulo mínimo de 22 px, tolerância de borda de 0,10 s e memória do botão de 0,12 s. Calcule a gravidade a partir disso. Escreva um teste sem janela que confira cada número jogando.

## Como fazer

1. **Projete em altura e tempo**, e calcule o resto: `g = 2h / t²` e `v = g · t`. Ajustar a gravidade no escuro leva dias.
2. **Use duas gravidades.** Queda de 20 a 40% mais curta que a subida tira a sensação de lua.
3. **Acelere em tempo curto:** 0,05 a 0,12 s para chegar ao máximo, e menos ainda para parar ou virar.
4. **Dê tolerância de borda** de 0,08 a 0,12 s.
5. **Guarde o botão** por 0,1 a 0,15 s.
6. **Corte a subida** ao soltar o botão, para o pulo ter tamanho.
7. **Limite a velocidade de queda.** O jogador precisa enxergar onde vai cair.
8. **Desenhe a fase com esses números.** Mude o pulo e todas as distâncias mudam.

## Código

### Godot 4, 2D (testado em `demo/teste.gd`)

O controlador completo está em [demo/jogador.gd](demo/jogador.gd), pronto para copiar. O centro:

```gdscript
var g_subida := 2.0 * altura_pulo / (tempo_ate_topo * tempo_ate_topo)
var g_queda := 2.0 * altura_pulo / (tempo_de_queda * tempo_de_queda)
_borda = tolerancia_borda if is_on_floor() else _borda - dt
_botao -= dt
if _botao > 0.0 and _borda > 0.0:
	velocity.y = -g_subida * tempo_ate_topo
	_botao = 0.0
	_borda = 0.0
	_pulando = true
if _pulando and not segurando and velocity.y < 0.0:
	velocity.y = maxf(velocity.y, -sqrt(2.0 * g_subida * altura_minima))
velocity.y = minf(velocity.y + (g_subida if velocity.y < 0.0 else g_queda) * dt, queda_maxima)
move_and_slide()
```

O teste joga sozinho: mede a altura, pula depois de sair da borda, aperta antes de pousar e solta cedo.

### 3D

Use `CharacterBody3D`, `CharacterController` ou `CharacterMovementComponent`, com a mesma conta. Some: direção relativa à câmera, `floor_snap_length` para não quicar em rampa, degrau de até 30 cm e cápsula, nunca caixa.

## Valores de partida

| | Preciso (ação) | Pesado (aventura) |
|---|---|---|
| Tempo até o topo | 0,30 a 0,38 s | 0,40 a 0,50 s |
| Queda ÷ subida | 0,7 a 0,8 | 0,8 a 0,9 |
| Até a velocidade máxima | 0,05 a 0,10 s | 0,15 a 0,25 s |
| Controle no ar | 80 a 100% | 40 a 60% |

## Verifique

- `node bancada/godot.mjs character-controller` passa.
- A altura medida bate com a pedida, com 5% de margem.
- Dê a alguém que nunca jogou e observe quantas vezes ele reclama do botão.
- Ande rente a paredes, quinas e rampas por 2 minutos: não prende nem treme.

## Armadilhas

- **Tolerância de borda depois de pular** vira pulo duplo. Zere os dois contadores ao pular.
- **Forma retangular presa em emenda de blocos.** Use cápsula ou margem.
- **Pulo que depende do FPS:** veja `fixed-timestep`.
- **`class_name` em projeto recém-criado** só vale depois de importar. Em teste, use `preload`.

## Skills vizinhas

`input-handling` entrega a intenção. `level-design` usa as distâncias. `camera-systems` acompanha. `game-feel` dá peso ao pouso.
