# Tiro pedido por RPC e validado no servidor

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

Quem atira vê o clarão na hora. O servidor confere o pedido, traça de novo, aplica o dano e avisa os outros. O cliente nunca diz em quem acertou.

## As regras

```cpp demo/unreal/RegrasDoPedido.h#regras
```

Cada número tem um motivo:

- **Folga de 0,15 s:** a rede entrega dois tiros juntos. `if (Agora - Ultimo < Intervalo) return;`, que é o que todo tutorial faz, recusou 212 de 600 tiros honestos no teste. A folga não acumula: depois de um minuto parado, a rajada rende 2.
- **Origem:** o corpo no servidor está atrasado de meio ping, e mais quando um pacote se perde. Por isso a distância cresce com a velocidade que o **servidor** conhece.
- **Ângulo de 60 graus:** a mira também chega atrasada. Aperte para 30 e quem vira rápido com o mouse perde tiro. O teste só impede atirar para trás: contra mira automática, ele não faz nada.

## A arma

```cpp demo/unreal/ArmaEmRede.h#arma
```

```cpp demo/unreal/ArmaEmRede.cpp#arma-corpo
```

`AoDisparar` é o evento da aparência: no Blueprint, toque o som, o clarão e o rastro de `De` até `Ate`. A bala que a tela mostra pode atravessar alguém que o servidor não acertou. Marque o acerto (som, número de dano) quando `AoMudar` da vida do alvo chegar, e não quando a tela achar que acertou.

## Alvo que corre

Com 100 ms de ping, um alvo a 6 m/s está 60 cm à frente do que o atirador vê: o tiro certeiro erra. `Viu` já vai no RPC para isso. Copie `LinhaDoTempo.h`, `TiroNoPassado.h` e `HistoricoDoCorpo` da skill `multiplayer-netcode`, ponha um `UHistoricoDoCorpo` em cada personagem, e troque o corpo de `Acertar` em `ArmaEmRede.cpp`, com `#include "HistoricoDoCorpo.h"` no alto (não executado aqui):

```cpp
FHitResult UArmaEmRede::Acertar(const FVector& De, const FVector& Ate, double Viu) const { return UHistoricoDoCorpo::Acertado(GetWorld(), De, Ate, Viu, GetOwner()); }
```

## Outras armas

| Arma | O que muda |
|---|---|
| Espingarda | mande um RPC só, com a semente do sorteio. Os dois lados sorteiam os mesmos chumbos com `FRandomStream` |
| Projétil lento | no servidor, crie um ator replicado, em vez de traçar. Na tela de quem atira, mostre um falso até o verdadeiro chegar |
| Golpe corpo a corpo | o mesmo pedido, com alcance curto. No servidor, uma esfera na frente do corpo. Os tempos do golpe estão em `combat-system` |
| Metralhadora de 20 tiros por segundo | comece e pare por RPC, e deixe o servidor atirar no tempo dele |
| Inimigo | já está no servidor: chame o traço direto, sem RPC |

## Conferir no editor

- Como cliente, com 100 ms: o clarão sai no quadro do aperto, e a vida do alvo cai uns 100 ms depois.
- Segure o botão por 10 s: 100 tiros, a 30 e a 144 quadros (`t.MaxFPS`).
- Encoste em uma parede fina e atire: quem está do outro lado não leva.
- Com 500 ms e 10% de perda, ninguém cai da partida. Se cair, há um `_Validate` recusando o que não devia.

## Só na Unreal

- **`_Validate` que confere cadência ou distância** desconecta quem tem ping ruim. Está em muito tutorial.
- **`GetControlRotation()` do corpo de outro jogador, em um cliente,** não é a mira dele: use `GetBaseAimRotation()`. No servidor, os dois servem.
- **`NetMulticast` `Unreliable` tem limite de 2 por ator a cada atualização** (`net.MaxRPCPerNetUpdate`). Arma muito rápida perde clarões nas telas dos outros. Replique um contador de disparos, em vez de mandar um RPC por bala.
- **`Balas` na tela de quem atira chega atrasada,** e ele pode ver um clarão a mais no fim do pente. Mostre na tela um contador seu e corrija quando o do servidor chegar.
- **`FVector_NetQuantize` arredonda para 1 cm** e só vai até 10 km da origem. `FVector_NetQuantize10` guarda uma casa a mais.
