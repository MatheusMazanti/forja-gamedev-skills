# Rede cheia: relevância, dormência, frequência e Iris

**Prova:** não executado aqui; confirme na sua versão. Lido na documentação da 5.9, aberta em 30/12/2026, com os links no fim. O que é prática da área está dito.

Meça antes de mexer. Um jogo de 4 a 16 jogadores raramente precisa de mais do que dormência e uma lista de quem é sempre relevante.

## Medir

| Ferramenta | Como |
|---|---|
| **Networking Insights** | abra o Unreal Insights, e o jogo com `-trace=net -NetTrace=1 -tracehost=localhost`. Mostra cada pacote e quantos bits cada variável gastou |
| `stat net` | no jogo, bytes por segundo, ping e perda (conhecimento) |
| **Network Profiler** | `netprofile` liga e desliga a gravação; o arquivo sai em `Saved/Profiling` e abre em `Engine/Binaries/DotNET/NetworkProfiler.exe`. A Epic já o chama de ferramenta legada |
| `net.DebugDraw 1` | desenha dormência e relevância na tela |

Rode os clientes fora do processo do editor (*Run Under One Process* desligado): com ele ligado, todos andam na taxa de quadros do editor, e não a 30 por segundo do servidor.

## Os quatro botões, na ordem em que valem a pena

1. **Dormência.** Porta, baú, item, árvore cortada: quase nunca mudam, e mesmo assim o servidor compara as variáveis deles o tempo todo. `NetDormancy = DORM_Initial` no que está na fase, `DORM_DormantAll` no que nasce durante o jogo, e `FlushNetDormancy()` **antes** de cada mudança. É a que a Epic chama de uma das otimizações de maior efeito. Peão e projétil não ganham nada.
2. **Relevância.** O que está longe não viaja, e o ator criado durante o jogo é **destruído** no cliente que se afasta, e recriado na volta. De fábrica, a distância é de 150 m (conhecimento). `SetNetCullDistanceSquared(FMath::Square(5000.f))` no construtor muda para 50 m. `bAlwaysRelevant` só para o que todos veem sempre: objetivo, chefe. `bOnlyRelevantToOwner` para o que é de um só.
3. **Frequência.** `SetNetUpdateFrequency` diz quantas vezes por segundo o ator é conferido. Personagem de jogador, o padrão. Inimigo distante, 10 a 20. Coisa que muda pouco, 1 ou 2 com `ForceNetUpdate()` na mudança. O servidor nunca passa da própria taxa: 30 por segundo no dedicado.
4. **Prioridade.** `NetPriority` só importa com a banda cheia. O padrão é 1 para ator e 3 para peão. Só a proporção conta: dobrar todas não muda nada.

Depois disso, o tamanho: `FVector_NetQuantize` no lugar de `FVector`, `uint8` no lugar de `int32`, condição (`COND_OwnerOnly`, `COND_SkipOwner`, `COND_InitialOnly`) em cada variável.

**Push Model:** em vez de o servidor comparar as variáveis, o código avisa que mudou. Pede `bWithPushModel = true;` em cada `Target.cs` de jogo e de servidor, `net.IsPushModelEnabled=1`, `DOREPLIFETIME_WITH_PARAMS_FAST` com `bIsPushBased`, e `MARK_PROPERTY_DIRTY_FROM_NAME` em cada mudança. Vale com milhares de atores acordados. Só o editor já vem compilado com ele: sem a linha do `Target.cs`, o jogo empacotado continua comparando tudo, sem avisar. Digite `net.IsPushModelEnabled` no console do pacote: se ele não conhecer o nome, ou devolver 0, não está valendo. Com a engine do *Launcher*, o build pode recusar a linha: aí só com a engine compilada (relato de quem usa). Esquecer a marca é o mesmo defeito do Fast Array, em todas as variáveis.

## Iris

É o sistema de replicação novo, feito para 100 jogadores por servidor em mundos grandes. Na 5.9, **a página ainda diz Experimental**: a engine já vem compilada com ele, e o padrão continua sendo o sistema antigo. Comece no antigo. O código desta skill serve nos dois: variável, RPC, dormência e Fast Array são iguais.

Para experimentar:

1. No `.uproject`, em *Plugins*: `{ "Name": "Iris", "Enabled": true }`.
2. No `Build.cs` do módulo: `SetupIrisSupport(Target);`
3. No `Target.cs`: `bUseIris = true;`
4. Em `Config/DefaultEngine.ini`:

```text
[SystemSettings]
net.SubObjects.DefaultUseSubObjectReplicationList=1
net.Iris.UseIrisReplication=1
```

5. Compare os dois na mesma partida: `-UseIrisReplication=0` ou `=1` na linha de comando.

| Muda no Iris | O que fazer |
|---|---|
| Relevância | vira **filtro**: sobrescrever `IsNetRelevantFor` não adianta |
| Prioridade | vira **priorizador** próprio |
| `ReplicateSubobjects` | registre com `AddReplicatedSubObject` e ligue `bReplicateUsingRegisteredSubObjectList` |
| `USTRUCT` com `NetSerialize` própria | precisa de um serializador do Iris, ou o log avisa |
| *Replication Graph* | não funciona junto. É um ou outro |

## Muita gente sem Iris

O plugin *Replication Graph* separa os atores por região e serve a dezenas de jogadores com milhares de atores. É de antes do Iris e está em jogos lançados (conhecimento). Projeto novo que vai precisar disso deve comparar os dois cedo.

Multidão de personagens: a 5.9 trouxe o plugin *Mass Characters*, em que só os mais importantes para cada cliente viajam como peão inteiro.

## Armadilhas

- **Escrever em `NetUpdateFrequency` direto:** a referência da 5.9 o mostra com acesso privado. Use `SetNetUpdateFrequency`.
- **Trocar a dormência toda hora** custa mais do que ficar acordado.
- **Ator dormente não é conferido por distância:** quem se afasta continua com ele na memória.
- **Projétil replicado a 100 por segundo.** Mande a origem, a direção e a hora, e deixe cada máquina voar o seu.

Páginas: [dormência](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-network-dormancy-in-unreal-engine), [relevância](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-relevancy-in-unreal-engine), [prioridade](https://dev.epicgames.com/documentation/en-us/unreal-engine/actor-priority-in-unreal-engine), [comandos de rede](https://dev.epicgames.com/documentation/en-us/unreal-engine/console-commands-for-network-debugging-in-unreal-engine), [Iris](https://dev.epicgames.com/documentation/en-us/unreal-engine/introduction-to-iris-in-unreal-engine), [migrar para o Iris](https://dev.epicgames.com/documentation/en-us/unreal-engine/migrate-to-iris-in-unreal-engine), [Networking Insights](https://dev.epicgames.com/documentation/en-us/unreal-engine/networking-insights-in-unreal-engine), [Network Profiler](https://dev.epicgames.com/documentation/en-us/unreal-engine/using-the-network-profiler-in-unreal-engine), [testar e depurar](https://dev.epicgames.com/documentation/en-us/unreal-engine/testing-and-debugging-networked-games-in-unreal-engine), [opções do `Target.cs`](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-build-tool-target-reference) e [notas da 5.9](https://dev.epicgames.com/documentation/en-us/unreal-engine/unreal-engine-5-9-release-notes), abertas em 30/12/2026.
