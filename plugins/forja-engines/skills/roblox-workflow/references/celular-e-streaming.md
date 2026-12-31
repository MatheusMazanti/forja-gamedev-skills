# Celular fraco e streaming

Não executado aqui; confirme na sua versão. A ordem geral de medir está em `performance-triage`; aqui está o que é do Roblox.

## Ajuste antes de construir

Em `Workspace`, no Studio. Script não muda estes campos.

| Campo | Valor | Por quê |
|---|---|---|
| `StreamingEnabled` | ligado (já vem em lugar novo) | o celular carrega só o que está perto |
| `StreamingMinRadius` | 64 | o mínimo garantido; aumentar gasta memória de todos |
| `StreamingTargetRadius` | 1024 | o máximo que carrega; diminua se o mapa é denso |
| `StreamOutBehavior` | `Opportunistic` | descarrega o que ficou longe, e evita a queda por falta de memória |
| `StreamingIntegrityMode` | `PauseOutsideLoadedArea` | pausa, em vez de deixar cair no vazio |
| `ModelStreamingBehavior` | `Improved` | o modelo só chega quando uma peça dele chega |
| `EnableSLIMAvatars` | ligado | avatares longe viram versão leve |

São os valores recomendados na [documentação de streaming](https://github.com/Roblox/creator-docs/blob/main/content/en-us/workspace/streaming/techniques.md), aberta em 30/12/2026.

## O que o streaming quebra no cliente

| Código antigo | Troque por |
|---|---|
| `workspace.Casa.Porta` | etiqueta "Porta", com `CollectionService:GetInstanceAddedSignal` e `GetInstanceRemovedSignal` |
| guardar a peça em uma tabela | o mesmo, tirando da tabela quando ela sai: a peça longe fica sem pai, e não destruída |
| `CharacterAdded` e `personagem.Humanoid` na linha seguinte | `personagem:WaitForChild("Humanoid", 10)` |
| mudar cor ou posição só no cliente e contar com isso depois | refazer quando a peça volta: a mudança local se perde |
| teleportar e pôr o jogador em chão que não carregou | `jogador:RequestStreamAroundAsync(ponto, 5)` antes, no servidor. Sem o segundo número, a espera não tem fim |
| script que precisa do modelo inteiro | `ModelStreamingMode` em `Atomic` |

`Persistent` só para o que tem de existir sempre: um punhado de peças. O servidor vê o mapa inteiro; nada disso vale para ele. Para enxergar o alcance jogando no Studio: `Ctrl+Shift+F3` e depois `Shift+1` até o quarto painel.

## Ordem de ataque

Meça no aparelho, e não no Studio, que roda servidor e cliente juntos. `F9` traz a memória, `Shift+F2` o desenho e `Ctrl+Alt+F6` o MicroProfiler. No celular, o *Developer Console* e o *Performance Stats* ficam no menu do jogo.

1. **Memória.** É o que fecha o jogo em aparelho de 2 GB. Textura grande, malha repetida com IDs diferentes, mapa inteiro carregado. Material do próprio Roblox gasta bem menos que textura sua.
2. **Chamadas de desenho.** Malhas com o mesmo `MeshId` e a mesma textura saem em uma chamada só. Suba a malha uma vez e duplique no Studio: importar o mapa inteiro cria um ID por cópia. A documentação usa de exemplo, em um aparelho de base, ficar abaixo de 1.000 chamadas e 1 milhão de triângulos: ache o limite do seu.
3. **Transparência.** Só 0 ou 1. Folhas e vidros a 0,5 empilhados custam várias vezes o mesmo pixel.
4. **Sombra.** `CastShadow` desligado em peça pequena e em luz que não precisa.
5. **Física.** Ancore o cenário. `CollisionFidelity` em `Box` para peça pequena. Peça só de enfeite fica sem `CanCollide`, `CanTouch` e `CanQuery`.
6. **NPC.** Anime no cliente, desligue estados que ele não usa, crie só perto de alguém e reaproveite (`object-pooling`).
7. **Script.** `dt` acumulado e conta a cada 0,1 s, em vez de todo quadro.
8. **Rede.** Mande a mudança, e não o inventário inteiro. `TweenService` e efeito, só no cliente.

- **Dez minutos no aparelho.** O celular esquenta e baixa a velocidade: o começo não mostra.
- **Servidor também vaza.** Ele fica dias no ar. Memória de `LuaHeap` e `InstanceCount` subindo com o número de jogadores igual é conexão ou tabela esquecida.
- **Depois de publicar,** o painel **Performance** separa quadros, memória e quedas por tipo de aparelho.

Fontes, abertas em 30/12/2026: [streaming](https://github.com/Roblox/creator-docs/blob/main/content/en-us/workspace/streaming/index.md), [projetar para desempenho](https://github.com/Roblox/creator-docs/blob/main/content/en-us/performance-optimization/design.md), [melhorar o desempenho](https://github.com/Roblox/creator-docs/blob/main/content/en-us/performance-optimization/improve.md) e [testar no aparelho](https://github.com/Roblox/creator-docs/blob/main/content/en-us/performance-optimization/test-on-hardware.md).
