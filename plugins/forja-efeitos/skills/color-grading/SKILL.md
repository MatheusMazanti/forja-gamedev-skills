---
name: color-grading
description: Dá identidade e clima à imagem final com uma LUT de cor, separando o tom das sombras e das luzes, e traz um script que gera o arquivo .cube. Use quando a imagem está correta mas sem clima, as fases parecem iguais, ou quando pedirem "color grading", "LUT", "paleta de filme", "teal and orange" ou "visual de cinema".
metadata:
  forja-origem: reel
  forja-fontes: hover, rally
  forja-verificacao: demo, godot, script
---

# Color grading

É o último passe: uma tabela que diz em que cor cada cor se transforma. Custa uma leitura de textura por pixel e muda o clima da cena inteira. Só melhora o que já está bom. Aplicado antes de resolver luz e material, ele vira filtro de foto por cima de um problema.

## Quando usar

- Luz, sombra e tone mapping estão prontos, e a imagem parece neutra.
- É preciso distinguir fases, horários ou estados (perigo, sonho, flashback).

**Não é esta skill:** céu estourado ou imagem lavada (`tone-mapping`); a hora do dia está errada (`hdri-sky`: cor de luz é luz, não filtro).

## Peça assim

> Crie o color grading de **[fase]** com clima **[entardecer frio]**: sombras puxando para **[azul]**, luzes para **[laranja]**, contraste leve, preto erguido em 2%. Gere uma LUT .cube de 33³ com `scripts/gerar_lut.py` e aplique depois do tone mapping, com intensidade ajustável. A cor **[do inimigo e da vida]** precisa continuar distinguível. Mostre antes e depois.

## Como fazer

1. **Escreva a intenção em uma frase:** "frio e hostil fora, quente dentro". A LUT serve à frase.
2. **Separe sombra e luz.** Tons opostos (sombra fria, luz quente) dão profundidade porque imitam o céu e o sol. Tingir tudo da mesma cor achata.
3. **Gere a LUT** com o script e parta de um preset (`entardecer`, `cyberpunk`, `neve`, `terror`).
4. **Aplique depois do tone mapping e do sRGB.** A tabela espera valores de 0 a 1 como aparecem na tela.
5. **Deixe a intensidade entre 0,5 e 1** e faça transições de 1 a 2 s ao trocar de clima.
6. **Proteja a informação de jogo.** Vida, item e inimigo precisam continuar legíveis. HUD fica fora da LUT.

## Código

### Gerar o arquivo

```bash
python3 scripts/gerar_lut.py --preset entardecer -o entardecer.cube
python3 scripts/gerar_lut.py --sombra 0.8,0.98,1.22 --luz 1.14,1,0.8 --contraste 0.35 -o minha.cube
```

### Three.js (testado na demo)

```js
import { LUTPass } from 'three/addons/postprocessing/LUTPass.js';
import { LUTCubeLoader } from 'three/addons/loaders/LUTCubeLoader.js';

const { texture3D } = await new LUTCubeLoader().loadAsync('entardecer.cube');
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());                                // tone mapping e sRGB primeiro
composer.addPass(new LUTPass({ lut: texture3D, intensity: 0.9 })); // depois a LUT
```

A demo monta a mesma tabela em um `Data3DTexture`, sem arquivo, para rodar sem rede.

### Godot 4 (testado em `demo/teste.gd`)

```gdscript
env.adjustment_enabled = true
env.adjustment_color_correction = rampa  # GradientTexture1D: uma curva por canal
env.adjustment_saturation = 1.05
```

`adjustment_color_correction` aceita também uma `Texture3D`. O Godot não lê `.cube` direto; importe a LUT como tira de imagem com o tipo *Texture3D*.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** *Color Lookup* no *Volume*, com a LUT em formato de tira (32 → 1024×32), sem compressão e sem sRGB.
- **Unreal:** prefira os controles de *Color Grading* do *Post Process Volume*, que atuam em HDR. A LUT de 256×16 funciona, mas só em faixa SDR.

## Verifique

- Compare R menos B nas sombras e nas luzes. Na demo as sombras foram de 9 para 1 e as luzes de 0 para 58.
- Faça um degradê de cinza passar pela LUT. Não pode haver inversão nem degrau. O `--teste` do script confere isso.
- Simule daltonismo e confira se o inimigo ainda se destaca.

Demo: `node bancada/visual.mjs color-grading`.

## Armadilhas

- **Faixas no céu:** LUT pequena (16³) ou 8 bits sem dithering. Use 33³.
- **Cor errada em tudo:** a textura da LUT foi importada com compressão, mipmap ou sRGB.
- **LUT de filme baixada da internet** costuma esperar entrada em LOG. Em imagem sRGB, ela estoura o contraste.

## Skills vizinhas

`tone-mapping` vem antes. `accessibility` traz os testes de contraste. `store-page-trailer` depende da identidade definida aqui.
