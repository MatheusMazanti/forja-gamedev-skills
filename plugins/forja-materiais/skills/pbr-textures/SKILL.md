---
name: pbr-textures
description: Monta um conjunto coerente de mapas PBR (cor, normal, roughness, metal, oclusão) para tijolo, ferrugem, concreto, madeira ou metal riscado, com espaço de cor certo e empacotamento ORM. Use quando os objetos parecem bloco de brinquedo, a ferrugem parece tinta, ou quando pedirem "textura PBR", "material realista", "metalness", "ORM" ou "importar textura".
metadata:
  forja-origem: reel
  forja-fontes: hover
  forja-verificacao: demo, godot
---

# PBR textures

PBR descreve o material em propriedades físicas, e a engine calcula como ele reage a qualquer luz. O realismo não vem de ter cinco mapas. Vem de todos contarem a mesma história: onde a tinta descascou, a cor, o relevo, o brilho e o metal mudam juntos.

## Quando usar

- Tijolo, ferrugem, madeira, concreto, metal pintado: materiais com desenho próprio.
- Texturas baixadas ou geradas por IA que ficam estranhas ao entrar na engine.

**Não é esta skill:** basta quebrar a uniformidade de uma área grande (`procedural-noise`); muitas peças precisam dividir uma imagem (`trim-sheets`); o arquivo está pesado (`texture-compression`).

## Peça assim

> Crie o material PBR **[parede de tijolo aparente]** para **[objeto]**, com mapas de cor, normal e ORM em **[1024 px]**, repetindo a cada **[2 m]**. Gere todos a partir de um único height map. Cor em sRGB, os demais lineares. Nenhuma sombra pintada na cor. A argamassa é mais funda, mais clara e mais áspera que o tijolo. Mostre cada mapa isolado e o resultado com luz lateral.

## Como fazer

1. **Desenhe a altura primeiro**, com a máscara de cada parte (tijolo, junta, dano). É a fonte única de todos os mapas.
2. **Derive os mapas da mesma máscara.** Cor pela identidade da parte, normal pelo gradiente da altura, oclusão pelo fundo, roughness e metal pelo tipo de material.
3. **Mantenha a cor livre de luz.** Sombra e brilho pintados na cor brigam com a luz da cena. Foto usada como textura precisa passar por remoção de sombra.
4. **Trate metal como sim ou não.** `metalness` é 0 ou 1; meio-termo só na borda de um pixel entre os dois. Ferrugem, tinta e sujeira não são metal: valem 0, mesmo sobre aço.
5. **Marque o espaço de cor.** Só cor e emissão são sRGB. O resto é dado linear.
6. **Empacote ORM.** Oclusão no R, roughness no G, metal no B. São três texturas por material no lugar de cinco, e é o formato que o glTF usa.
7. **Padronize a densidade.** Escolha pixels por metro (512 px/m em terceira pessoa, 1024 px/m em primeira) e siga em tudo. Densidade misturada chama mais atenção que textura simples.

## Código

### Three.js (testado na demo)

```js demo/demo.js#aplicar
// cor em SRGBColorSpace; normal e orm em NoColorSpace.
export function aplicarPBR(m, { cor, normal, orm }) {
  m.color.set(0xffffff); // a cor multiplica o mapa; branco = não altera
  m.map = cor;
  m.normalMap = normal;
  m.aoMap = m.roughnessMap = m.metalnessMap = orm; // a mesma textura nos três: R = oclusão, G = roughness, B = metal
  m.roughness = m.metalness = 1; // também multiplicam
  m.needsUpdate = true;
}
```

Desde a r151 o `aoMap` usa o primeiro conjunto de UV por padrão. Para usar o segundo, defina `orm.channel = 1`.

### Godot 4 (testado em `demo/teste_render.gd`)

`cor`, `orm` e `normal` são as três texturas do pacote:

```gdscript demo/teste_render.gd#orm
var m := ORMMaterial3D.new()   # lê R=oclusão, G=roughness, B=metal da mesma textura
m.albedo_texture = cor
m.orm_texture = orm
m.ao_enabled = true            # vem desligado: sem esta linha a oclusão é ignorada
m.normal_enabled = true        # também vem desligado
m.normal_texture = normal
```

A oclusão só escurece a luz ambiente, que é o esperado. No teste, um pacote com 0,3 no R deixa passar 0,3 da luz ambiente e toda a luz do sol; sem `ao_enabled`, deixa passar tudo. O verde em 0,5 dá o mesmo brilho que um material comum com `roughness` 0,5. Metal sem nada para refletir sai preto.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity HDRP** usa o *Mask Map*: R metal, G oclusão, B máscara de detalhe, A smoothness. Um ORM do glTF não entra direto; troque os canais e inverta a roughness.
- **Unreal:** ligue os canais R, G e B do ORM em *Ambient Occlusion*, *Roughness* e *Metallic*, com *sRGB* desmarcado.

## Valores de partida

| Material | Cor base (sRGB) | Roughness | Metal |
|---|---|---|---|
| Tijolo | 150, 75, 55 | 0,75 a 0,95 | 0 |
| Concreto | 140, 137, 130 | 0,8 a 0,95 | 0 |
| Aço nu | 196, 199, 199 | 0,2 a 0,45 | 1 |
| Ferrugem | 125, 62, 30 | 0,8 a 0,95 | 0 |
| Carvão (o mais escuro que faz sentido) | 45, 45, 45 | 0,9 | 0 |

Cor base de material não metálico fica entre 30 e 240. Preto e branco puros não existem no mundo e quebram a exposição.

## Verifique

- Mostre cada mapa isolado. A borda da ferrugem precisa cair no mesmo lugar em todos.
- Gire a luz. Se uma sombra fica parada, ela está pintada na cor.
- Compare com uma esfera cinza de 50% na mesma luz. Se o material parece emitir luz, a cor base está clara demais.
- Veja o que o shader recebe do pacote. Em um clone do material, troque no `onBeforeCompile` a linha `#include <dithering_fragment>` por `gl_FragColor = vec4(ambientOcclusion, roughnessFactor, metalnessFactor, 1.);`. Aço liso dá cerca de 1, 0,34 e 1; ferrugem, 0,7, 0,84 e 0 (valores da demo). Roughness de 0,34 que chega como 0,09 é textura marcada como sRGB; metal alto na ferrugem é canal trocado. Para a normal, escreva `gl_FragColor = vec4(texture2D(normalMap, vNormalMapUv).xyz, 1.);`: parte lisa dá 0,5, 0,5 e 1; em sRGB, 0,21, 0,21 e 1.
- Conte as texturas: três por material.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs pbr-textures`.

## Armadilhas

- **Normal ou roughness em sRGB:** erro número um na importação. O relevo entorta e o brilho muda.
- **Metal escuro ou preto:** falta environment map. Metal não tem cor difusa; ele só mostra o que reflete.
- **Textura de IA com luz embutida:** peça "iluminação plana, sem sombra, vista frontal, repetível" e confira a emenda deslocando a imagem 50%.
- **Mapa de altura achatado só na normal:** junta funda vista de perto continua lisa. Use geometria ou parallax em peça de destaque.

## Skills vizinhas

`normal-maps` e `roughness-maps` detalham cada mapa. `trim-sheets` aplica um conjunto em muitas peças. `asset-licensing` cobre a origem das texturas.
