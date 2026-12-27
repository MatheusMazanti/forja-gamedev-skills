---
name: roughness-maps
description: Varia o brilho dentro da mesma superfície para separar pista molhada de seca, gelo de borracha, metal gasto de tinta. Use quando tudo brilha igual, o molhado não parece molhado, o material parece plástico, ou quando pedirem "roughness", "rugosidade", "poça", "gelo", "polido", "gasto" ou "specular".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo, godot
---

# Roughness maps

Roughness controla o quanto o reflexo se espalha, de espelho (0) a giz (1). Um número único por material é o que mais denuncia gráfico amador, porque superfície de verdade tem trechos polidos, molhados e gastos lado a lado.

## Quando usar

- A cor e o relevo já convencem, mas a superfície inteira brilha igual.
- A cena pede água, gelo, óleo, ferrugem ou desgaste de uso.

**Não é esta skill:** o molhado precisa refletir o cenário de forma reconhecível (`planar-reflections`); a peça tem verniz sobre a tinta (`clear-coat`); nada reflete porque não há ambiente (`hdri-sky`).

## Peça assim

> Crie um roughness map para **[pista]** em **[arquivo]**. Áreas molhadas em **[0,06]**, secas entre **[0,78]** e **[0,92]**, com transição estreita, de **[5 cm]**, seguindo os pontos baixos do height map. A cor não muda. Confirme que existe environment map na cena, senão o molhado fica preto. Mostre antes e depois contra a luz.

## Como fazer

1. **Garanta algo para refletir.** Roughness baixa sem environment map mostra preto. Resolva `hdri-sky` antes.
2. **Escolha a causa.** Água fica no fundo, desgaste fica na quina, gordura fica onde a mão toca. Derive o mapa da mesma altura que gerou a normal.
3. **Faça a transição curta.** Borda de poça tem centímetros. Um degradê longo parece mancha de tinta, não água.
4. **Escureça a cor onde molha.** Material poroso molhado reflete menos luz difusa: multiplique a cor por 0,5 a 0,7 no molhado. Asfalto, terra e tecido escurecem; plástico e metal não.
5. **Alise a normal onde há poça.** A água cobre o grão. Reduza a força do normal map para perto de zero ali.
6. **Grave como dado linear**, no canal verde se for usar o pacote ORM (padrão glTF: R oclusão, G roughness, B metal).

## Código

### Three.js (testado na demo)

```js
// baixo: 0 nos pontos fundos, 1 nos altos. Transição de 0,06 entre molhado e seco.
const seco = THREE.MathUtils.smoothstep(baixo, 0.47, 0.53);
const r = 0.06 + (0.78 + 0.14 * grao) * seco;
pixels.set([0, r * 255, 0, 255], i);    // o three.js lê roughness do canal VERDE

mapa.colorSpace = THREE.NoColorSpace;
material.roughnessMap = mapa;
material.roughness = 1;                 // multiplica o mapa; deixar em 0,5 corta tudo pela metade
material.needsUpdate = true;
```

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
material.roughness = 1.0                 # também multiplica a textura
material.roughness_texture = mapa
material.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
```

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity (URP/HDRP Lit)** usa *smoothness*, o inverso: `smoothness = 1 - roughness`. No URP ela fica no alfa do mapa metálico ou da cor, conforme *Source*.
- **Unreal** lê *Roughness* direto. Desmarque *sRGB* na textura.

## Valores de partida

| Material | Roughness |
|---|---|
| Água parada, gelo liso | 0,02 a 0,08 |
| Metal polido | 0,1 a 0,25 |
| Tinta acetinada, couro | 0,35 a 0,55 |
| Asfalto seco, concreto | 0,75 a 0,95 |
| Borracha, tecido | 0,85 a 1,0 |

## Verifique

- Veja o mapa sozinho, em tons de cinza. Se ele não conta onde está molhado ou gasto, a cena final também não vai contar.
- Olhe contra a luz e a favor dela. A diferença deve gritar contra a luz e quase sumir a favor.
- Procure pixels pretos nas áreas lisas: é sinal de environment map ausente.

Demo: `node bancada/visual.mjs roughness-maps`.

## Armadilhas

- **Mapa salvo como sRGB:** 0,5 vira 0,21 e tudo fica brilhante demais.
- **Mapa da Unity usado como roughness:** o seco brilha e o molhado fica fosco. Inverta.
- **Cintilação em superfície lisa com normal forte:** ligue mipmaps e suba a roughness mínima para 0,05.
- **`roughness = 0` cravado:** a luz pontual vira um ponto menor que um pixel e pisca.

## Skills vizinhas

`normal-maps` fornece a altura. `planar-reflections` usa este mapa como máscara do espelho. `pbr-textures` empacota roughness com oclusão e metal.
