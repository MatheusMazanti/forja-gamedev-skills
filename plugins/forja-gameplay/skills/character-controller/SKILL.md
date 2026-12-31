---
name: character-controller
description: Cria movimento de personagem com resposta boa, com pulo definido por altura e tempo, tolerância de borda, memória do botão e pulo variável, em um controlador 2D testado. Use quando o pulo flutua, o personagem escorrega, "cai antes de pular", gruda na parede, ou quando pedirem "movimento", "plataforma", "coyote time" ou "controle do personagem".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, script, unity, unreal
---

# Character controller

O jogador não mede física, mede obediência. Bons controladores mentem a favor dele: aceitam o pulo atrasado na borda, lembram o botão apertado cedo e caem mais rápido do que sobem. Ninguém percebe a ajuda, só a falta dela.

## Quando usar

- Personagem andando e pulando, em 2D ou 3D.
- O movimento funciona e ninguém gosta dele.

**Não é esta skill:** veículo (`vehicle-handling`); animação do corpo (`character-animation`); poeira e tremor no pouso (`game-feel`).

## Peça assim

> Crie o controlador de **[plataforma 2D no Godot 4.8]** com estes números de design: pulo de **[72 px]** em **[0,36 s]**, queda em **[0,28 s]**, velocidade de **[220 px/s]** alcançada em 0,10 s, virada de um lado ao outro em 0,08 s, pulo mínimo de 22 px, tolerância de borda de 0,10 s, memória do botão de 0,12 s, desvio de quina de 4 px e plataforma vazada que se atravessa por baixo e se deixa com baixo + pulo. Calcule a gravidade a partir disso, com a mesma altura de pulo a 30, 60 e 240 Hz de física. Escreva um teste sem janela que confira cada número jogando.

## Como fazer

1. **Projete em altura e tempo**, e calcule o resto: `g = 2h / t²` e `v = g · t`. Ajustar a gravidade no escuro leva dias.
2. **Use duas gravidades.** Queda de 10 a 30% mais curta que a subida tira a sensação de lua.
3. **Some metade da gravidade antes de mover e metade depois.** É o que faz a conta do passo 1 dar a altura pedida em qualquer taxa de física.
4. **Acelere em tempo curto:** 0,05 a 0,12 s para chegar ao máximo, e menos ainda para parar ou virar. Virar é ir da máxima de um lado à máxima do outro: o dobro da mudança de velocidade, então pede uma taxa só dele.
5. **Dê tolerância de borda** de 0,08 a 0,12 s.
6. **Guarde o botão** por 0,1 a 0,15 s.
7. **Corte a subida** ao soltar o botão, para o pulo ter tamanho.
8. **Limite a velocidade de queda.** O jogador precisa enxergar onde vai cair.
9. **Desvie da quina.** Se a cabeça raspa só uns pixels de um bloco (até um quarto da largura do corpo), empurre o personagem para o lado e deixe o pulo seguir. Sem isso, 3 px de encontro acabam com o pulo no meio.
10. **Plataforma vazada segura só quem vem de cima:** pula-se por dentro dela e pousa-se em cima. Baixo + pulo desce, e esse aperto não pode virar pulo. Com um pé no chão cheio, ele pula.
11. **Desenhe a fase com esses números.** Mude o pulo e todas as distâncias mudam.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado, em 2D |
| Navegador (Canvas, Phaser, three.js de lado) | [references/web.md](references/web.md) | executado, em 2D |
| Unity, 2D e 3D | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Unreal | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |

Os passos 9 e 10 têm código testado no Godot e na web. Nas outras engines, porte de [scripts/plataforma.mjs](scripts/plataforma.mjs).

Em qualquer uma, a conta é a mesma, e o passo que mais falta é o 3:

```text
g_subida = 2 × altura ÷ tempo_ate_topo²        v_pulo = g_subida × tempo_ate_topo
g_queda  = 2 × altura ÷ tempo_de_queda²
deslocamento do passo = (velocidade antes + velocidade depois) ÷ 2 × dt
```

## Valores de partida

Pontos de partida: ajuste jogando.

| | Preciso (ação) | Pesado (aventura) |
|---|---|---|
| Tempo até o topo | 0,30 a 0,38 s | 0,40 a 0,50 s |
| Queda ÷ subida | 0,7 a 0,8 | 0,8 a 0,9 |
| Até a velocidade máxima | 0,05 a 0,10 s | 0,15 a 0,25 s |
| Virar de um lado ao outro | 0,04 a 0,08 s | 0,12 a 0,20 s |
| Controle no ar | 80 a 100% | 40 a 60% |

## Verifique

- Meça o pulo no seu jogo: guarde a altura ao sair do chão e o ponto mais alto até pousar. A diferença bate com a altura pedida, com 2% de margem, a 30, 60 e 240 Hz de física.
- Dê a alguém que nunca jogou e observe quantas vezes ele reclama do botão.
- Ande rente a paredes, quinas e rampas por 2 minutos: não prende nem treme.
- Pule por baixo de cada plataforma vazada, pouse nela e desça. Pule bem na ponta de um bloco baixo: o personagem passa ao lado, e não para no ar.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs character-controller`, `node bancada/scripts.mjs character-controller` e `node bancada/cpp.mjs character-controller`.

## Armadilhas

- **Contador que sobra depois de pular.** Tolerância de borda que não zera vira pulo duplo: 96 px no lugar de 72. Memória do botão que não zera dá dois pulos com um aperto embaixo de teto baixo.
- **Forma retangular prende em emenda de blocos** quando um fica um pouco mais alto que o vizinho. Use cápsula.
- **Pulo mais baixo do que o pedido.** Somar a gravidade inteira antes de mover rouba altura, e mais em taxa baixa: com 72 px pedidos, medimos 65,5 px a 30 Hz, 68,8 a 60 Hz e 71,2 a 240 Hz. Com as duas metades, 72 px nas três.
- **Plataforma vazada que puxa para cima** quem só raspou nela: pergunte onde estavam os pés **antes** do passo, e não se o corpo encosta nela agora.
- **Virada com a taxa da arrancada** leva o dobro do tempo dela, e o personagem parece escorregar.
- **Pulo que depende do FPS da tela:** veja `fixed-timestep`.

## Skills vizinhas

`input-handling` entrega a intenção. `level-design` usa as distâncias. `camera-systems` acompanha. `game-feel` dá peso ao pouso. `physics-fundamentals` traz as camadas, a plataforma que leva o personagem e o código para empurrar caixas.
