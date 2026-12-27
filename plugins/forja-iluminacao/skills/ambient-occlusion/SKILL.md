---
name: ambient-occlusion
description: Escurece cantos, frestas e o encontro entre objetos, onde a luz ambiente chega menos, por SSAO na tela ou assado em textura. Use quando a cena nublada ou interna parece sem peso, as caixas parecem coladas, falta profundidade na sombra, ou quando pedirem "AO", "SSAO", "GTAO", "oclusão" ou "sombra de contato".
metadata:
  forja-origem: reel
  forja-fontes: turbo, rally
  forja-verificacao: demo, godot
---

# Ambient occlusion

A luz ambiente das engines chega igual em toda parte, inclusive embaixo do carro e no canto da parede, onde na vida real ela não alcança. A oclusão mede o quanto cada ponto está cercado e reduz só essa luz. O ganho é maior em dia nublado, interior e dentro de áreas de sombra.

## Quando usar

- A cena tem pouca luz direta e os objetos não têm peso.
- Dentro das sombras tudo vira uma mancha plana.

**Não é esta skill:** o objeto flutua sob sol forte (`soft-shadows`); o cenário é estático e pode receber luz calculada antes (`light-baking`, que já inclui a oclusão).

## Peça assim

> Adicione oclusão de ambiente em **[cena]**. Objetos que se movem: SSAO com raio de **[0,8 m]** de mundo e 16 amostras, em **[metade da]** resolução. Peças estáticas: AO assado no canal vermelho do ORM. O efeito deve aparecer só em cantos e contatos, sem contorno escuro em volta das silhuetas e sem escurecer áreas abertas. Mostre a oclusão isolada, em branco e preto.

## Como fazer

1. **Separe estático de dinâmico.** Assado em textura custa quase nada e tem qualidade melhor. SSAO cobre o que se move e o contato entre objetos diferentes.
2. **Defina o raio em metros**, não em pixels. Entre 0,5 e 1 m para escala humana. Raio enorme vira fuligem geral.
3. **Limite pela diferença de profundidade.** Sem isso, o carro na frente escurece a montanha atrás, com um halo em toda silhueta.
4. **Borre a oclusão**, nunca a imagem. As amostras são sorteadas; um filtro 4×4 apaga o grão.
5. **Aplique só na luz ambiente** quando a engine permitir. Em passe de tela ela escurece também o que recebe sol, então use menos força em cena ensolarada.
6. **Reduza a resolução** do cálculo à metade se o tempo de GPU pesar.

## Código

### Three.js 0.188 (testado na demo)

Os antigos `SSAOPass`, `SAOPass` e `GTAOPass` não existem mais nos addons do `WebGLRenderer`. As opções são:

- **`WebGPURenderer`:** `three/addons/tsl/display/GTAONode.js`, pronto, com `DenoiseNode.js` para limpar.
- **`WebGLRenderer`:** um passe próprio. A demo traz um completo em [demo/demo.js](demo/demo.js), nas constantes `AO` e `JUNTAR`, em cerca de 40 linhas de GLSL. O núcleo é este:

```glsl
for (int i = 0; i < 16; i++) {
  // d: direção no hemisfério da normal, girada por pixel para trocar faixas por grão
  vec3 q = p + n * .02 + (u * d.x + v * d.y + n * d.z) * raio * mix(.1, 1., k * k);
  vec4 c = proj * vec4(q, 1.);
  float cena = vista(c.xy / c.w * .5 + .5).z;       // superfície visível naquele pixel
  oc += step(q.z + .02, cena)                       // a amostra está atrás dela?
      * smoothstep(0., 1., raio / abs(p.z - cena)); // e ela está perto o bastante para contar?
}
```

- **Assado:** `material.aoMap = orm` (canal vermelho) e `material.aoMapIntensity`. Afeta só a luz ambiente, que é o correto.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
env.ssao_enabled = true
env.ssao_radius = 0.8
env.ssao_intensity = 2.0
env.ssao_light_affect = 0.0       # 0 = não escurece a luz direta
env.ssao_ao_channel_affect = 0.5  # combina com o AO assado do material
```

O SSAO do Godot 4.8 só funciona nos renderizadores Forward+ e Compatibility. No Mobile, use AO assado.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** *Renderer Feature* → *Screen Space Ambient Occlusion*. *Direct Lighting Strength* baixo e *After Opaque* desligado.
- **Unreal:** com Lumen ligado, a oclusão já faz parte da luz indireta. Não some SSAO por cima sem comparar.

## Verifique

- Veja a oclusão sozinha: fundo branco, cantos cinza. Se paredes lisas estão cinza, falta deslocar a amostra pela normal.
- Procure halo escuro em volta das silhuetas contra o fundo. Se houver, o passo 3 falhou.
- A diferença média da imagem fica baixa (2% na demo), concentrada nos contatos.

Demo: `node bancada/visual.mjs ambient-occlusion`.

## Armadilhas

- **Preto sujo em tudo:** intensidade alta para compensar raio errado. Ajuste o raio primeiro.
- **AO sobre névoa e transparência:** aplique antes da névoa, senão a montanha distante ganha contorno.
- **AO assado repetido:** peça modular com AO de vizinho que não existe mostra sombra sem dono. Asse por peça, sem os vizinhos.
- **Personagem com AO assado na pose T:** a axila escura aparece com o braço aberto. Reduza ali.

## Skills vizinhas

`soft-shadows` cuida da luz direta. `light-baking` calcula tudo antes, para cenário fixo. `pbr-textures` mostra onde o AO mora no ORM.
