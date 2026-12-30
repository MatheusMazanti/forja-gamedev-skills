# Porta, item no chão e bolsa

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unreal 5.9.

O pedido faz sempre o mesmo caminho: a tecla chama `UMaosEmRede::Usar`, no corpo do jogador; o servidor confere e chama `Usar` do objeto. A porta e o item não têm dono, e um RPC de cliente neles seria descartado sem aviso.

## O objeto que se usa

```cpp demo/unreal/ObjetoDeUso.h#objeto
```

```cpp demo/unreal/MaosEmRede.h#maos
```

```cpp demo/unreal/MaosEmRede.cpp#maos-corpo
```

`FCadencia` e `FDistanciaPermitida` estão em `RegrasDoPedido.h`, publicado em [tiro.md](tiro.md). A malha do objeto precisa bloquear o canal *Visibility*, que é o padrão de *BlockAll*.

## A porta que lembra quando mudou

```cpp demo/unreal/PortaNoTempo.h#porta-tempo
```

```cpp demo/unreal/PortaEmRede.h#porta
```

```cpp demo/unreal/PortaEmRede.cpp#porta-corpo
```

Por que não um `bool` e uma animação no `OnRep`: quem entra depois veria a porta abrir sozinha minutos mais tarde. E `HasActorBegunPlay()` não resolve, porque a porta já está na fase do cliente e pode começar antes de a primeira notícia do servidor chegar.

O mesmo desenho serve para ponte, elevador de ida única, planta que cresce e bomba com contagem: guarde quando começou, e calcule o resto.

## O item no chão

```cpp demo/unreal/ItemEmRede.h#item
```

```cpp demo/unreal/ItemEmRede.cpp#item-corpo
```

## A bolsa, em Fast Array

Uma `TArray` comum também replica, e para meia dúzia de itens que quase não mudam ela basta. O Fast Array manda só o item que mudou, e avisa por item. A regra é uma: **toda mudança é marcada**. Por isso `Itens` é privado, e só três funções mexem nele.

```cpp demo/unreal/BolsaEmRede.h#bolsa
```

```cpp demo/unreal/ListaDaBolsa.cpp#lista-corpo
```

```cpp demo/unreal/BolsaEmRede.cpp#bolsa-corpo
```

A bolsa mora no Player State, que tem dono: `ServerLargar` chega. No personagem também funcionaria, e a bolsa morreria com ele.

**Aviso de "+3 flechas":** escreva `void PostReplicatedAdd(const FListaDaBolsa& Lista)` e `PostReplicatedChange` dentro de `FItemDaBolsa`. A engine as chama no cliente, por item. Elas também rodam para a lista inteira quando o jogador entra: ignore a primeira vez, ou ele vê doze avisos.

## Conferir no editor

- Três clientes: um abre a porta, e dois a apertam no meio do caminho. Ela inverte sem pulo, igual nas três telas.
- Entre com o quarto cliente: porta aberta no primeiro quadro em que aparece.
- `net.DormancyValidate 2` no servidor, abrindo portas e pegando itens: nenhum aviso.
- Na bolsa de um, pegue 45 flechas: três casas, 20, 20 e 5. Olhe a bolsa dele em outro cliente: vazia, porque só o dono recebe.
- Pegue o mesmo item com dois jogadores ao mesmo tempo, com 100 ms de atraso.

## Só na Unreal

- **Porta criada durante o jogo com `DORM_Initial` não aparece para ninguém.** Esse valor é só para ator posto na fase.
- **`FlushNetDormancy` depois de mudar** costuma funcionar, menos em Fast Array dormente, em que a mudança se perde. A Epic avisa na página de dormência.
- **Marcar o item que saiu** com `MarkItemDirty` não faz nada: ao tirar, é `MarkArrayDirty`.
- **`TStructOpsTypeTraits` esquecido:** compila, e a lista replica como struct comum, sem os avisos por item.
- **Guardar ponteiro para item da lista** (`FItemDaBolsa*`) entre chamadas: a lista muda de lugar na memória. Guarde a casa.
- **Limite de 2.048 mudanças de uma vez** no Fast Array, no padrão da engine (`net.MaxNumberOfAllowedTArrayChangesPerUpdate`; confira o número na sua versão). Mundo de blocos não cabe nele.
