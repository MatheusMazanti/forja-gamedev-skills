---
name: recast-navigation
description: Faz inimigos e multidões acharem caminho e desviarem uns dos outros com navmesh do Recast, já embutido em Godot, Unity e Unreal e disponível na web. Use quando o inimigo trava na parede, anda em linha reta, todos se empilham, ou quando pedirem "pathfinding", "navmesh", "Recast" ou "multidão".
metadata:
  forja-origem: reel
  forja-fontes: cinco-ferramentas
  forja-verificacao: godot, unity, unreal, fonte
---

# Recast Navigation

O Recast transforma o cenário em uma malha de área caminhável, o navmesh. A licença é livre (zlib). O repositório oficial diz que ele está por trás da navegação de Unity, Unreal e Godot, então nessas engines você já o tem: o trabalho é configurar, não instalar.

O que vem depois do navmesh muda por engine. A biblioteca traz também o Detour, que acha caminhos e desvia agentes, mas o Godot embute só o Recast: lá a busca de caminho é código da própria engine e o desvio usa a biblioteca RVO2. Tutorial e ajuste de Detour não se aplicam ao Godot. As notas de Unity e Unreal não foram executadas aqui; confirme na sua versão.

## Quando usar

- Inimigos ou NPCs que andam em cenário com obstáculo.
- Dezenas de agentes que não podem se empilhar.

**Não é esta skill:** o que o inimigo decide fazer (`enemy-ai`); grade 2D de tiles (A* em grade, como `AStarGrid2D`, é mais simples); voo livre (o navmesh é uma superfície).

## Peça assim

> Configure navegação para **[inimigos]** com raio de **[0,5 m]**, altura **[1,75 m]**, degrau de **[25 cm]** e rampa de até **[45°]**. Asse o navmesh a partir das formas de colisão. Os agentes recalculam o caminho no máximo **[4]** vezes por segundo, em quadros alternados, e desviam entre si. O corpo tem gravidade e anda com os pés no piso. Teste sem janela: ele contorna uma parede de 12 m, sobe uma rampa e chega ao alvo. Trate alvo inalcançável.

## Como fazer

1. **Meça o agente primeiro.** Raio, altura, degrau e rampa definem o que é caminhável. Cada tamanho muito diferente precisa de um navmesh próprio.
2. **Asse a partir da colisão**, não da malha visual. É mais rápido, e o caminho combina com a física.
3. **Ajuste a célula:** de 1/2 a 1/3 do raio do agente. Menor dá precisão e demora mais.
4. **Limite o recálculo.** Um caminho por agente a cada 0,25 s, em quadros diferentes, basta.
5. **Ligue o desvio** só para quem está perto do jogador.
6. **Trate o fracasso.** Alvo inalcançável devolve o caminho até o ponto mais próximo; o inimigo precisa de um comportamento para isso.
7. **Refaça por região** quando uma porta fecha ou um muro cai.

## Código

O código fica em um arquivo por engine. Abra só o do seu projeto:

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Navegador (three.js) | [references/web.md](references/web.md) | só o pacote, conferido no npm |
| Unreal | [references/unreal.md](references/unreal.md) | compila e a lógica foi testada; não rodou no editor |

Em qualquer uma, o caminho decide só para onde ir **no plano**. A altura é da gravidade e do piso. E a cada quadro o inimigo está em um destes casos:

| Caso | Como saber | O que fazer |
|---|---|---|
| calculando | o pedido foi feito e a resposta não veio | manter o que estava fazendo; não é chegada nem alvo inalcançável |
| chegou | falta menos que a distância de chegada | parar, e só voltar a andar se a distância passar dela com folga |
| sem acesso | chegou ao fim de um caminho que não toca o alvo | outro comportamento, e pedir caminho bem menos vezes |
| travou | não saiu do lugar por cerca de 1 s | pedir outro caminho; perto do alvo, é fila: conte como chegada |

## Valores de partida

| O quê | Valor |
|---|---|
| Raio, altura, degrau, rampa | 0,5 m; 1,75 m; 0,25 m; 45° |
| Célula | de 1/2 a 1/3 do raio |
| Chegada | 0,6 m até um ponto; se o alvo tem corpo, a soma dos dois raios mais 0,2 m |
| Entre dois caminhos | 0,25 s; 1 s se o alvo é inalcançável |
| Passagens da fase | 2 vezes o raio ou mais |

São pontos de partida. Raio, degrau e rampa vêm do seu personagem.

## Verifique

- Enquanto o inimigo anda, os pés estão no chão, pela própria engine (`is_on_floor()`, `isGrounded`). Se nunca estão, ele flutua.
- Desenhe o navmesh por cima do jogo. Ilhas soltas indicam degrau ou raio errado.
- Solte 50 agentes para o mesmo alvo e meça o quadro. Eles param em volta, não no mesmo ponto.
- Ponha o alvo em cima de um telhado sem acesso. Nada trava.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs recast-navigation`, `node bancada/csharp.mjs recast-navigation` e `node bancada/cpp.mjs recast-navigation`.

## Armadilhas

- **"Chegou" ou "inalcançável" logo depois de pedir:** o caminho leva alguns quadros para sair, e até lá a distância que falta não vale nada.
- **Inimigo flutua, anda no ar ou não cai da plataforma:** o código copiou para o corpo a altura do próximo ponto do caminho. O navmesh é uma aproximação e fica acima do piso: de 41 a 66 cm no teste em Godot, com célula de 0,25.
- **Agente treme no destino:** a chegada não tem folga, ou o alvo está no ar. Dê como alvo um ponto do piso, e só volte a andar quando a distância passar da chegada com sobra.
- **Todos engasgam juntos:** cada agente pede caminho no mesmo quadro. Espalhe os pedidos ao longo do intervalo.
- **Corpo parado na borda de um degrau:** o navmesh passa por cima, e o corpo não sobe. Use no navmesh só a altura que o seu controlador vence (`character-controller`).
- **Navmesh sobe na mesa:** o degrau é maior que a altura dela.
- **Assar em jogo a partir da malha visual** trava o desenho no Godot e, na build da Unity, ignora malha sem *Read/Write*. Use as formas de colisão.

## Skills vizinhas

`enemy-ai` decide o alvo. `performance-triage` quando há centenas de agentes. `level-design` mantém passagens com 2 vezes o raio ou mais.

Fontes: [recastnavigation](https://github.com/recastnavigation/recastnavigation), [bibliotecas embutidas no Godot 4.8](https://github.com/godotengine/godot/blob/4.8-stable/thirdparty/README.md) (lidas em 29/12/2026) e execução no Godot 4.8. As da Unity e as da Unreal estão na referência de cada uma.
