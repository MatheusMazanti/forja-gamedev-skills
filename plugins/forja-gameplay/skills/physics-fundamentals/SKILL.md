---
name: physics-fundamentals
description: Monta a base da física em qualquer engine, com corpo certo, camadas, força, sono e consulta, cada número medido no Godot. Use quando algo atravessa a parede, treme, fica no ar, escorrega da plataforma ou dispara duas vezes, ou quando pedirem "colisão", "rigidbody", "collision layer" ou "raycast".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, script, unity, fonte
---

# Physics fundamentals

Quase todo defeito de física nasce de quatro escolhas feitas no primeiro dia: o tipo de corpo, quem bate em quem, a escala e por onde se move. Com elas certas, sobra pouco para ajustar. Os números daqui valem para corpo rígido comum, e foram medidos no Godot 4.8, em 2D e em 3D com Jolt.

## Quando usar

- Vai pôr o primeiro corpo com colisão no projeto, ou arrumar as camadas de um que cresceu.
- Bala atravessa, caixa treme ou flutua, moeda conta duas vezes, quem está na plataforma fica para trás.

**Não é esta skill:** o passo e a interpolação da tela (`fixed-timestep`); pilha alta, ragdoll e troca de motor (`jolt-physics`); pulo e resposta do personagem (`character-controller`); carro (`vehicle-handling`).

## Peça assim

> Arrume a física de **[meu jogo de tiro no Godot]** com a `physics-fundamentals`. Defina as camadas em um lugar só, com a tabela da skill mais **[aliados]**. Liste cada corpo com o tipo dele e quem o move, e troque todo corpo movido por posição. O tiro anda a **[200 m/s]**: use varredura. A plataforma leva quem está em cima, e o gatilho da moeda vale uma vez. Prove sem janela: 40 tiros começando em pontos diferentes do passo, nenhum atravessa uma parede de **[2 cm]**. Não mexa no pulo.

## Como fazer

1. **Escolha o corpo pelo dono do movimento:**

| Corpo | Quem move | Empurra | Use em | Godot · Unity · Rapier |
|---|---|---|---|---|
| Estático | ninguém | não | chão, parede | `StaticBody` · só o `Collider` · `fixed` |
| Cinemático | seu código, no passo da física | sim, sem ser empurrado | plataforma, porta, raquete | `AnimatableBody` · `Rigidbody` com *Is Kinematic* · `kinematicPositionBased` |
| Dinâmico | a física | sim | caixa, bola, destroço | `RigidBody` · `Rigidbody` · `dynamic` |
| Personagem | seu código, com deslizar | não, até você mandar | jogador, inimigo | `CharacterBody` · `CharacterController` · `KinematicCharacterController` |
| Gatilho | tanto faz | não | moeda, zona, dano | `Area` · *Is Trigger* · `sensor` |

2. **Escreva as camadas em uma tabela só,** e aplique por código. Camada é o que eu sou, máscara é em quem eu bato. Preencha os dois lados iguais: cada engine trata a máscara de um lado só de um jeito.

| | cenário | jogador | inimigo | tiro do jogador | tiro do inimigo | objeto | gatilho |
|---|---|---|---|---|---|---|---|
| **cenário** | | bate | bate | bate | bate | bate | |
| **jogador** | bate | | bate | | bate | bate | vê |
| **inimigo** | bate | bate | bate | bate | | bate | |
| **tiro do jogador** | bate | | bate | | | bate | |
| **tiro do inimigo** | bate | bate | | | | bate | |
| **objeto** | bate | bate | bate | bate | bate | bate | |
| **gatilho** | | vê | | | | | |

3. **Trabalhe em metros.** Gravidade de 9,8, porta de 2 m, corpos dinâmicos de 10 cm a 10 m. Em 2D, 100 px por metro. Pilha de 6 caixas de 2 cm desaba sozinha, e de 20 cm fica: o Jolt aceita 2 cm de sobreposição, o tamanho da caixa pequena. Queda lenta em cena gigante é escala errada, e não gravidade fraca.
4. **Use forma simples:** caixa, esfera, cápsula, e várias delas no mesmo corpo. A malha côncava é uma casca oca. No teste, a bola que nasceu dentro de uma caixa foi empurrada para fora, e a que nasceu dentro da malha ficou lá.
5. **Mude o tamanho da forma, e não a escala do nó.** Com escala, a forma e o desenho deixam de combinar, cada engine de um jeito.
6. **Mova pelo caminho do corpo.** Dinâmico, por força, impulso ou velocidade. Cinemático, pela função dele. Mudar a posição na mão é teleporte: a raquete a 6 m/s devolveu a bola a 6 m/s quando era cinemática, e a 0 quando era um estático movido por posição.
7. **Escolha entre força, impulso e velocidade** pela tabela abaixo, e chame tudo no passo da física.
8. **Faça a conta do objeto rápido** antes de escolher o conserto.
9. **Consulte na hora em que precisa.** Um gatilho recém-criado só enxerga alguém no passo seguinte. Para explosão e golpe, use a consulta direta por forma.
10. **Acorde quem dorme** quando tirar o chão, abrir o alçapão, virar a gravidade e, em 2D, a cada passo da plataforma.
11. **Ligue a interpolação do desenho** (`fixed-timestep`). Com física a 60 Hz e tela de 144, 84 de cada 144 quadros repetem a posição, e o movimento liso parece tremer.

## Força, impulso ou velocidade

Velocidade depois de 1 s, com o valor 30 e física a 60 Hz:

| Chamada | 1 kg | 10 kg | Use em |
|---|---|---|---|
| força, em todo passo | 30 | 3 | motor, vento, ímã |
| força, uma vez só | 0,5 | 0,05 | é o erro: ela vale por um passo |
| impulso, uma vez | 30 | 3 | pulo, golpe, explosão |
| velocidade, uma vez | 30 | 30 | tiro, arremesso, quicada exata |

Força no quadro da tela, e não no passo, depende do monitor: duas chamadas no mesmo passo dão o dobro. No Rapier é o contrário: `addForce` continua até `resetForces`.

## O que atravessa a parede

A física olha onde o objeto está no fim de cada passo, e não o caminho. Com `T` o tamanho do objeto na direção em que anda (se ele gira, a menor medida), `P` a espessura e `Hz` os passos por segundo:

```text
parede segura até        (T + P) × Hz ÷ 2        acima disso, atravessa   1 − limite ÷ velocidade
gatilho enxerga até      (T + P) × Hz            acima disso, não vê      1 − limite ÷ velocidade
```

Bola de 10 cm contra 10 cm, a 60 Hz: a parede segura até 6 m/s, e o gatilho enxerga até 12. A 30 m/s, 8 em 10 atravessam a parede. No Godot 2D, as 40 bolas de cada velocidade deram exatamente a conta. Em 3D com Jolt passam um pouco menos. A vara de 1 m por 10 cm que gira mostra o que é `T`: com 1 m na conta, passaram 37 de 40; com 10 cm, nenhuma. O motor 3D antigo do Godot é pior que a conta: 16 de 40 já a 5 m/s.

```bash
node scripts/atravessa.mjs --velocidade 40 --tamanho 0.1 --parede 0.1   # em metros, ou tudo em pixels
```

[scripts/atravessa.mjs](scripts/atravessa.mjs) dá o limite, a chance e quatro saídas. Prefira nesta ordem:

1. **Varrer do ponto de antes ao de agora,** para tiro e golpe. Vale em qualquer velocidade e enxerga gatilho.
2. **CCD,** para o corpo rígido que quica: bola, granada. Não vale para gatilho. No Godot 2D, só segura forma redonda: da caixa que gira, passaram 31 de 40.
3. **Parede mais grossa que o desenho,** para dentro ou para fora do mapa.
4. **Mais passos por segundo,** se o jogo todo é rápido. Custa em tudo.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Godot 3D | [references/godot.md](references/godot.md) | executado, com Jolt |
| Godot 2D | [references/godot-2d.md](references/godot-2d.md) | executado |
| Navegador, com ou sem motor de física | [references/web.md](references/web.md) | executado, sem motor |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

Godot e Unity trazem as camadas em código, o tiro por varredura, o gatilho que dispara uma vez, a plataforma e a explosão. A da web traz a varredura com deslize, para jogo sem motor, e o que muda no Rapier.

## Valores de partida

Pontos de partida, para ajustar jogando:

| | Valor |
|---|---|
| Massa | pessoa 80 kg, caixa de madeira 20 kg, até 10 vezes entre corpos que se apoiam |
| Atrito · quique | 0,6 · 0 em caixa; 0 · 0 no personagem; 0,4 · 0,7 em bola |
| Folga para sair do gatilho | 0,2 s |
| Força de quem empurra caixa | 600 N |
| Impulso da explosão | massa × velocidade que você quer ver: 20 kg a 8 m/s são 160 N·s |

**Juntas:** pino para corrente e pêndulo, dobradiça para porta, trilho para gaveta, mola para suspensão. Massa muito diferente estica: a corrente de 4 m, com 10 elos de 1 kg, esticou 1 cm com 1 kg na ponta e 16 cm com 100 kg. Use menos elos, e elos mais pesados perto da carga. Porta que o código abre é cinemática, e não junta.

## Verifique

- Ligue o desenho dos colisores e jogue 2 minutos. No Godot, *Debug → Visible Collision Shapes*, ou `godot --debug-collisions`. Forma maior que o desenho, girada ou esquecida aparece na hora.
- Atire 40 vezes contra a parede mais fina do jogo, começando cada tiro um pouco mais atrás. Um tiro só não prova nada: a sorte é onde o passo cai.
- Ponha uma caixa em cima de cada coisa que some, abre ou se move, espere 3 s até ela dormir, e acione.
- Fique na borda de cada gatilho andando pouco para os dois lados. Conte os avisos.
- Mude a física para 30 e 120 passos por segundo. O pulo perde `velocidade × passo ÷ 2` de altura na própria soma da engine, até 8% entre os dois. Se altura, distância ou tempo mudar mais de 10%, alguma conta está fora do passo.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/godot.mjs physics-fundamentals`, `node bancada/scripts.mjs physics-fundamentals` e `node bancada/csharp.mjs physics-fundamentals`.

## Armadilhas

- **Caixa parada no ar.** Corpo dormindo não percebe que o chão foi apagado, nem que a gravidade virou. Medido nos dois motores do Godot, em 2D e 3D. Em 2D, nem que a plataforma partiu: o elevador que espera 2 s desce e deixa a caixa lá em cima, e a plataforma lenta sai de baixo dela. Força, impulso e velocidade acordam; o resto, não.
- **Gatilho que dispara sem parar.** Parada na borda, tremendo 1 cm, a pessoa entrou 13 vezes em 1 s. Exija um tempo fora antes de valer a saída.
- **Moeda pega duas vezes.** Dois corpos entram no mesmo passo, e apagar o nó só vale no fim do quadro. Marque como usada na mesma linha.
- **Explosão que conta triplo.** A consulta devolve uma resposta por forma, e não por corpo. Guarde quem já levou.
- **Tiro que nasce dentro da parede.** O cano da arma atravessa, e a varredura não conta o que já está encostado na partida. Confira a sobreposição primeiro, ou parta do peito.
- **Raio que não acha nada.** Ele nasce dentro da forma, ou o alvo foi movido por posição neste mesmo quadro e a física ainda o vê no lugar velho.
- **Personagem que não empurra caixa,** e bola de 500 kg que para nele: o corpo de personagem é parede para os dois lados. Empurrar é código.
- **Tropeço em chão liso.** Nas emendas entre blocos, bola e cápsula pulam, e quanto menor o raio, mais alto: 1,5 cm com raio de 50 cm, 3,5 com 30 e 5 com 25 (Jolt, a 6 m/s). A caixa, não. Junte o chão em uma forma só.
- **Tremor.** Procure nesta ordem: dois donos para o mesmo corpo (animação, código e física mexendo na posição), tela sem interpolação, corpo menor que 10 cm, corpo leve embaixo de pesado.

## Skills vizinhas

`fixed-timestep` cuida do passo e da imagem lisa a 144 Hz. `jolt-physics` ajusta o motor. `character-controller` e `vehicle-handling` constroem por cima. `combat-system` usa as mesmas consultas para golpe. `tilemaps` faz a colisão do chão em blocos, e `object-pooling` reaproveita os tiros.
