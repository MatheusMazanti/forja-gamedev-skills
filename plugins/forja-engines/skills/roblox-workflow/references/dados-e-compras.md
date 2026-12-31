# Dados e compras

O que fala com o Roblox não foi executado aqui; confirme na sua versão. A trava, os recibos e a ordem das gravações foram: `Sessao.luau`, `Perfis.luau` e `Recibos.luau` passaram em `testes/rodar.luau`, com relógio, servidores e falhas simulados, no Luau 0.751, em 30/12/2026.

## O caminho de uma sessão

1. **Entrou:** `Perfis.abrir` pede os dados com `UpdateAsync` e, na mesma chamada, escreve a trava: quem abriu e quando.
2. **Travada por outra sessão?** Espera 5 s e tenta de novo. O comum é o servidor antigo soltar em segundos.
3. **O servidor antigo caiu?** A trava vence em 240 s, e o jogador entra com o último salvamento.
4. **Jogando:** tudo muda na memória. A cada 60 s, grava e renova a trava.
5. **Saiu:** grava e solta a trava na mesma chamada. Se o DataStore falha, insiste até conseguir, enquanto o servidor viver.
6. **Servidor fechando:** `BindToClose` grava todos ao mesmo tempo, e espera quem estava entrando. O Roblox dá 30 s.
7. **Perdeu a trava?** Esse servidor para de gravar e tira o jogador. É melhor que dois servidores brigando pelo mesmo dado.

O que os testes provam: troca rápida de servidor, volta ao mesmo servidor, servidor que cai e volta, gravação que chega mas perde a resposta, DataStore fora do ar na entrada e na saída, desistência na tela de carregar, dado antigo em outro formato e 30 jogadores no fechamento.

**O que ainda se perde:** tudo desde o último salvamento, se o servidor cai, ou se fecha com o DataStore fora do ar. E, em queda de mais de 4 minutos, se a pessoa consegue abrir em outro servidor antes de o antigo gravar, vale o salvamento velho.

**Detalhes que não se veem de fora:**

- **O dono da trava é a entrada, e não o servidor.** Com `JobId`, quem sai e volta ao mesmo servidor passa pela trava e lê o dado antigo.
- **Grave sempre o estado de agora.** Uma nova tentativa que guarda a cópia de um minuto atrás apaga o que veio depois.
- **Trava solta também barra.** Se outro servidor abriu, gravou e soltou, não há trava, e o seu dado é o velho.
- **`BindToClose` espera quem já saiu.** Quem saiu um segundo antes do fechamento ainda está gravando.

| Ajuste | Partida | Mude se |
|---|---|---|
| `Perfis.INTERVALO` | 60 s | o perfil é grande: cada gravação conta inteira nos 4 MB por minuto da chave |
| `Sessao.EXPIRA` | 240 s | sempre maior que 3 × (`INTERVALO` + 16 s): dois salvamentos falham por inteiro, e o terceiro ainda renova a trava |
| `Perfis.ESPERA_MAXIMA` | 280 s | sempre maior que `EXPIRA` |

São pontos de partida nossos. O exemplo da Roblox salva a cada 180 s.

**Jogo que já tem dados gravados.** Esta troca não tem volta simples: `{ Coins = 640 }` vira `{ dados = ..., trava = ... }`. O código velho não acha `Coins`, trata a pessoa como jogador novo e grava zero por cima.

1. Aponte `GetDataStore` e a função `chave`, em `Perfis.luau`, para o nome e a chave que o jogo já usa.
2. Escreva `Sessao.converter`: recebe o valor antigo (`640`, ou `{ Coins = 640 }`) e devolve a tabela nova. O que faltar vem de `novoJogador`.
3. Acrescente em `testes/rodar.luau` um caso com um dado real de cada formato antigo.
4. Deixe pronta uma versão do código velho que saiba ler `registro.dados`. É ela que você publica se precisar voltar, e não a do **Version History**.
5. Logo antes de publicar, tire um *snapshot* de todos os dados, pela API *Snapshot Data Stores* do Open Cloud. Sem ele, a primeira gravação nova apaga a última da mesma hora. É um por dia.
6. Ao publicar, reinicie **todos** os servidores. Um servidor com o código velho não conhece a trava e grava por cima.

**Campo novo em uma atualização** entra sozinho com o valor de `novoJogador`, mas só no primeiro nível. `opcoes.sombra`, dentro de um `opcoes` que já existia, fica `nil` para quem já jogava. Esse, e o campo que muda de sentido, pedem `versao` e migração: `save-system`.

**Outro script grava na mesma chave?** `UpdateAsync` apaga os `UserIds` e os metadados dela quando a função não os devolve. `Perfis.luau` devolve.

**Mostre a espera.** Depois de 10 s na tela de carregar, diga "recuperando seu progresso". Sem isso, a pessoa sai e volta, e a fila recomeça.

## Já perdeu? Devolva

O DataStore guarda versões antigas de cada chave por 30 dias, uma por hora em que houve gravação. Com a pessoa **fora do jogo**, para a sessão aberta não gravar por cima:

- **Um jogador:** no painel, **Configurations > Data stores manager**, abra a chave `Jogador_<UserId>`, escolha a versão de antes do problema, clique em **Compare versions** e em **Revert**.
- **Muitos:** `ListVersionsAsync`, com a hora do problema como data máxima, `GetVersionAsync` e só então grave. Teste com a sua conta. `OrderedDataStore` não tem versões.

[Versões e snapshots](https://github.com/Roblox/creator-docs/blob/main/content/en-us/cloud-services/data-stores/versioning-listing-and-caching.md) e [painel de dados](https://github.com/Roblox/creator-docs/blob/main/content/en-us/cloud-services/data-stores/data-stores-manager.md), abertas em 30/12/2026.

## Quando usar o que já existe

O [ProfileStore](https://github.com/MadStudioRoblox/ProfileStore) (Apache-2.0, aberto em 30/12/2026) é um módulo da comunidade para o mesmo problema, e ainda faz um servidor pedir a trava ao outro, em vez de só esperar. Prefira-o em jogo com troca de itens ou com muita gente: o projeto desta skill foi testado em simulação, e não em jogo publicado. Os recibos continuam por sua conta, com a mesma lógica de `Recibos.luau`. O `DataStore2` é legado: a documentação pede para não usar em jogo novo.

## Limites que derrubam a gravação

| Limite | Valor |
|---|---|
| Por chave | 4.194.304 caracteres; 4 MB gravados e 25 MB lidos por minuto |
| Por servidor, de fábrica | 60 + 40 por jogador, por minuto, para ler e para gravar |
| Do jogo inteiro | ler: 300 + 40 por jogador on-line; gravar: 300 + 20 por jogador on-line, por minuto |
| `UpdateAsync` | gasta dos dois lados |
| Fila | 30 pedidos; o seguinte é descartado, com erro 301 a 306 |
| Nome da chave | 50 caracteres |

- **Uma chave por jogador,** com tudo que precisa mudar junto. Moedas em uma e itens em outra: a queda no meio compra sem pagar.
- **Guarda só o que vira JSON.** Nada de `Instance`, `Vector3`, função ou NaN. Lista com buraco e índice numérico solto voltam diferentes: use texto como chave.
- **Placar geral** é outra chave, em `OrderedDataStore`, escrita a cada poucos minutos. Ela não tem versão nem metadado.

## Exclusão de dados

Um jogador pode pedir que apaguem tudo. O Roblox apaga sozinho se souber onde está: no painel, **Configurations > Data stores manager > RTBF Deletion**, crie um modelo com `Jogador_{UserId}`. Por isso a chave leva o `UserId` em um padrão fixo, e nunca o nome.

## Developer Product

O Roblox chama `ProcessReceipt` quando a compra acaba, quando o jogador compra de novo e quando ele entra. Se responder `NotProcessedYet`, só tenta de novo em um desses momentos: **espere os dados abrirem, em vez de recusar.** Não há limite de tempo para responder.

`Recibos.processar` faz, nesta ordem:

1. O `PurchaseId` já está nos dados? Não entrega de novo.
2. Entrega nos dados. Se a entrega der erro no meio, desfaz.
3. Anota o `PurchaseId` **na mesma tabela** dos dados, para gravar as duas coisas de uma vez.
4. Grava. Só então `PurchaseGranted`.

- **Produto sem entrega** fica pendente, com aviso no console, e entrega quando você publicar a correção. Responder `PurchaseGranted` para o que não conhece perde a compra para sempre.
- **Quem já pagou e ficou sem:** o recibo confirmado não volta. Baixe as vendas em **My Transactions > Sales of Goods > Download Data**: a planilha traz comprador, hora e produto, e atualiza a cada 48 horas. Entregue à mão, nos dados do jogador, com ele fora do jogo, e anote quem já recebeu.
- **Uma só atribuição.** Dois scripts com `ProcessReceipt`: vale o último, e metade dos produtos para de entregar.
- **`PromptProductPurchaseFinished` não prova nada:** serve para fechar a janela.
- **`BindReceiptHandler`** é a forma nova, que separa entregas por produto e atende transferência de Robux. Os tipos do luau-lsp 1.71.0 ainda não a conhecem.
- **A compra também chega de fora.** Produto **Listed** é vendido na página do jogo, e o recibo chega na entrada. O Roblox confere a sua resposta: se achar erro, tira o produto de lá e avisa em **Monetization > Shop**.
- **No Studio a compra é de mentira** e não confere se o produto é seu. Um ID de outro jogo passa ali e falha publicado. Desde 30/05/2026, vender produto de outro jogo está desligado.
- **Preço na tela:** `GetProductInfoAsync`, no cliente. `GetProductInfo` é obsoleto.

## Passe

- **Benefício que dura enquanto tem o passe** (dobro de moedas): pergunte `UserOwnsGamePassAsync` no servidor, em `pcall`, na entrada e depois de `PromptGamePassPurchaseFinished`. Não grave a resposta nos dados.
- **Prêmio que fica** (1.000 moedas ao comprar): confira `GetPassOwnershipAsync(jogador, id).Owned` e anote nos dados que já deu. No teste grátis, `UserOwnsGamePassAsync` diz `true`, e o jogador ficaria com o prêmio.
- **Comprou no site com o jogo aberto?** A resposta demora alguns minutos para mudar.

Fontes, abertas em 30/12/2026: [dados e compras do jogador](https://github.com/Roblox/creator-docs/blob/main/content/en-us/cloud-services/data-stores/player-data-purchasing.md), [limites e erros](https://github.com/Roblox/creator-docs/blob/main/content/en-us/cloud-services/data-stores/error-codes-and-limits.md), [boas práticas](https://github.com/Roblox/creator-docs/blob/main/content/en-us/cloud-services/data-stores/best-practices.md), [exclusão de dados](https://github.com/Roblox/creator-docs/blob/main/content/en-us/cloud-services/data-stores/right-to-be-forgotten.md), [`MarketplaceService`](https://github.com/Roblox/creator-docs/blob/main/content/en-us/reference/engine/classes/MarketplaceService.yaml), [Developer Products](https://github.com/Roblox/creator-docs/blob/main/content/en-us/production/monetization/developer-products.md), [dados de venda](https://github.com/Roblox/creator-docs/blob/main/content/en-us/production/analytics/analytics-dashboard.md) e [passes](https://github.com/Roblox/creator-docs/blob/main/content/en-us/production/monetization/passes.md).
