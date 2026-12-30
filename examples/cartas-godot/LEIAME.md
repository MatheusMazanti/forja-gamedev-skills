# Peleja

Zefa do Repente enfrenta cinco bichos do sertão, e o último é o Cão. A arma é o verso: a carta que rima com o verso anterior vale o dobro. Só que o bicho canta pela mesma regra, e se o seu último verso rimar com o dele, quem dobra é ele. São 15 cartas, 5 lutas e um cordão de folhetos que mostra tudo antes de acontecer.

![Zefa contra a Mula sem Cabeça, com os versos do turno pendurados no cordão](captura.jpg)

Uma corrida leva de 23 a 31 turnos, medidos com robôs. Com 15 a 20 s para pensar cada turno, são de 8 a 12 minutos.

## Abrir

Precisa do Godot 4.8 (versão comum, sem .NET). Importe a pasta no gerenciador de projetos e aperte F5, ou:

```bash
cd examples/cartas-godot
godot --headless --import --path .     # só na primeira vez
godot --path .
```

## Jogar

A cada turno você tem 3 de fôlego e 5 cartas. À esquerda do cordão está a deixa do bicho; na ponta direita, o verso que ele vai cantar, com o golpe. Carta com raios em volta está rimando agora. A mesma palavra não rima com ela mesma: facão com facão não vale. Quando o fôlego acaba, o botão de passar a vez fica amarelo.

| | Ver a carta | Cantar | Passar a vez | Pausar |
|---|---|---|---|---|
| Mouse | passar por cima | clicar | botão da direita da tela | botão II |
| Toque | um toque | outro toque, ou arrastar para cima | o mesmo botão | botão II |
| Controle | direcional | A | direcional até o botão, e A | Start |
| Teclado | setas | Enter ou espaço | setas até o botão, e Enter | Esc ou P |

A corrida fica salva a cada carta. Em português e em inglês a rima é outra, e a regra é a mesma: "facão" e "gibão" viram "blade" e "brocade".

## Que skill fez cada parte

| Parte | Arquivo | Skill |
|---|---|---|
| Por onde começar, o recorte e a ordem | – | [forja](../../plugins/forja-nucleo/skills/forja/), [genre-recipes](../../plugins/forja-nucleo/skills/genre-recipes/), só a ficha de cartas |
| Projeto, comandos e avisos | [project.godot](project.godot) | [godot-workflow](../../plugins/forja-engines/skills/godot-workflow/) |
| Regra sem tela, sorte no estado, fatos em fila, prévia que joga de verdade | [regras/peleja.gd](regras/peleja.gd), [telas/luta.gd](telas/luta.gd) | [turn-based-systems](../../plugins/forja-gameplay/skills/turn-based-systems/), a forma e o sorteio; o motor é outro, menor |
| Vida, golpes e a tabela dos robôs | [dados/jogo.json](dados/jogo.json), [testes/robos.gd](testes/robos.gd) | [difficulty-balance](../../plugins/forja-design/skills/difficulty-balance/), [automated-playtest](../../plugins/forja-qualidade/skills/automated-playtest/) |
| Pilha de telas, foco, menus, opções e escala | [base/telas.gd](base/telas.gd), [base/tela_menu.gd](base/tela_menu.gd), [base/tema.gd](base/tema.gd), [base/opcoes.gd](base/opcoes.gd) | [game-ui](../../plugins/forja-gameplay/skills/game-ui/) |
| O que mostrar no meio da luta, e onde | [telas/cordao.gd](telas/cordao.gd), [telas/boneco.gd](telas/boneco.gd) | [hud-ux](../../plugins/forja-design/skills/hud-ux/), [accessibility](../../plugins/forja-design/skills/accessibility/) |
| Aprender no primeiro turno, sem tutorial | [telas/carta.gd](telas/carta.gd), [telas/luta.gd](telas/luta.gd) | [onboarding-tutorial](../../plugins/forja-design/skills/onboarding-tutorial/) |
| Recuo, tremor, lascas | [telas/boneco.gd](telas/boneco.gd) | [game-feel](../../plugins/forja-gameplay/skills/game-feel/), com as contas portadas para GDScript |
| Viola, zabumba e triângulo | [base/som.gd](base/som.gd) | [audio-synthesis](../../plugins/forja-audio/skills/audio-synthesis/), [sound-mix](../../plugins/forja-audio/skills/sound-mix/) |
| Português e inglês | [textos/](textos/) | [localization](../../plugins/forja-design/skills/localization/) |
| Corrida salva no meio | [base/salvar.gd](base/salvar.gd), [regras/jornada.gd](regras/jornada.gd) | [save-system](../../plugins/forja-gameplay/skills/save-system/) |

As gravuras são linhas de números em [dados/gravuras.json](dados/gravuras.json), desenhadas por [arte/gravura.gd](arte/gravura.gd). Nenhuma skill cobre esse estilo: ele é deste jogo.

## Fazer o seu

Mude nesta ordem, e rode o teste sem janela depois de cada uma:

1. **Os números,** em `dados/jogo.json`: custo, efeito, vida e golpes. O teste diz se a corrida ficou fácil ou impossível.
2. **Uma carta nova,** no mesmo arquivo: rima, custo e efeitos. Ponha a gravura em `dados/gravuras.json`, o nome em `textos/` e a carta em `premios`. O teste reprova o nome que não rima.
3. **Um efeito novo,** em `_efeito()`, de `regras/peleja.gd`. A prévia, os robôs e o save já contam com ele. Falta a frase `EF_` em `textos/`.
4. **O tema,** em `base/tema.gd` e `arte/gravura.gd`: papéis, cores e letra saem dali.
5. **A regra,** em `rima()` e `_conta()`, de `regras/peleja.gd`. É ali que a sua ideia entra no lugar desta.

## Conferir

```bash
godot --headless --path . --script testes/partidas.gd
xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 --audio-driver Dummy --fixed-fps 60 --path . --script testes/tela.gd
```

O primeiro joga 500 corridas com cada robô, com sementes de 1 a 500. Com `-- 60` no fim, joga só 60 e mostra os números, sem cobrar as faixas: a amostra é pequena, e o acaso reprovaria. Medido em 30/12/2026:

| Robô | O que ele faz | Vence a corrida | Luta a luta |
|---|---|---|---|
| simples | canta a carta que brilha e nunca olha o verso do bicho | 9% | 100, 91, 81, 54, 22% |
| médio | olha o verso do bicho, uma carta por vez | 36% | 100, 100, 94, 79, 48% |
| bom | planeja duas cartas à frente | 99% | 100, 100, 100, 100, 99% |

As faixas aceitas vêm de `difficulty-balance`. O médio segue a curva da skill: quase tudo no começo, 60 a 80% no meio, 40 a 60% no chefe, sem salto acima de 35 pontos. Com cinco lutas em sequência, isso dá de 20 a 50% da corrida. O simples precisa chegar à terceira luta em metade das vezes, e vencer de 5 a 25%: rimar sem olhar o bicho leva longe, e não até o fim. O bom vence de 90 a 100%: quem planeja o turno perde pela jogada, e não pela sorte.

O teste confere também que nenhuma corrida trava ou passa de 40 turnos em uma luta, que toda cópia de carta está em uma pilha só, que o número da carta é o dano que ela faz, que salvar e abrir no meio dá a mesma corrida, que um save com carta que saiu do jogo é recusado sem quebrar, que a música dá a volta sem tic e que toda carta rima nos dois idiomas.

O segundo joga uma corrida inteira com cliques, uma parte com o dedo em 844x390 e outra só com o controle. Faz também o que se faz sem querer, e que não pode custar a corrida: dois cliques em passar a vez, abrir a pausa no golpe final, rolar com o dedo a lista de cartas para esquecer. As telas ficam em `capturas/`.

O que nenhum teste diz: se é gostoso, se a música agrada e se quem nunca jogou cartas entende. Isso só gente jogando.
