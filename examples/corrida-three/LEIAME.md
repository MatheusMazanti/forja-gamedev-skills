# Lusco-Fusco

Corrida na serra, no fim da tarde, logo depois da chuva. Cada poça guarda um pedaço do céu: derrape nela, junte a luz e saia voando. Bateu, apagou. O jogo inteiro sai dessa regra, e a mesma água que reflete o pôr do sol é o lugar onde o pneu segura menos.

![O carro cruza a poça da largada, que reflete o pórtico e as bandeirinhas](captura.jpg)

Uma pista de 1,7 km, 3 voltas, três adversários e o fantasma da sua melhor volta. Tudo é gerado por código: nenhuma imagem, modelo ou som vem de fora.

## Abrir

```bash
cd examples/corrida-three
npm ci
npx vite                 # e abra o endereço que aparecer
npx vite build           # para publicar: o jogo pronto fica em dist/, e abre em qualquer subpasta
```

As únicas dependências são three.js 0.188.0 e Vite 8.4.6. Pede um navegador com WebGL 2.

## Jogar

| | Dirigir | Derrapar | Pausa | Guincho |
|---|---|---|---|---|
| Teclado | setas ou WASD | espaço ou Shift | Esc ou P | R |
| Controle | analógico, RT e LT | A, X ou RB | Start | Select |
| Celular | polegar esquerdo; o gás é sozinho | polegar direito | botão no canto | vem sozinho em 2 s |

Segurar a derrapagem acende as lanternas do carro, e elas são o medidor. Endireitar solta o impulso. Na poça a luz junta quase quatro vezes mais rápido, com 42% menos aderência, e encostar na proteção apaga tudo.

A qualidade da imagem se ajusta sozinha pelo tempo de quadro, e cada nível tem um teto de pixels, para o monitor 4K não pesar mais que os outros. "Menos movimento" desliga o borrão e o tremor.

## Que skill fez cada parte

| Parte | Arquivo | Skill |
|---|---|---|
| Por onde começar, o que medir e a ordem | – | [forja](../../plugins/forja-nucleo/skills/forja/), [genre-recipes](../../plugins/forja-nucleo/skills/genre-recipes/), ficha de corrida |
| O carro que derrapa | [src/sim/carro.js](src/sim/carro.js) | [vehicle-handling](../../plugins/forja-gameplay/skills/vehicle-handling/) |
| Pista em linha central, volta, fantasma | [src/sim/pista.js](src/sim/pista.js), [src/sim/corrida.js](src/sim/corrida.js) | [genre-recipes](../../plugins/forja-nucleo/skills/genre-recipes/), [save-system](../../plugins/forja-gameplay/skills/save-system/) |
| Regras separadas do desenho, em passo fixo de 120 Hz | [src/laco.js](src/laco.js), [src/principal.js](src/principal.js) | [fixed-timestep](../../plugins/forja-gameplay/skills/fixed-timestep/), [game-architecture](../../plugins/forja-gameplay/skills/game-architecture/) |
| Câmera | [src/camera.js](src/camera.js) | [camera-systems](../../plugins/forja-gameplay/skills/camera-systems/) |
| Teclado, controle e toque | [src/entrada.js](src/entrada.js) | [input-handling](../../plugins/forja-gameplay/skills/input-handling/) |
| A ordem do visual | – | [visual-upgrade-ladder](../../plugins/forja-nucleo/skills/visual-upgrade-ladder/) |
| Céu, sol, sombra e névoa | [src/visual/ceu.js](src/visual/ceu.js) | [hdri-sky](../../plugins/forja-iluminacao/skills/hdri-sky/), [soft-shadows](../../plugins/forja-iluminacao/skills/soft-shadows/), [volumetric-light](../../plugins/forja-iluminacao/skills/volumetric-light/) |
| Asfalto, poças e espelho d'água | [src/visual/pista.js](src/visual/pista.js), [src/visual/texturas.js](src/visual/texturas.js) | [procedural-noise](../../plugins/forja-materiais/skills/procedural-noise/), [normal-maps](../../plugins/forja-materiais/skills/normal-maps/), [roughness-maps](../../plugins/forja-materiais/skills/roughness-maps/), [planar-reflections](../../plugins/forja-iluminacao/skills/planar-reflections/) |
| Lataria e verniz | [src/visual/carro.js](src/visual/carro.js) | [high-poly-hero](../../plugins/forja-geometria/skills/high-poly-hero/), [clear-coat](../../plugins/forja-materiais/skills/clear-coat/) |
| Araucárias, ipês, varais, casas | [src/visual/mundo.js](src/visual/mundo.js), [plantas.js](src/visual/plantas.js), [festa.js](src/visual/festa.js) | [procedural-instancing](../../plugins/forja-geometria/skills/procedural-instancing/), [frustum-culling](../../plugins/forja-performance/skills/frustum-culling/) |
| Água, fumaça e faísca | [src/visual/efeitos.js](src/visual/efeitos.js) | [particles](../../plugins/forja-efeitos/skills/particles/) |
| Brilho, borrão e cor | [src/visual/imagem.js](src/visual/imagem.js) | [emissive-bloom](../../plugins/forja-efeitos/skills/emissive-bloom/), [motion-blur](../../plugins/forja-efeitos/skills/motion-blur/), [tone-mapping](../../plugins/forja-efeitos/skills/tone-mapping/), [color-grading](../../plugins/forja-efeitos/skills/color-grading/) |
| Três qualidades, com escolha automática | [src/visual/automatica.js](src/visual/automatica.js) | [performance-triage](../../plugins/forja-performance/skills/performance-triage/) deu a medida; a escolha é daqui |
| Motor, pneu e baião | [src/som.js](src/som.js) | [audio-synthesis](../../plugins/forja-audio/skills/audio-synthesis/), [sound-mix](../../plugins/forja-audio/skills/sound-mix/); o motor é daqui |
| Painel, telas e idiomas | [src/telas.js](src/telas.js), [src/textos.js](src/textos.js) | [hud-ux](../../plugins/forja-design/skills/hud-ux/), [game-ui](../../plugins/forja-gameplay/skills/game-ui/), [localization](../../plugins/forja-design/skills/localization/) |
| Testes e publicação | [testar.mjs](testar.mjs), [testar-navegador.mjs](testar-navegador.mjs) | [automated-playtest](../../plugins/forja-qualidade/skills/automated-playtest/), [threejs-workflow](../../plugins/forja-engines/skills/threejs-workflow/), [web-publish](../../plugins/forja-lancamento/skills/web-publish/) |

## Fazer o seu

Mude nesta ordem, e rode `node testar.mjs` depois de cada uma:

1. **A pista,** em `PONTOS`, de `src/sim/pista.js`. São 26 pontos no chão, em metros. Muro, linha ideal, placas, minimapa e adversários saem deles. O teste reprova curva mais fechada que a própria pista e volta fora de 40 a 60 s.
2. **As poças,** em `POCAS`, no mesmo arquivo. O desenho lê a mesma lista.
3. **O carro,** em `CARRO`, de `src/sim/carro.js`. `aderencia` muda tudo de uma vez; `arco` diz quanto a derrapagem fecha a curva.
4. **A regra,** em `LUZ` e em `carregar()`, de `src/sim/corrida.js`. É ali que entra a sua ideia no lugar da luz.
5. **A hora do dia,** em `azimute`, `altura` e na função `horizonte`, de `src/visual/ceu.js`. Fundo, reflexo, névoa e sombra mudam juntos.
6. **O lugar,** em `src/visual/plantas.js` e `festa.js`. Troque a araucária pela sua árvore.

## Conferir

```bash
node testar.mjs             # sem tela e sem instalar nada
node testar-navegador.mjs   # no Chromium, depois do npm ci; grava as telas em capturas/
```

O primeiro faz um robô correr as 3 voltas, compara a corrida a 30, 60 e 144 quadros por segundo, solta 24 robôs sem noção na pista e confere o fantasma. Medido em 30/12/2026: o robô que não derrapa faz 49,6 s por volta sozinho na pista, e o que derrapa, 45,9 s. O segundo constrói o jogo, abre em subpasta, joga com teclado e com dois dedos e conta o que vai para a placa de vídeo.

| Qualidade | O que tem | Chamadas | Triângulos |
|---|---|---|---|
| leve | sombra, poça que reflete só o céu | 119 | 523 mil |
| alta | espelho d'água, brilho, borrão, 4 amostras por pixel | 214 | 1,05 milhão |

É o pior de cinco quadros, com a sombra e o espelho dentro da conta; a média fica entre as duas. **O que ninguém mediu ainda:** quadros por segundo em placa de vídeo e em celular de verdade, porque a máquina do teste desenha por software; se o som agrada; e se é gostoso de dirigir. Isso só gente jogando.
