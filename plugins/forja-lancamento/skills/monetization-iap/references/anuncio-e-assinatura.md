# Anúncio com prêmio, assinatura e passe

**Prova:** as regras da Apple e o ciclo da assinatura foram lidos nas páginas oficiais, abertas em 30/12/2026. **(busca)** marca a política da Google, vista só no resultado da busca no mesmo dia. Os números são ponto de partida da área: ajuste medindo. O SDK de anúncio não foi executado aqui; confirme na sua versão.

## Anúncio com prêmio

O único formato que a pessoa pede. Funciona quando o prêmio é um empurrão, e estraga quando vira pedágio.

| Ofereça | Não ofereça |
|---|---|
| depois da derrota: continuar uma vez | no meio da ação, ou antes da primeira vitória |
| no fim da fase: dobrar o que a pessoa **já** ganhou | para devolver o que o jogo tirou de propósito |
| na loja: a primeira unidade do dia de um item barato | item que só se consegue assim |
| dica no quebra-cabeça, depois de 60 s parada | vantagem contra outra pessoa em partida com ranking |

**Valores de partida:** a primeira oferta só depois de 10 minutos de jogo; até 1 por partida e 5 por dia; prêmio igual ao de 2 a 4 minutos jogando (`economy-progression` diz quanto é isso). Se o prêmio passa disso, ver anúncio vira o jeito certo de jogar, e a compra perde o sentido.

**O que a tela precisa ter:** o prêmio exato, "ver anúncio" escrito, e um "não, obrigado" do mesmo tamanho. A [política do AdMob](https://support.google.com/admob/answer/7313578) (busca) exige o pedido claro da pessoa antes de cada anúncio, a descrição certa do prêmio e a entrega dele no fim, e não aceita prêmio que vire dinheiro ou passe para outra pessoa.

**Na ordem:**

1. Carregue antes de mostrar o botão. Sem anúncio carregado, **o botão não aparece**: botão que falha é pior que nenhum.
2. Pause o jogo e o som. Volte com 1 s de preparo antes da ação.
3. Dê o prêmio no evento de **prêmio** do SDK, e não no de "fechou". São dois eventos, e a ordem entre eles varia.
4. Anúncio que fechou por erro: dê o prêmio se o evento veio; se não veio, diga "o anúncio não terminou" e deixe tentar.
5. Prêmio que vale em ranking ou troca: confira no servidor. O AdMob chama o seu endereço com [`transaction_id` e assinatura](https://developers.google.com/admob/android/ssv) (busca). É outro aviso que pode repetir: `livro.premiar(conta, 'gemas', 10, 'admob:' + transaction_id)`, de [scripts/compras.mjs](../scripts/compras.mjs), paga uma vez só.

**"Tirar os anúncios" tira os que interrompem.** O com prêmio fica, porque é um benefício. Escreva isso no produto, ou a pessoa pede o dinheiro de volta.

**Interstitial**, se usar: só entre fases, nunca nos primeiros 10 minutos, com 3 minutos entre um e outro (ponto de partida). A Apple exige [botão de fechar visível, anúncio identificado e um jeito de denunciar](https://developer.apple.com/app-store/review/guidelines/) (2.5.18).

### Consentimento e menores

- **Antes de iniciar o SDK, e não antes do primeiro anúncio.** Muito SDK coleta ao iniciar.
- No iPhone, o pedido de rastreio (ATT) só existe se há rastreio, e o prêmio não pode depender do "sim". Os detalhes estão em `mobile-release`.
- Na Europa, use a plataforma de consentimento da rede. Recusar precisa ser tão fácil quanto aceitar.
- **Idade desconhecida é menor de idade:** sem personalização. Ligue a marca de criança do SDK antes de iniciar.
- No Google Play, criança só pode ver anúncio de [SDK da lista própria](https://support.google.com/googleplay/android-developer/answer/12918983), inclusive na mediação (busca). Na categoria Kids da Apple, quase nenhum. Jogo infantil: venda uma vez e não ponha anúncio.
- No painel da rede, bloqueie aposta, namoro, bebida e dinheiro fácil, e ponha o teto na nota do jogo. A lei brasileira está em `age-rating-compliance`.

## Assinatura

Só quando algo novo chega todo mês. A Apple [pede valor contínuo e período de pelo menos 7 dias](https://developer.apple.com/app-store/review/guidelines/) (3.1.2). Quem assina um jogo parado cancela no segundo mês e avalia mal.

| Situação | Vale? | O que mostrar |
|---|---|---|
| ativa | sim | "renova em 12/02" |
| **cancelada, dentro do período pago** | **sim** | "vale até 12/02" |
| em carência (*grace period*): o cartão falhou, e a loja tenta de novo | sim | "atualize o pagamento", com o link da loja |
| suspensa (*account hold*), pausada, vencida | não | "assine de novo"; o que a pessoa ganhou continua dela |
| reembolsada | não, na hora | nada de acusação |

Lido no [ciclo da Google](https://developer.android.com/google/play/billing/lifecycle/subscriptions), com nomes próprios na Apple. `daGoogleAssinatura` e `daApple`, em [scripts/lojas.mjs](../scripts/lojas.mjs), já traduzem.

- **Confirme a primeira compra.** A renovação [não precisa](https://developer.android.com/google/play/billing/lifecycle/subscriptions) na Google.
- **Trocar de plano cria outro token**, com `linkedPurchaseToken` apontando para o velho. Sem ligar os dois, a pessoa fica com duas assinaturas, ou a compra nova fica sem dono.
- **Cancelar em dois toques:** `open_subscriptions_page()` no Godot, a página de assinaturas da loja nas outras. Quem não acha onde cancelar pede estorno.
- **Item permanente dado pela assinatura:** diga na tela se ele fica depois que ela acaba. Tirar decoração já colocada na casa do jogador é a reclamação mais comum.
- Quem já tinha comprado o jogo inteiro continua com ele quando você passa para assinatura. É regra da Apple (3.1.2(a)).

## Passe de temporada

- É um produto avulso com data para acabar, e não uma assinatura: a pessoa decide de novo a cada temporada.
- **Dê para terminar jogando pouco:** some as missões e confira que 30 a 40 minutos por dia, em 5 dias da semana, fecham o passe com 2 semanas de folga (ponto de partida).
- Quem compra no fim recebe na hora tudo o que já desbloqueou. Mostre antes o que vem.
- Item exclusivo que nunca volta vende hoje e envenena a comunidade depois. Prefira "volta em um ano".
- Na Apple, **moeda comprada não vence**, nem com a temporada.
- Para menor de idade, contagem regressiva e perda por não entrar no dia são problema de lei no Brasil: `age-rating-compliance`.
