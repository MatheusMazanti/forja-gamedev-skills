---
name: light-baking
description: Calcula a luz do cenário uma vez e guarda em textura, trocando dezenas de luzes dinâmicas por nenhuma. Use em túnel, interior, cidade à noite e celular quando muitas lâmpadas derrubam o FPS, ou quando pedirem "lightmap", "bake", "luz assada" ou "iluminação estática".
metadata:
  forja-origem: reel
  forja-fontes: lag
  forja-verificacao: demo, godot
---

# Light baking

Uma luz dinâmica é calculada em cada pixel que ela alcança, em todo quadro. Se a lâmpada e a parede nunca se mexem, a conta dá sempre o mesmo resultado, e pode ser guardada em uma textura. No túnel da demo, 24 lâmpadas e a luz ambiente viraram zero luzes, com 0,04% de diferença na imagem.

## Quando usar

- Cenário parado com muitas fontes: túnel, corredor, loja, rua à noite.
- Celular, VR e web, onde luz dinâmica é cara.
- Quer luz rebatida (a parede vermelha tinge o chão) sem custo em jogo.

**Não é esta skill:** ciclo de dia e noite, luz que o jogador acende, cenário destrutível (`hdri-sky` e poucas luzes dinâmicas).

## Peça assim

> Asse a luz das **[24]** lâmpadas fixas do **[túnel]** em lightmaps com cerca de **[4 texels por metro]**, em HDR, incluindo a luz ambiente. Remova as luzes dinâmicas do cenário. Mantenha **[1]** luz dinâmica para os faróis e sondas de luz para os carros que passam. Compare capturas antes e depois: diferença média abaixo de 2%.

## Como fazer

1. **Separe o que se mexe.** Cenário estático recebe lightmap. Personagem e carro recebem sondas (amostras de luz no espaço).
2. **Crie uma segunda UV sem sobreposição.** A UV comum repete textura; no lightmap, cada ponto precisa do próprio texel. Deixe 2 a 4 texels de margem entre ilhas.
3. **Escolha a densidade:** 2 a 5 texels por metro em parede grande, 10 a 20 onde há sombra nítida.
4. **Guarde em HDR** (half float, RGBM ou BC6H). Em 8 bits, a área perto da lâmpada estoura.
5. **Asse com o motor da engine ou no Blender (Cycles)** quando quiser sombra e luz rebatida. A conta direta por código, como na demo, serve para forma simples.
6. **Desligue as luzes assadas.** Deixá-las ligadas soma a luz duas vezes e não economiza nada.

## Código

### Three.js (testado na demo)

```js
material.lightMap = lm;             // textura linear, float ou half float
material.lightMapIntensity = 1;
lm.channel = 1;                     // lê a segunda UV (geometry.attributes.uv1); 0 usa a UV comum
```

A função `assarFace`, em [demo/demo.js](demo/demo.js), soma a contribuição de cada lâmpada por texel com a mesma queda do `PointLight`, sem testar sombra. Para formas gerais, asse no Blender e exporte. Os addons trazem `three/addons/lighting/LightMapper.js`, ligado ao `WebGPURenderer`; leia o arquivo da sua versão antes de contar com ele.

`MeshBasicMaterial` com `lightMap` é o mais barato: nenhuma luz é calculada. Use `MeshStandardMaterial` se quiser reflexo do environment por cima.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
# Na importação da malha: Meshes > Light Baking = Static Lightmaps (gera a UV2)
malha.gi_mode = GeometryInstance3D.GI_MODE_STATIC
lampada.light_bake_mode = Light3D.BAKE_STATIC   # some do cálculo em tempo real depois de assada
var gi := LightmapGI.new()
gi.quality = LightmapGI.BAKE_QUALITY_MEDIUM
gi.bounces = 3
gi.texel_scale = 1.0
```

O bake é feito no editor, no botão *Bake Lightmaps*, com o nó `LightmapGI` selecionado, e exige GPU. Objetos móveis recebem a luz das sondas que o próprio nó gera.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity:** luz em modo *Baked* ou *Mixed*, objetos com *Contribute GI*, *Generate Lightmap UVs* na importação e *Light Probe Group* ou *Adaptive Probe Volumes* para os móveis.
- **Unreal:** luz *Static* e GPU Lightmass. Com Lumen ligado, o lightmap é ignorado: escolha um dos dois.

## Verifique

- Conte as luzes ativas depois do bake. O cenário não deve ter nenhuma.
- Compare capturas no mesmo ponto: diferença média abaixo de 2%.
- Passe o personagem por uma zona clara e uma escura. Ele precisa escurecer junto.
- Mostre só o lightmap. Costura visível indica margem curta entre ilhas.

Demo: `node bancada/visual.mjs light-baking`.

## Armadilhas

- **Manchas e listras:** UV2 sobreposta ou margem pequena.
- **Vazamento de luz** por baixo da parede: geometria fina, com uma face só. Dê espessura.
- **Peso no download:** cada lightmap de 1024² em half float tem 8 MB crus. Comprima e reaproveite a densidade.
- **Mudou o cenário, esqueceu de assar.** Coloque o bake no roteiro de build.

## Skills vizinhas

`ambient-occlusion` já vem embutida no bake com luz indireta. `texture-compression` reduz os mapas. `emissive-bloom` mantém a lâmpada com cara de acesa.
