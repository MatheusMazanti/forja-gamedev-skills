---
name: hdri-sky
description: Ilumina a cena com um céu HDR, que dá luz ambiente, reflexo e hora do dia de uma vez, e alinha o sol da engine com o sol do céu. Use quando a luz está chapada, o metal aparece preto, a cena não tem clima, ou quando pedirem "HDRI", "skybox", "environment map", "IBL", "entardecer" ou "luz natural".
metadata:
  forja-origem: reel
  forja-fontes: rally, turbo
  forja-verificacao: demo, godot, unity
---

# HDRI sky

Um céu HDR guarda valores de luz acima de 1,0, então o sol da imagem é de fato centenas de vezes mais forte que a nuvem ao lado. A engine usa essa imagem como fonte de luz em todas as direções. É a mudança única que mais altera a cena: ambiente, reflexo e cor da hora do dia vêm juntos.

## Quando usar

- A cena tem uma cor de fundo e uma luz ambiente branca.
- Metal, vidro, verniz ou poça aparecem pretos ou cinza.

**Não é esta skill:** objetos parecem flutuar (`soft-shadows`); cantos estão claros demais (`ambient-occlusion`); a imagem estoura no céu (`tone-mapping`).

## Peça assim

> Ilumine a cena de **[arquivo]** com um céu HDR de **[entardecer com sol a 9° do horizonte]**. Use a mesma imagem como fundo e como environment. Remova a luz ambiente fixa. Encontre o sol na imagem e alinhe a luz direcional com ele, com cor **[laranja]**. Coloque uma esfera espelhada e uma cinza fosca na cena para eu conferir a direção, e remova-as depois.

## Como fazer

1. **Escolha o céu pela altura do sol.** Sol a 5 a 15° dá sombra longa e cor quente. Sol a pino achata tudo.
2. **Remova a luz ambiente fixa.** Somada ao céu, ela lava as sombras. É o esquecimento mais comum.
3. **Alinhe a luz direcional.** O céu não projeta sombra nítida; a luz direcional projeta. Se as duas discordam, a sombra cai para o lado errado e o olho percebe. Ache o pixel mais claro e tire a média só da mancha em volta dele: na demo, usar só o pixel errou 2°, e a média errou 0,1°. Somar o céu inteiro também erra, porque um brilho na água ou uma nuvem clara puxa a média para longe do sol.
4. **Ajuste a proporção** entre a luz do céu e a luz direcional. Uma sombra externa em dia claro tem de 1/5 a 1/10 da luz do sol.
5. **Use tone mapping.** Sem ele, o céu HDR estoura.
6. **Cuide do peso.** Um HDRI 2K em `.hdr` tem por volta de 6 MB. Para iluminar, 256 a 512 px bastam; a resolução alta só importa no fundo. Outra saída é o céu por código, sem arquivo nenhum: a referência de cada engine traz a função pronta.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador (three.js): céu por código e céu em arquivo | [references/web.md](references/web.md) | executado |
| Godot | [references/godot.md](references/godot.md) | executado |
| Unity, em URP: sol, céu, ambiente, sombra e tone mapping em um script só | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

Com o céu em arquivo, achar o sol é a mesma conta em todas. Ache o pixel mais claro, junte os vizinhos com mais da metade do brilho dele, emendando os lados da imagem, e tire a média das direções:

```text
altura no céu = (v − 0,5) × 180°      v vai de 0, na linha de baixo, a 1
giro          = (u − 0,5) × 360°      u vai de 0, na esquerda, a 1
```

O que muda é para onde a imagem aponta. No three.js e na Unity, o meio dela é o eixo +X; a metade direita vai para +Z no three.js e para −Z na Unity.

## Verifique

- Aponte a câmera para onde a luz direcional vem e tire uma captura. O sol do céu precisa estar no centro, a menos de 1°.
- A esfera espelhada mostra o sol no mesmo lado em que a sombra **não** cai.
- A esfera cinza fosca tem um lado quente e um lado frio. Se está uniforme, sobrou luz ambiente fixa. Na demo, o vermelho dividido pelo azul dá 2,7 do lado do sol e 1,2 do outro.
- Desligue a luz direcional. A cena ainda deve ter volume, só sem sombra nítida: na demo, o lado do sol continua 3 vezes mais claro.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/visual.mjs hdri-sky`, `node bancada/godot.mjs hdri-sky` e `node bancada/csharp.mjs hdri-sky`.

## Armadilhas

- **Imagem LDR (JPG/PNG) como céu:** o sol vale 1,0, igual à nuvem. A luz fica chapada. Precisa ser `.hdr`, `.exr` ou gerado em ponto flutuante.
- **Sol contado duas vezes:** o disco já está no environment e a luz direcional soma outro. Limite o brilho máximo do environment ou reduza a direcional.
- **Pontos brancos piscando em superfície lisa:** o sol muito forte num environment de baixa resolução. Limite o valor máximo a 50 ou 100.
- **Céu encoberto:** não há sol para achar. Escolha a direção à mão. Se o arquivo corta o sol no mesmo valor de uma nuvem, a conta pode cair na nuvem: confira com a esfera espelhada.
- **Interior iluminado pelo céu:** o environment não sabe que há teto. Use sondas de reflexo ou luz assada no interior (`light-baking`).

## Skills vizinhas

`soft-shadows` completa o sol. `tone-mapping` traz o HDR para a tela. `clear-coat` e `roughness-maps` dependem deste céu para ter o que refletir.
