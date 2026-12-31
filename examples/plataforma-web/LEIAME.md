# Vira-Lua

Um cão caramelo volta para casa, e cada pulo vira o dia em noite. De dia, a plataforma de sol segura; de noite, a de lua. O jogo inteiro sai dessa regra: uma fase de 12 salas, feita para durar de 2 a 3 minutos na primeira vez, sem uma linha de instrução durante o jogo.

![O cão pisa em um besouro e o dia se abre em volta dele: dentro do círculo a plataforma de sol segura, fora dele a de lua](captura.jpg)

## Abrir

Não há o que instalar nem compilar. Os módulos do navegador só pedem um servidor, qualquer um:

```bash
cd examples/plataforma-web
python3 -m http.server 8000      # e abra http://localhost:8000
```

Para publicar, envie `index.html`, `estilo.css` e `src/`. O teste do navegador já abre o jogo em uma subpasta e no quadro de outro site. Se o portal bloquear o armazenamento, só o melhor tempo e as opções deixam de ficar guardados; se bloquear o controle, restam teclado e toque.

## Jogar

| | Andar | Pular (segure para ir mais alto) | Pausar |
|---|---|---|---|
| Teclado | setas ou A e D | espaço, seta para cima, W ou Z | Esc ou P |
| Controle | analógico ou direcional | qualquer um dos quatro botões da direita | Start |
| Celular | lado esquerdo da tela | lado direito | botão no canto |

Pisar em um bicho também é pular, então também vira a hora. O poste aceso é o ponto de volta. "Menos clarões" deixa o céu parado no fim da tarde, para quem se incomoda com a troca de luz.

## Que skill fez cada parte

| Parte | Arquivo | Skill |
|---|---|---|
| Por onde começar e o que deixar de fora | – | [forja](../../plugins/forja-nucleo/skills/forja/), [genre-recipes](../../plugins/forja-nucleo/skills/genre-recipes/) |
| Correr e pular | [src/personagem.js](src/personagem.js), [src/ajustes.js](src/ajustes.js) | [character-controller](../../plugins/forja-gameplay/skills/character-controller/) |
| Regras separadas do desenho, em passo fixo | [src/sim.js](src/sim.js), [src/principal.js](src/principal.js) | [game-architecture](../../plugins/forja-gameplay/skills/game-architecture/), [fixed-timestep](../../plugins/forja-gameplay/skills/fixed-timestep/) |
| A fase, em letras | [src/fase.js](src/fase.js), [src/mapa.js](src/mapa.js) | [level-design](../../plugins/forja-design/skills/level-design/), [tilemaps](../../plugins/forja-2d/skills/tilemaps/) |
| Câmera que olha para a frente | [src/camera.js](src/camera.js) | [camera-systems](../../plugins/forja-gameplay/skills/camera-systems/) |
| Teclado, controle e toque | [src/entrada.js](src/entrada.js) | [input-handling](../../plugins/forja-gameplay/skills/input-handling/) |
| Cores, morros, luz | [src/arte.js](src/arte.js), [src/fundo.js](src/fundo.js), [src/cenario.js](src/cenario.js) | [lighting-2d](../../plugins/forja-2d/skills/lighting-2d/), [accessibility](../../plugins/forja-design/skills/accessibility/) |
| O cão e os bichos | [src/bichos.js](src/bichos.js) | [sprite-animation-2d](../../plugins/forja-2d/skills/sprite-animation-2d/), só a âncora no pé e o passo que casa com o chão |
| Achatar, tremer, segurar o tempo, faíscas | [src/cena.js](src/cena.js), [src/faiscas.js](src/faiscas.js) | [game-feel](../../plugins/forja-gameplay/skills/game-feel/), [particles](../../plugins/forja-efeitos/skills/particles/) |
| Efeitos e música de dia e de noite | [src/som.js](src/som.js) | [audio-synthesis](../../plugins/forja-audio/skills/audio-synthesis/), [adaptive-music](../../plugins/forja-audio/skills/adaptive-music/), [sound-mix](../../plugins/forja-audio/skills/sound-mix/) |
| Dica sem texto, na hora certa | [src/dicas.js](src/dicas.js) | [onboarding-tutorial](../../plugins/forja-design/skills/onboarding-tutorial/) |
| Título, pausa, final e placar | [src/telas.js](src/telas.js), [estilo.css](estilo.css) | [game-ui](../../plugins/forja-gameplay/skills/game-ui/), [hud-ux](../../plugins/forja-design/skills/hud-ux/) |
| Português e inglês | [src/textos.js](src/textos.js) | [localization](../../plugins/forja-design/skills/localization/) |
| Melhor tempo e opções | [src/guarda.js](src/guarda.js) | [save-system](../../plugins/forja-gameplay/skills/save-system/) |
| O robô que joga a fase | [robo.mjs](robo.mjs), [testar.mjs](testar.mjs) | [automated-playtest](../../plugins/forja-qualidade/skills/automated-playtest/) |

## Fazer o seu

Mude nesta ordem, e rode `node testar.mjs` depois de cada uma:

1. **O pulo,** em `src/ajustes.js`. Altura e tempo são o que se pede; a gravidade sai da conta. Faça isto antes da fase: o teste mede o alcance novo e reprova o vão que ficou grande demais.
2. **A fase,** em `src/fase.js`. É um desenho em letras, com uma pergunta por sala. Troque uma letra e recarregue a página.
3. **As cores,** em `src/arte.js`. São duas paletas, a de dia e a de noite.
4. **O herói,** em `src/bichos.js`. Troque as peças do cão e mantenha o pé no ponto (0, 0).
5. **A regra,** em `virar()`, de `src/sim.js`. Hoje ela troca a hora; é ali que entra a sua ideia.

## Conferir

```bash
node testar.mjs                  # sem tela e sem instalar nada
node testar-navegador.mjs        # no Chromium, com o pacote playwright; grava as telas em capturas/
```

O primeiro mede o pulo, acha o pulo obrigatório mais difícil, confere que o cão nunca sai da tela e faz um robô jogar tudo. Medido em 30/12/2026: o robô cuidadoso, que para um terço de segundo antes de cada pulo e pega as 101 moedas, leva 132 s; o apressado, 73 s. Com o pulo 10% pior, a fase ainda fecha. O segundo joga com teclado, com um controle de mentira e com dois dedos, em tela de computador e de celular, em pé e deitado, e em um quadro que nasce sem tamanho e proíbe armazenamento e controle. À parte, a fase inteira foi jogada por teclas a 30, 60 e 144 quadros por segundo: as 101 moedas saem nas três, e a 60 e a 144 o tempo é o mesmo.

O que nenhum teste diz: se é gostoso, e se a música agrada. Isso só gente jogando.
