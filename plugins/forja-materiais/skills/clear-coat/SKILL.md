---
name: clear-coat
description: Adiciona a camada de verniz transparente sobre a tinta, com reflexo nítido por cima de uma base fosca ou metálica. Use para pintura de carro, capacete, madeira envernizada, unha, fibra de carbono, ou quando pedirem "clear coat", "verniz", "brilho de carro" ou "a pintura parece plástico".
metadata:
  forja-origem: reel
  forja-fontes: turbo
  forja-verificacao: demo, godot
---

# Clear coat

Pintura automotiva tem duas camadas: tinta com flocos embaixo e verniz liso em cima. Com uma camada só, é preciso escolher entre tinta fosca e plástico espelhado. O clear coat calcula os dois reflexos separados, e o preço é um segundo lóbulo de brilho por luz e por pixel.

## Quando usar

- O objeto de destaque tem acabamento envernizado e aparece de perto.
- Baixar a roughness deixou a peça com cara de brinquedo.

**Não é esta skill:** a forma está quadrada (`high-poly-hero`, resolva antes: verniz realça defeito de malha); o chão molhado reflete o carro (`planar-reflections`); o objeto é metal nu (`pbr-textures`).

## Peça assim

> Aplique clear coat na pintura de **[veículo]**, em **[arquivo ou nó]**. Base: cor **[azul]**, metalness **[0,55]**, roughness **[0,5]**, com flocos finos por normal map. Verniz: clearcoat 1,0 e clearcoat roughness **[0,04]**, sem os flocos. Use um ambiente com fontes de luz nítidas para refletir. Vidro, borracha e plástico ficam de fora.

## Como fazer

1. **Separe os materiais.** Só a lataria pintada recebe verniz. Pneu e para-choque plástico com verniz entregam o truque.
2. **Prepare o ambiente.** O verniz só se vê pelo que reflete. Num céu liso, a diferença quase some; painéis de luz, horizonte ou prédios desenham as linhas do carro.
3. **Ajuste a base sem verniz.** Tinta metálica fica entre 0,4 e 0,6 de roughness. Se a base já for lisa, o verniz não acrescenta nada.
4. **Coloque os flocos na normal da base, não na do verniz.** O verniz real é liso por cima dos flocos.
5. **Ligue o verniz** e compare com a mesma câmera.
6. **Suje.** Poeira nas partes baixas sobe a `clearcoatRoughness`; carro inteiro em 0,0 parece render de catálogo.

## Código

### Three.js (testado na demo)

```js
const tinta = new THREE.MeshPhysicalMaterial({ // MeshStandardMaterial não tem clearcoat
  color: 0x0b3fc4, metalness: 0.55, roughness: 0.5,
  normalMap: flocos,            // só na base
});
tinta.clearcoat = 1;
tinta.clearcoatRoughness = 0.04;
// tinta.clearcoatNormalMap = cascaDeLaranja; // opcional: ondulação leve do verniz
tinta.needsUpdate = true;       // passar de 0 para mais que 0 recompila o shader
```

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
material.metallic = 0.55
material.roughness = 0.5
material.clearcoat_enabled = true
material.clearcoat = 1.0
material.clearcoat_roughness = 0.04
```

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** shader *Complex Lit*, opção *Clear Coat*. O *Lit* comum não tem a camada.
- **Unreal:** *Shading Model = Clear Coat*, que libera as entradas *Clear Coat* e *Clear Coat Roughness*.

## Valores de partida

| Acabamento | Metalness | Roughness | Clearcoat | Roughness do verniz |
|---|---|---|---|---|
| Tinta metálica | 0,5 a 0,7 | 0,4 a 0,55 | 1,0 | 0,03 a 0,06 |
| Tinta sólida | 0 | 0,5 a 0,7 | 1,0 | 0,03 a 0,06 |
| Fibra de carbono | 0 | 0,5 | 1,0 | 0,02 |
| Madeira envernizada | 0 | 0,6 | 0,6 a 1,0 | 0,1 a 0,2 |

## Verifique

- Na mesma imagem, precisa haver dois brilhos: um largo e colorido, da tinta, e um estreito e branco, do verniz.
- Gire o carro devagar. O reflexo deve correr contínuo pelo painel. Se quebrar em facetas, o problema é a malha ou as normais.
- Compare as chamadas de desenho: não mudam. O custo está no shader.

Demo: `node bancada/visual.mjs clear-coat`.

## Armadilhas

- **Verniz invisível:** o ambiente não tem contraste, ou a cena só tem luz ambiente.
- **Verniz em todos os carros do trânsito:** gasta pixel onde ninguém nota. Deixe no jogador e no rival mais próximo; os outros usam o material comum.
- **`clearcoat` acima de 1:** não existe. Para mais brilho, aumente o contraste do ambiente.

## Skills vizinhas

`hdri-sky` dá o que refletir. `high-poly-hero` prepara as curvas. `level-of-detail` troca o material a distância.
