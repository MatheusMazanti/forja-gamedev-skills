# Testar com várias pessoas, regras para menores e publicar

Não executado aqui; confirme na sua versão. As regras da Roblox mudaram muito em 2026: abra a página ligada antes de decidir. Isto não é orientação jurídica, e a lei do Brasil está em `age-rating-compliance`.

## Vários jogadores no Studio

1. No menu ao lado de **Play**, escolha **Server & Clients**, com 2 clientes (vai até 8), e aperte `F7`. Abre uma janela para o servidor e uma por jogador.
2. Em **Studio Settings > Network**, ponha de 50 a 150 ms em cada direção. A maioria joga com 100 a 300 ms.
3. Faça os roteiros abaixo. No *Output*, azul é cliente e verde é servidor.

| Roteiro | O que precisa acontecer |
|---|---|
| os dois pegam a mesma moeda no mesmo instante | só um ganha |
| um compra, abre baú ou troca, e o outro olha | os dois veem o mesmo estado |
| um sai no meio da troca ou da compra | nada duplica nem some |
| um entra no meio da partida | vê o estado atual, e não o do começo |
| um morre com a loja aberta | a tela não fica presa. `ScreenGui` recria tudo ao renascer, salvo com `ResetOnSpawn` desligado |

**Sem clicar:** `StudioTestService:ExecuteMultiplayerTestAsync(2, "args")` só roda em plugin. O script do servidor lê `GetTestArgs()` e termina com `EndTest(resultado)`; o do cliente pode chamar `LeaveTest()`, que testa a saída.

**O que o Studio não mostra:** memória de celular, DataStore de verdade (o projeto usa o falso ali) e recibo que chega de fora. Isso se testa no **jogo de teste publicado**, com DataStore próprio. **File > Invite early testers** chama até 10 amigos.

Fontes, abertas em 30/12/2026: [modos de teste](https://github.com/Roblox/creator-docs/blob/main/content/en-us/studio/testing-modes.md), [`StudioTestService`](https://github.com/Roblox/creator-docs/blob/main/content/en-us/reference/engine/classes/StudioTestService.yaml) e [cliente e servidor](https://github.com/Roblox/creator-docs/blob/main/content/en-us/projects/client-server.md).

## Quem pode ver o jogo

| Conta | Idade | Vê |
|---|---|---|
| Roblox Kids | 5 a 8 | jogo com nota *Minimal* ou *Mild*, já aprovado na avaliação |
| Roblox Select | 9 a 15, ou quem não conferiu a idade | até *Moderate*, já aprovado na avaliação |
| Roblox | 16 ou mais, com idade conferida | tudo, menos o restrito a 18 |

**Para abrir a maiores de 16:** conta com pelo menos 2 dias, idade conferida por rosto ou documento, e a primeira pergunta do questionário. Todo jogo novo começa aqui.

**Para chegar aos menores de 16,** também:

- identidade verificada (documento, se você tem 18 anos ou mais) e verificação em duas etapas;
- assinatura Plus ou Premium por 2 meses seguidos, **ou** taxa de 1.000 Robux por jogo, devolvida se o jogo não for punido (as duas páginas oficiais divergem sobre quando);
- questionário inteiro, com nota até *Moderate*;
- avaliação: 100 partidas de jogadores "engajados" em 60 dias, todos de 16 anos ou mais. A revisão rápida custa 50.000 Robux.

**Atualizar também conta como publicar:** as exigências valem a cada versão. Marque a data de lançamento contando a avaliação, que depende de ter jogadores antes.

O questionário também gera a nota do IARC e, no Brasil, a da ClassInd. Resposta errada derruba o jogo e a conta. Se o jogo muda, responda de novo.

Fontes, abertas em 30/12/2026: [Kids e Select](https://github.com/Roblox/creator-docs/blob/main/content/en-us/production/publishing/kids-and-select.md), [publicar](https://github.com/Roblox/creator-docs/blob/main/content/en-us/production/publishing/publish-games-and-places.md) e [notas de conteúdo](https://github.com/Roblox/creator-docs/blob/main/content/en-us/production/promotion/content-ratings.md).

## Item aleatório pago

Vale para Robux e para moeda do jogo **que se compra com Robux**: roleta, ovo, baú, melhoria que pode falhar, poção de sorte e até o botão pago de trocar os itens da loja.

1. **Pergunte por jogador, no servidor:** `PolicyService:GetPolicyInfoForPlayerAsync(jogador)`, em `pcall`. Se `ArePaidRandomItemsRestricted` for `true`, **ou se a chamada falhar**, ele não pode usar. Ofereça a venda direta, um caminho grátis, ou esconda.
2. **Mostre a chance de cada resultado antes da compra,** em porcentagem, somando 100%. Se não couber, um botão escrito "Detalhes": o símbolo (i) sozinho não basta.
3. **Chance que muda, número que muda:** item já ganho, poção de sorte e garantia depois de N tentativas atualizam a tabela na tela.
4. **Troca entre jogadores** de item pago só se `IsPaidItemTradingAllowed` for `true` nos dois.
5. **Nada de prêmio aleatório por ver anúncio.**
6. **Sorteie no servidor.** A chance mostrada e a usada saem da mesma tabela, em `ReplicatedStorage`.

```luau
local function podeSortear(jogador: Player): boolean
	local certo, regras = pcall(PolicyService.GetPolicyInfoForPlayerAsync, PolicyService, jogador)
	return certo and regras.ArePaidRandomItemsRestricted == false -- na dúvida, não
end
```

Cumprir a regra da Roblox não prova que você cumpre a lei do país. No Brasil, sorteio pago em jogo com menores é assunto de advogado: `age-rating-compliance` traz o que se sabe. A saída mais barata é vender o item direto.

[Política de itens aleatórios](https://github.com/Roblox/creator-docs/blob/main/content/en-us/production/monetization/paid-random-items.md), aberta em 30/12/2026.

## Texto e conversa

- **Conversa em menos de 60 segundos só por `TextChatService`.** Rádio, mensagem direta e placa que se edita toda hora contam. Fora dele, o Roblox pode tirar o jogo do ar.
- **Texto que outros veem** (nome de bicho, placa): `TextService:FilterStringAsync` no servidor, no máximo uma mudança por minuto, e nada na tela se o filtro falhar.
- **Frase pronta** passa a exigir o *Quick Words* até maio de 2027.

[Regras de conversa](https://github.com/Roblox/creator-docs/blob/main/content/en-us/chat/guidelines.md), aberta em 30/12/2026.

## No dia

1. `conferir_roblox.py`, testes e tipos sem erro. IDs de produto e de passe conferidos no painel: são deste jogo?
2. Publique no jogo de teste, entre por um celular, compre, saia e entre.
3. **File > Publish** no jogo de verdade, ou a API, em [studio-e-arquivos.md](studio-e-arquivos.md).
4. **Reinicie os servidores antigos:** painel, **Configurations > Server management > Restart Servers**, com **Restart only servers with outdated versions** e um atraso. Publicar não troca quem já está jogando, e duas versões gravam no mesmo DataStore.
5. Primeira hora: *Error Report*, *Performance* e uma compra sua. Deu errado? **Version History** volta o lugar, e não volta os dados: por isso o formato só ganha campo, sem trocar o sentido dos antigos. **Exceção:** a versão em que você adota este projeto em um jogo com dados. Ela troca o formato, e voltar o lugar zera quem entrar. Veja antes [dados-e-compras.md](dados-e-compras.md).

[Atualizar o jogo](https://github.com/Roblox/creator-docs/blob/main/content/en-us/projects/update-games.md), aberta em 30/12/2026.
