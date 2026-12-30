# A partida em código: vida, morte, placar

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9, com o sistema de replicação padrão.

## O projeto

Copie `demo/unreal/` inteira para `Source/<SeuJogo>/`. Os arquivos dependem uns dos outros assim:

| Para ter | Arquivos |
|---|---|
| vida, morte e renascer | `RegraDeVida.h`, `VidaEmRede`, `ModoDaPartida`, `PersonagemDaPartida` |
| placar e cronômetro | `JogadorDaPartida`, `QuadroDaPartida`, `Relogio.h` |
| porta e item no chão | `RegrasDoPedido.h`, `ObjetoDeUso.h`, `MaosEmRede`, `PortaNoTempo.h`, `PortaEmRede`, `ItemEmRede` ([porta-e-bolsa.md](porta-e-bolsa.md)) |
| bolsa | `BolsaEmRede`, `ListaDaBolsa.cpp` ([porta-e-bolsa.md](porta-e-bolsa.md)) |
| tiro | `RegrasDoPedido.h`, `ArmaEmRede` ([tiro.md](tiro.md)) |
| salas | `SalaOnline` ([salas-e-fases.md](salas-e-fases.md)). Não copie se for usar só o endereço IP |

Em `Source/<SeuJogo>/<SeuJogo>.Build.cs` (não executado aqui):

```text
PublicDependencyModuleNames.AddRange(new string[] { "Core", "CoreUObject", "Engine", "NetCore" });
// Só com SalaOnline, e com o plugin Online Subsystem ligado no .uproject:
// PublicDependencyModuleNames.AddRange(new string[] { "OnlineSubsystem", "OnlineSubsystemUtils", "CoreOnline" });
```

`NetCore` é o módulo do Fast Array. Sem ele, o código compila e não liga.

Os testes (`*Testes.cpp`) vão para o mesmo módulo e aparecem no *Session Frontend* como `Forja.Rede`.

## A conta da vida

```cpp demo/unreal/RegraDeVida.h#regra-vida
```

## A vida, em um componente

A morte não é outra variável. Se `Vida` e `bMorto` viajassem separados, um cliente poderia tocar a morte com a barra ainda em 20.

```cpp demo/unreal/VidaEmRede.h#vida
```

```cpp demo/unreal/VidaEmRede.cpp#vida-corpo
```

Dano entra por `UGameplayStatics::ApplyDamage` ou `ApplyPointDamage`, chamados **no servidor**. No cliente, eles não fazem nada em um ator replicado.

## O personagem

```cpp demo/unreal/PersonagemDaPartida.h#personagem
```

```cpp demo/unreal/PersonagemDaPartida.cpp#personagem-corpo
```

## As regras: morrer, contar, renascer

```cpp demo/unreal/ModoDaPartida.h#modo
```

```cpp demo/unreal/ModoDaPartida.cpp#modo-corpo
```

A engine escolhe um *Player Start* livre ao acaso. Ponha mais pontos do que jogadores. Para nascer longe dos inimigos, sobrescreva `ChoosePlayerStart_Implementation`.

## O placar e a bolsa, que sobrevivem à morte

```cpp demo/unreal/JogadorDaPartida.h#jogador
```

```cpp demo/unreal/JogadorDaPartida.cpp#jogador-corpo
```

## O cronômetro e o relógio do servidor

```cpp demo/unreal/QuadroDaPartida.h#quadro
```

```cpp demo/unreal/QuadroDaPartida.cpp#quadro-corpo
```

```cpp demo/unreal/Relogio.h#relogio
```

`GetServerWorldTimeSeconds` no cliente fica atrás do servidor em cerca de meio ping. Para porta e cronômetro, isso não se nota. Conhecimento da área: a referência só diz que os dois lados ficam sincronizados.

## No editor

1. Crie um Blueprint filho de `PersonagemDaPartida`, com a malha, um *Physics Asset* e a câmera. Nele, ligue as teclas: atacar chama `Arma → Atirar` a cada quadro (`Triggered`), e usar chama `Maos → Usar` (`Started`). A entrada está em `unreal-character-input`.
2. Crie um filho de `JogadorDaPartida` e, no componente `Bolsa`, escolha em `NoChao` o Blueprint do item.
3. Crie um filho de `ModoDaPartida`, troque *Default Pawn Class* e *Player State Class* pelos dois, preencha `ProximaFase`, e escolha esse modo nos *World Settings* da fase.
4. A barra de vida, no Widget, liga em `AoMudar` e lê `Quanta` ao abrir. O placar lê `PlayerArray`, do *Game State*.

Blueprint é o lugar certo para o que é aparência: som, clarão, barra, malha. O que decide fica em C++, porque um nó *Set* em uma variável replicada, no cliente, não dá erro nenhum.

## Conferir no editor

- *Play* com 3 jogadores e *Play As Client*. `showdebug net` mostra o papel do ator olhado.
- Com o jogo rodando, escolha o personagem no *Outliner* e veja *Role* e *Remote Role* nos detalhes. O menu ao lado do *Play* troca de janela.
- Mate um jogador com `ApplyDamage` de 100, chamado no Blueprint da fase com *Switch Has Authority*. As três janelas mostram a queda.
- Feche a janela de um jogador morto antes de ele renascer. O log do servidor não tem erro.

## Só na Unreal

- **`BeginPlay` do personagem no cliente acontece com o controle ainda nulo.** Para o que depende dele, use `NotifyControllerChanged`. Para o Player State, `OnRep_PlayerState`.
- **Dano dentro de `NetMulticast`.** Roda em todas as máquinas, e só a do servidor conta: parece funcionar até alguém testar com atraso.
- **`Destroy()` no cliente** em ator replicado não apaga nada no servidor. Quem apaga é ele.
- **Construtor com `HasAuthority()`.** Ainda não há papel definido ali. Use `BeginPlay`.
- **Ragdoll não é replicado.** Cada máquina simula o seu, e os corpos param em lugares diferentes. Se o corpo é saqueável, replique uma caixa, e não o corpo.
- **Quem cai e volta perde o placar** com `AGameModeBase`. O `AGameMode` guarda o Player State de quem saiu e o devolve, por `CopyProperties` e `OverrideWith`. Troque os dois juntos: `AGameMode` com `AGameState`.
