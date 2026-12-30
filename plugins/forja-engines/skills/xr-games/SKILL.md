---
name: xr-games
description: Faz jogos em VR e AR que não enjoam, com teleporte, giro em passos, vinheta, escala real, pegar e arremessar, menu legível e teste sem headset, em WebXR, Godot e Unity. Use com Quest, OpenXR, WebXR, realidade virtual ou aumentada, tontura, objeto que sai fraco da mão ou tela preta no headset.
metadata:
  forja-origem: complementar
  forja-verificacao: script, demo, godot, unity, fonte
---

# Jogos em VR e AR

Em um headset, a câmera é a cabeça da pessoa. Quem a move por código dá enjoo, e quem erra o tamanho do mundo não percebe na tela do computador. O resto é conta: quantos graus tem a letra, com que velocidade a pedra sai da mão. A conta daqui foi testada sem aparelho. Conforto, não: isso só a cabeça de alguém diz.

## Quando usar

- Jogo novo para Quest, SteamVR, Vision Pro, Android XR ou AR no celular.
- Alguém ficou tonto, o objeto cai fraco ao ser jogado, o menu não dá para ler, a altura está errada.
- A pessoa não tem o headset à mão e quer saber se o código funciona.

**Não é esta skill:** ler controle e teclado (`input-handling`); câmera de jogo na tela (`camera-systems`); achar o gargalo (`performance-triage`); levar o build web ao ar (`web-publish`).

## Peça assim

> Faça **[um tiro ao alvo com pedras]** em VR para **[Quest 3, no navegador, com three.js 0.188]**, a **[72 Hz]**. Comece **[parado, em pé, com opção de sentar]**. Mova só o corpo, nunca a câmera. Locomoção padrão: teleporte e giro de 30°. No menu: andar contínuo a 1,5 m/s com vinheta, e giro contínuo. O botão lateral pega e o gatilho usa. O arremesso usa o pico dos últimos 0,12 s. Menu parado no mundo, a 1,5 m, com letra de 1,5°. Tremor, zoom e câmera de corte da versão de tela: troque pelos equivalentes desta skill. Prove com um aparelho simulado: entrar, pegar, arremessar e girar, com os números. Diga o que só dá para saber no headset.

## Como fazer

1. **Decida três coisas antes do código:** o aparelho mais fraco que você aceita, parado ou andando pela sala, controle ou dedos. Comece parado: o jogo inteiro precisa caber em quem está sentado em uma cadeira. A sala grande é bônus.
2. **Escala de verdade, em metros.** Porta de 2,1 m, mesa de 0,75 m, caneca de 0,1 m. Um mundo 20% maior parece certo na tela e estranho no headset. Conserte o modelo, e não a escala do corpo: ela muda também o alcance do braço e a força do arremesso.
3. **Monte o corpo:** um nó com a câmera e as duas mãos dentro. Teleporte, giro e elevador mexem nesse nó. A câmera é escrita pelo aparelho a cada quadro.
4. **Troque o que mexia na câmera** (a tabela abaixo). É aqui que um jogo de tela portado enjoa.
5. **Locomoção com o mais confortável como padrão,** e opções no menu, que ficam salvas. Gire o corpo em volta da **cabeça**: em volta da origem, quem andou pela sala é arrastado para o lado. Andar contínuo tem velocidade cheia ou zero, sem rampa.
6. **Mãos.** O botão lateral pega, o gatilho usa. Destaque o que seria pego antes do aperto, com um toque de vibração. De longe, um raio, e o objeto vem até a mão. O aperto fecha em um valor e abre em outro, ou a mola do gatilho larga o objeto. Quando as câmeras perdem a mão ou o menu do sistema abre, o botão chega em 0, e não é a mão que abriu: guarde o que ela segurava por 2 s de jogo, e só então largue.
7. **Arremesso: o trecho mais rápido dos últimos 0,12 s.** Quando o dedo abre, a mão já está freando, e o último quadro sai fraco. Meça o centro de massa do objeto, no espaço do corpo: assim o teleporte não vira velocidade. Some a de quem está andando. Sem ver a mão, a memória vence em 0,2 s.
8. **Interface no mundo, em graus.** O menu abre na frente de quem olha e fica parado lá. Preso à cabeça, incomoda e tapa a vista.
9. **Altura.** O chão vem do aparelho. Para quem senta, suba o corpo até a altura do jogo, com um botão, e refaça quando a pessoa recentrar. Some essa subida ao destino do teleporte, ou o primeiro devolve a pessoa à altura da cadeira.
10. **Desempenho desde o primeiro dia:** são duas vistas por quadro, e o prazo é menor. Desenhe as duas em uma passada, ligue o foveated rendering, use MSAA e deixe o pós-processo para o fim, se sobrar.
11. **Prove sem o aparelho, depois com ele.** O simulador acha o que está quebrado. Enjoo, peso e legibilidade, só dez minutos de pé, com alguém que nunca viu o jogo.

## O que troca de lugar ao sair da tela

| Na tela | No headset |
|---|---|
| tremor de câmera, recuo da arma | vibração no controle, som, e o objeto que treme |
| zoom por FOV | luneta na mão, com imagem própria dentro dela |
| câmera de corte, morte, troca de fase | escurecer em 0,1 a 0,2 s, mudar, clarear |
| balanço do passo, inclinar na curva | nada: horizonte sempre reto |
| elevador, queda, carro | escurecer, ou uma cabine parada em volta da pessoa |
| `Pause` com a tela congelada | o jogo para, a cabeça e as mãos continuam |
| HUD no canto | no pulso, no objeto ou no mundo |

## Valores de partida

| O quê | Valor | Origem |
|---|---|---|
| taxa | 72 quadros por segundo no mínimo (13,9 ms), 90 de alvo (11,1 ms) | [Android XR](https://developer.android.com/develop/xr/unity/performance/gpu-frame-budget) |
| estável vale mais | 72 constante é melhor que 90 com quedas | [Meta](https://github.com/meta-quest/agentic-tools/blob/main/skills/hz-immersive-designer/references/comfort-guidelines.md) |
| giro em passos | 30° (a Meta cita de 30 a 45) | Meta |
| giro contínuo, só como opção | 60° por segundo, com vinheta | o de fábrica do XRI 3.7 da Unity |
| vinheta | sobram 30° para cada lado; fecha em 0,2 s, abre em 0,4 | ponto de partida |
| andar contínuo | 1,5 m/s, sem aceleração | velocidade: ponto de partida; sem rampa: Meta |
| distância do menu | 1,2 a 1,5 m; nada que exija foco a menos de 0,5 | [Meta](https://github.com/meta-quest/agentic-tools/blob/main/skills/hz-immersive-designer/references/spatial-layout.md) (Android XR usa 1,75, e a [Apple](https://developer.apple.com/design/human-interface-guidelines/eyes), pelo menos 1) |
| largura do menu | os 41° do centro; 1,12 m a 1,5 m | [Android XR](https://developer.android.com/design/ui/xr/guides/spatial-ui) |
| altura do menu | 10° abaixo dos olhos | Meta, de 10 a 20; Android XR, 5 |
| letra | 1,5° no texto (3,9 cm a 1,5 m); nunca menos de 0,7° | Meta; o mínimo é o 14 dp do [Android XR](https://developer.android.com/design/ui/xr/guides/visual-design) |
| alvo do raio | 2,4° no mínimo, 2,8° recomendado (6,3 e 7,3 cm a 1,5 m) | [Android XR](https://developer.android.com/docs/quality-guidelines/android-xr/immersive) |
| pegar | 10 cm da superfície; raio de 5 m e 7° | ponto de partida |
| aperto | fecha em 0,6, abre em 0,4 | ponto de partida |
| mão fora da vista | guarda o objeto por 2 s; o arremesso ainda vale por 0,2 | ponto de partida |
| arremesso | memória de 0,12 s, medida em trechos de 0,04 s | medido, abaixo |
| olhos de quem o jogo espera | 1,65 m | ponto de partida |
| chamadas de desenho | menos de 100 no Quest, em WebXR | [Meta](https://github.com/meta-quest/agentic-tools/blob/main/skills/hz-iwsdk-webxr/references/performance-tips.md) |

Páginas abertas em 30/12/2026. `node scripts/xr.mjs --painel 1,5` dá os tamanhos para a sua distância.

**Por que o arremesso é uma conta à parte.** A mesma mão chega a 6 m/s, e o dedo abre 40 ms depois do pico. Medido com `node scripts/xr.mjs --arremesso`, em m/s:

| Conta | 72 Hz | 90 Hz | 120 Hz | dedo 70 ms atrasado, a 120 Hz |
|---|---|---|---|---|
| pico em trechos de 0,04 s | 5,8 | 5,8 | 5,8 | 5,8 |
| último quadro | 5,5 | 5,5 | 5,3 | 3,8 |
| média de 5 quadros (Godot XR Tools) | 5,5 | 5,7 | 5,7 | 4,7 |
| 0,25 s vezes 1,5 (XRI da Unity, de fábrica) | 3,2 | 4,0 | 5,4 | 6,1 |

A trajetória é simulada, com 1 mm de tremor. O que ela mostra é a última linha: o mesmo gesto sai diferente em cada aparelho.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Navegador, com three.js e WebXR | [references/web.md](references/web.md) | executado no three.js 0.188 |
| Godot, com OpenXR | [references/godot.md](references/godot.md) | executado no Godot 4.8 |
| Unity, com XR Interaction Toolkit 3 | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Outra | porte [scripts/xr.mjs](scripts/xr.mjs): arremesso, giro, vinheta, alvo e painel, sem engine | a conta, executada; a ligação com a engine, não executada aqui |

As três dizem como testar sem o aparelho.

## AR muda quatro coisas

- **A sala é o cenário.** Ninguém se teleporta: o corpo do jogo fica parado, e o que se move são os objetos.
- **Pouse na superfície achada,** com uma marca antes de soltar. Diga à pessoa para mover o aparelho enquanto nenhuma apareceu.
- **Prenda com âncora.** Posição guardada escorrega quando o aparelho corrige o mapa. Âncora perdida: esconda o objeto.
- **Luz e sombra do lugar.** Sombra no chão de verdade ancora mais do que textura melhor. Não tape o centro da vista de quem anda pela casa.

## Publicar

- **Declare o conforto real.** Na loja da Meta: *Comfortable* é parado ou só teleporte; *Moderate*, andar contínuo e devagar, com opções; *Intense*, rápido ou montanha-russa. Declaração errada é motivo de recusa.
- **O que a Meta confere:** pelo menos 60 quadros desenhados por segundo, em uma taxa permitida; menos de 15 s até poder jogar; nada de queda em 15 minutos; arm64, assinado, com `com.oculus.intent.category.VR`. Capturas saem do aparelho, e não do editor ([lista](https://github.com/meta-quest/agentic-tools/blob/main/skills/hz-store-submit/references/submission-checklist.md), aberta em 30/12/2026).
- **Android XR** pede que o jogo funcione só com as mãos. Controle é extra ([critérios](https://developer.android.com/docs/quality-guidelines/android-xr/immersive), abertos em 30/12/2026).
- Loja, assinatura e idade: `mobile-release`, `steam-release` e `age-rating-compliance`.

## Verifique

- **Quem escreve na câmera?** Rode no bash, na raiz do projeto. Linha que só lê não conta; a que escreve, fora do modo de tela, é um defeito:

```bash
grep -rniE "cam(era\w*)?(>\(\))?\.(main\.)?(position|rotat|quaternion|look_?at|transform|translat|basis|global_|fov|fieldOfView|[hv]_offset)" . --include=*.{js,mjs,ts,jsx,tsx,gd,cs} --exclude-dir={node_modules,addons,Library,dist}
```

- Com o aparelho simulado da sua engine: entrar, pegar, arremessar a 3 m/s, girar. Pegar depois de girar e teleportar três vezes é o teste que acha o espaço errado.
- Ande 1 m pela sala, para o lado, e gire doze passos de 30°: a cabeça termina no mesmo lugar do mundo.
- Teleporte com algo na mão e solte na hora: ele não sai voando. Ligue o modo sentado e teleporte: os olhos continuam na altura do jogo.
- Abra o menu olhando para o chão, e olhe para trás e de volta: ele está na altura dos olhos, no mesmo lugar.
- Abra o menu do sistema com algo na mão, sem abrir a mão: o jogo para, e volta de onde estava, com o objeto. Com o jogo já pausado, ele volta pausado.
- No aparelho, com o medidor dele ligado: a taxa fica no alvo por 5 minutos, na cena mais cheia.
- Dez minutos com alguém que nunca viu o jogo, em pé. Pergunte pela barriga antes de perguntar pela diversão.

Mudou um número do `AJUSTE`? `node scripts/xr.mjs --teste` aponta o que ficou diferente do texto. No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs xr-games`, `node bancada/visual.mjs xr-games`, `node bancada/godot.mjs xr-games` e `node bancada/csharp.mjs xr-games`.

## Armadilhas

- **Vinheta desenhada na tela, e não no ângulo.** O centro de cada olho não é o meio da imagem dele. Um círculo no meio sai torto, diferente em cada olho, e incomoda mais do que ajuda.
- **Vinheta quando a pessoa anda com as próprias pernas.** Só feche no movimento que o controle faz.
- **Vinheta que não fecha.** Meça em graus: o valor de fábrica de mais de um pacote mal aparece na velocidade de andar.
- **A cabeça entra na parede,** porque ninguém segura uma pessoa de verdade. Escureça a vista enquanto ela está dentro. Empurrar a câmera de volta é mexer na câmera.
- **Pose da cabeça atrasada.** Em algumas engines, a câmera guarda a do quadro passado, ou a de um olho só. Use a pose deste quadro para girar e teleportar.
- **Objeto na mão atualizado no passo da física** fica atrás dela. Ponha a pose no quadro, e deixe a física para quando soltar.
- **Física em 50 ou 60 Hz** com o aparelho em 72 ou 90 faz tremer o que a mão empurra. Iguale.
- **Objeto que oscila devagar no campo de visão,** perto de 0,2 Hz, enjoa mesmo com a câmera parada ([Apple](https://developer.apple.com/design/human-interface-guidelines/motion), aberta em 30/12/2026).
- **Texto grudado em coisa que se mexe** ou menor que 0,7°: ninguém lê, e a culpa parece ser do headset.
- **Só um lado.** Canhoto troca as mãos, e há quem use uma só. Nada essencial pede as duas (`accessibility`).
- **"Funciona no simulador"** não diz nada sobre enjoo nem desempenho. Escreva no relatório o que ficou sem prova.

## Skills vizinhas

Antes: `game-brief` e `engine-choice`. Junto: `physics-fundamentals` para o que se pega e arremessa, `draw-call-batching`, `level-of-detail` e `light-baking` para caber no prazo, `sound-mix` para o som que diz de onde vem, `accessibility` para as opções. Depois: `human-playtest`, com gente de verdade no headset.
