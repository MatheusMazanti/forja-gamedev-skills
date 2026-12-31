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
2. **Separe sombra e luz pelo pivô.** Tons opostos (sombra fria, luz quente) dão profundidade porque imitam o céu e o sol. O pivô é a luminância, na tela, em que um tom passa para o outro. Ele precisa ficar entre a sombra projetada e o chão ao sol: com pivô baixo, a sombra do carro no chão claro fica bege junto com a luz. Meça os dois na sua imagem e passe em `--pivo`.
3. **Gere a LUT** com o script e parta de um preset (`entardecer`, `cyberpunk`, `neve`, `terror`).
4. **Aplique depois do tone mapping e do sRGB.** A tabela espera valores de 0 a 1 como aparecem na tela.
5. **Deixe a intensidade entre 0,5 e 1** e faça transições de 1 a 2 s ao trocar de clima.
6. **Proteja a informação de jogo.** Vida, item e inimigo precisam continuar legíveis. HUD fica fora da LUT.

## Código

### Gerar o arquivo

```bash
python3 scripts/gerar_lut.py --preset entardecer -o entardecer.cube
python3 scripts/gerar_lut.py --sombra 0.8,0.98,1.22 --luz 1.14,1,0.8 --pivo 0.64 --contraste 0.35 -o minha.cube
```

### Three.js (testado na demo)

`LUTPass` vem de `three/addons/postprocessing/LUTPass.js`, e `LUTCubeLoader`, de `three/addons/loaders/LUTCubeLoader.js`.

```js demo/demo.js#uso
const { texture3D } = new LUTCubeLoader().parse(textoCube);      // de um arquivo: await new LUTCubeLoader().loadAsync('entardecer.cube')
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new OutputPass());                              // tone mapping e sRGB primeiro
composer.addPass(new LUTPass({ lut: texture3D, intensity: 1 })); // depois a LUT, que espera valores de 0 a 1 em sRGB
```

`textoCube` é o conteúdo do arquivo `.cube`. A ordem dos passes importa: com a LUT antes do `OutputPass`, ela recebe luz HDR em escala linear, e as cores saem erradas.

### Godot 4 (testado em `demo/teste_render.gd`, nos três renderizadores)

O Godot não importa `.cube`. Esta função lê o arquivo e monta a textura:

```gdscript demo/teste_render.gd#cube
# Lê o .cube e devolve a textura 3D que o Environment aceita.
func ler_cube(caminho: String) -> ImageTexture3D:
	var n := 0
	var cores: Array[Color] = []
	for linha in FileAccess.get_file_as_string(caminho).split("\n"):
		if linha.begins_with("LUT_3D_SIZE"):
			n = linha.get_slice(" ", 1).to_int()
		elif linha.get_slice(" ", 0).is_valid_float():
			var rgb := linha.split_floats(" ", false)
			cores.append(Color(rgb[0], rgb[1], rgb[2]))
	var fatias: Array[Image] = []
	for b in n: # no .cube o vermelho varia mais rápido, depois o verde, depois o azul
		var fatia := Image.create_empty(n, n, false, Image.FORMAT_RGBAH)
		for g in n:
			for r in n:
				fatia.set_pixel(r, g, cores[(b * n + g) * n + r])
		fatias.append(fatia)
	var lut := ImageTexture3D.new()
	lut.create(Image.FORMAT_RGBAH, n, n, n, false, fatias)
	return lut
```

```gdscript demo/teste_render.gd#uso
env.adjustment_enabled = true # sem esta linha a LUT é ignorada em silêncio
env.adjustment_color_correction = ler_cube(caminho)
```

`env` é o `Environment` do *WorldEnvironment* ou da câmera, e `caminho` é algo como `res://entardecer.cube`. No teste, nove cores saem a até 4 níveis de 255 do que a LUT pede. Duas falhas silenciosas:

- **O `.cube` some do jogo exportado**, porque não é um recurso. Ponha `*.cube` no filtro de arquivos que não são recursos, na aba *Recursos* da exportação.
- **LUT pequena muda o contraste.** O Godot lê a tabela sem centrar a amostra. Uma LUT que não deveria mudar nada desvia 14 níveis com 9³, 7 com 17³ e 4 com 33³. Use 33³ ou mais.

Para um ajuste leve, sem arquivo, o mesmo campo aceita um degradê. Ele vira uma curva por canal, então não separa sombra de luz pela luminância nem muda a saturação:

```gdscript demo/teste_render.gd#rampa
var degrade := Gradient.new()
degrade.set_color(0, Color(0.02, 0.02, 0.05)) # o preto fica azulado
degrade.set_color(1, Color(1.0, 0.97, 0.9))   # o branco fica quente
var rampa := GradientTexture1D.new()
rampa.gradient = degrade
env.adjustment_enabled = true
env.adjustment_color_correction = rampa
```

Para a saturação, use `env.adjustment_saturation`. No teste, em 1,2, uma faixa vermelha ficou 20% mais viva, e o cinza não mudou.

### Unity e Unreal (não executado aqui; confirme na sua versão)

- **Unity URP:** *Color Lookup* no *Volume*, com a LUT em formato de tira (32 → 1024×32), sem compressão e sem sRGB.
- **Unreal:** prefira os controles de *Color Grading* do *Post Process Volume*, que atuam em HDR. A LUT de 256×16 funciona, mas só em faixa SDR.

## Verifique

- Compare vermelho menos azul em três lugares: áreas escuras, sombra projetada no chão claro e luzes. Na demo foram de 9 para −7, de −14 para −27 e de 0 para 19 (em 255). A sombra projetada é a que mais engana: ela é meio-tom, não preto.
- Faça um degradê de cinza passar pela LUT. Não pode haver inversão nem degrau. `python3 scripts/gerar_lut.py --teste` confere a inversão em todos os presets.
- Simule daltonismo e confira se o inimigo ainda se destaca.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs color-grading`.

## Armadilhas

- **Sombra bege em preset de sombra fria:** o pivô está abaixo da luminância da sombra projetada. Suba `--pivo`.
- **Faixas no céu:** LUT pequena (16³) ou 8 bits sem dithering. Use 33³.
- **Cor errada em tudo:** a textura da LUT foi importada com compressão, mipmap ou sRGB.
- **LUT de filme baixada da internet** costuma esperar entrada em LOG. Em imagem sRGB, ela estoura o contraste.

## Skills vizinhas

`tone-mapping` vem antes. `accessibility` traz os testes de contraste. `store-page-trailer` depende da identidade definida aqui.
