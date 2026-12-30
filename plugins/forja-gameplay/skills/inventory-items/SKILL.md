---
name: inventory-items
description: Faz a lógica do inventário, com pilhas, itens únicos, equipamento, craft, loja e loot com garantia, sem duplicar nem perder nada. Use quando o item duplica, some com a mochila cheia ou se perde no save, ou quando pedirem "inventário", "mochila", "baú", "drop", "loot", "crafting" ou "equipar item".
metadata:
  forja-origem: complementar
  forja-verificacao: godot, script, unity
---

# Inventory and items

O jogador perdoa mochila feia, e não perdoa espada que sumiu. Quase todo item perdido ou duplicado nasce da mesma coisa: uma operação que parou no meio, tirou de um lado e não pôs do outro. Esta skill faz toda mudança em rascunho e só troca quando a operação inteira deu certo. É a regra por trás da tela, e não a tela.

## Quando usar

- Vai guardar, empilhar, dividir, vestir, usar, fabricar, comprar ou sortear itens.
- Itens duplicam, somem, ou voltam trocados quando o save é carregado.

**Não é esta skill:** desenhar a mochila em grade e levar o item de uma casa a outra com controle, dedo ou mouse (`game-ui`); preço e ritmo de ganho (`economy-progression`); quanto dano a arma dá e com que chance ela cai (`difficulty-balance`); gravar o arquivo sem corromper (`save-system`).

## Peça assim

> Faça o inventário de **[RPG de ação em Godot]** com base na `inventory-items`: mochila de **[20]** vagas, limite de peso, baús, chão e equipamento em **[arma, corpo e 2 anéis]**, tudo com a mesma classe de bolsa. Itens definidos em **[Resource]**, com id fixo. Toda operação acontece inteira ou não acontece, e devolve o motivo da recusa para a tela. Loot com semente por baú e garantia em **[50]**. Prove com 10 mil operações sorteadas, contando itens, moedas e exemplares antes e depois de cada uma. Não faça a tela agora.

## Como fazer

1. **Separe três coisas.** A *definição* é uma só para todas as espadas: nome, ícone, pilha, peso, preço, atributos. A *pilha* é `{ id, n }`. O *exemplar único* é uma pilha de 1 com `uid` e os próprios dados: durabilidade e atributo sorteado. Só vira exemplar o que muda de um para o outro.
2. **Faça de tudo uma bolsa.** Mochila, baú, chão, loja, inimigo morto e o corpo do personagem, com uma vaga por encaixe. Vestir passa a ser mover, e a troca com o que já estava vestido vem de graça.
3. **Mude só dentro de uma transação.** Ela copia as bolsas envolvidas, faz tudo nas cópias e, se nenhum passo foi recusado, troca de uma vez. Dentro dela, tire antes de pôr: a vaga que abre conta. Som, efeito e `await` ficam fora.
4. **Recuse quantidade torta na base.** Só inteiro a partir de 1, e nunca mais do que há na pilha. Tirar −5 cria 5 itens, e o pedido pode vir da rede.
5. **Peso e preço são inteiros,** em gramas e na menor moeda. Limite de peso só recusa o que *aumenta* o peso: quem ficou acima dele por uma atualização ainda precisa conseguir jogar coisas fora.
6. **Refaça os atributos do zero** quando o corpo muda: (base + somas) × (1 + porcentos). Somar ao vestir e subtrair ao tirar acumula erro.
7. **Usar tem três tempos:** serve para algo agora? Gasta. Aplica. Vida cheia não gasta poção. O item guarda o nome do efeito e um número, sem código dentro.
8. **Sorteie com semente.** Um sorteio por baú, feito da semente do mundo com o id do baú: recarregar o save não muda o prêmio, nem o atributo da espada que vem nele. A garantia conta as tentativas secas por tabela, e essa conta vai para o save.
9. **Salve por id, nunca por posição na lista de itens.** Ao carregar, item renomeado usa um apelido. O que saiu do jogo, a pilha que diminuiu e a mochila que encolheu geram uma sobra, que fica no save e tenta voltar a cada carga. Só a segunda cópia do mesmo exemplar é descartada, com aviso no log. Nada some calado.
10. **Em rede, o servidor faz.** O cliente manda a intenção: número do pedido, de onde, para onde, quantos e *qual item ele viu ali*. O servidor confere alcance e item, faz uma vez só, mesmo que o pedido chegue de novo, e mostra o resultado a todos que veem aquela bolsa.

O que acontece ao soltar um item, igual nas três engines:

| Solta em | Acontece |
|---|---|
| vaga vazia | vai a quantidade pedida; a metade que fica é a divisão |
| pilha do mesmo item | completa até o limite, e o resto fica onde estava |
| outro item | troca, se foi a pilha inteira; meia pilha é recusada |
| encaixe do corpo | só entra o tipo certo |

Cada recusa tem um motivo, para a tela explicar por que o ícone voltou: `cheia`, `pesada`, `falta`, `moedas`, `quantidade`, `ocupada`, `encaixe`, `sem-efeito`, `sem-preco`, `escolha` (o item é único, e a pessoa precisa dizer qual), `item` (o id não está no catálogo), e na rede `alcance` e `mudou`.

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado, com servidor e dois clientes por ENet |
| Navegador ou servidor em Node | [references/web.md](references/web.md) | executado |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |

## Confira os dados

O catálogo cresce, e o erro passa a estar nele. [scripts/inventario.mjs](scripts/inventario.mjs) lê itens, receitas e tabelas em JSON e sai com código 1 se achar defeito:

```bash
node scripts/inventario.mjs --exemplo > itens.json   # o formato, com um item de cada tipo
node scripts/inventario.mjs itens.json
```

Ele acusa id que não existe, item único com pilha maior que 1, peso quebrado, garantia que não está na tabela, receita que imprime dinheiro, sozinha ou em sequência (tábua que vira caixa que vende por mais do que a madeira custou), e círculo que multiplica item: dez pepitas, uma barra, onze pepitas. E mostra a chance de verdade de cada garantia e as receitas que gastam item único. De cada item, lê `pilha`, `peso`, `preco`, `encaixe`, `unico` e `sobra`.

No Godot e na Unity, exporte esses campos para o mesmo formato e rode no CI.

## Valores de partida

Pontos de partida, para ajustar jogando:

| | Valor |
|---|---|
| Vagas da mochila | 20 a 40 |
| Pilha | material 99, consumível 10 a 20, equipamento 1 |
| Vender | metade do preço, arredondada para baixo **por unidade** |
| Garantia | na tentativa de número 1 ÷ chance: 2% pede 50 |

A garantia muda a chance: com probabilidade `p` e garantia na tentativa `N`, o item sai em `p ÷ (1 − (1 − p)^N)` das vezes. Com 2% e 50, são 3,1%, medidos em 200 mil sorteios. Sem garantia, 36% das pessoas abrem 50 baús e não veem o item.

## Verifique

- Sorteie 10 mil operações no seu jogo, com quantidades e vagas inválidas no meio, e conte itens, moedas e `uid` de todas as bolsas antes e depois. A diferença é a que a operação promete, e zero quando ela recusa.
- Com a mochila cheia, use a poção que devolve garrafa, vista, fabrique, compre e abra um baú. Nada some.
- Solte um item na própria vaga, e troque algo consigo mesmo.
- Abra um baú, recarregue o save e abra de novo: vem o mesmo item.
- Tire um item do catálogo, mude o limite da pilha e carregue um save antigo.
- Em rede, mande o mesmo pedido duas vezes, dois jogadores no mesmo item ao mesmo tempo, e um pedido de mover da loja para a mochila: ele volta com `alcance`.
- `node scripts/inventario.mjs --teste` faz isso na versão web, com 30 mil operações.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs inventory-items`, `node bancada/godot.mjs inventory-items` e `node bancada/csharp.mjs inventory-items`.

## Armadilhas

- **A mesma bolsa nos dois lados.** Com dois rascunhos da mesma mochila, o segundo apaga o que o primeiro fez, e soltar um item na própria vaga duplica ou some. A transação usa um rascunho por bolsa.
- **Mochila e baú em saves separados.** Guarde a espada no baú, grave só o baú e feche o jogo: há duas espadas. O que troca itens entre si é gravado junto.
- **Durabilidade gravada na definição.** Todas as espadas gastam juntas, porque a engine carrega um objeto só.
- **Vaga da tela, e não da bolsa.** Com filtro ou ordem na tela, o terceiro ícone não é a vaga 3. Mande sempre a vaga de verdade.
- **Barra de atalho que guarda a vaga.** Arrumar a mochila troca o que o botão usa. Guarde o `uid`, ou o id, e procure a vaga na hora.
- **Craft que come a espada encantada.** Tirar por id nunca leva exemplar único. A recusa é `escolha`: a tela pergunta qual, e o `uid` dele vai na lista `uids` de fabricar e de premiar. Item de missão, como a espada do pai de alguém, fica mais simples com id só dele e sem `unico`.
- **Loja aberta para mover.** Mover não cobra. No servidor, quem *vê* a loja não *mexe* nela: são duas perguntas, e a compra é outro pedido, que chama comprar.
- **Craft de um bilhão.** Sem teto na quantidade, o servidor trava criando itens, e em `int` de 32 bits a conta dá a volta e cobra 4 madeiras.
- **Vender arredondando para cima** rende mais de um em um do que tudo junto.
- **Item de missão vendido ou jogado fora.** Preço 0 já bloqueia a venda; para o resto, marque a definição e recuse na mesma camada, e não só na tela.

## Skills vizinhas

`game-ui` desenha a grade e leva o item de uma casa a outra. `save-system` grava o que `salvar()` devolve. `economy-progression` dá os preços e `difficulty-balance`, a força. `dialogue-quests` cobra e paga missões com a mesma transação. `multiplayer-netcode` e `unity-netcode` levam o pedido até o servidor.
