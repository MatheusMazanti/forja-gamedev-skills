# Cada loja: versão, teste, comissão, preço e recusa

**Prova:** páginas oficiais da Google, da Apple e da Steam, abertas em 30/12/2026, com link em cada linha. **(busca)** marca o que veio só do resultado da busca no mesmo dia, porque `support.google.com` e `itch.io` não abriram na rede em que esta skill foi escrita. O resto é prática da área. Nenhuma compra de verdade foi feita, e os menus e plugins são de leitura (não executado aqui; confirme na sua versão).

## Versão da biblioteca

**Google Play.** App novo e atualização precisam da Play Billing Library **8 ou mais nova**. A 7 deixou de servir em 31/08/2026, e a extensão dela acabou em 01/11/2026. A 8 serve até 31/08/2027, e a atual é a 9.2.1, de 08/12/2026 ([prazos](https://developer.android.com/google/play/billing/deprecation-faq) e [versões](https://developer.android.com/google/play/billing/release-notes), abertas em 30/12/2026). Quem decide isso é o plugin da engine:

| Ponte | Biblioteca que ela traz | Entra hoje? |
|---|---|---|
| Godot, [godot-google-play-billing](https://github.com/godot-sdk-integrations/godot-google-play-billing) 3.3.0 | 9.1.0 | sim |
| a mesma, 3.0 a 3.2 | 8.0 a 8.3 | sim, até 31/08/2027 |
| a mesma, 2.0 ou mais velha | 7.1.1 ou menos | **não** |
| [Unity IAP](https://docs.unity3d.com/Packages/com.unity.purchasing@5.6/changelog/CHANGELOG.html) 5.4 ou mais nova | 9.0.0 | sim |
| Unity IAP 4.14, 4.15 e 5.0 a 5.3 | 8.0 a 8.3 | sim, até 31/08/2027 |
| Unity IAP 4.13 ou mais velha | 7.1.1 ou menos | **não** |
| Capacitor: `capacitor-plugin-cdv-purchase` 13.20.1 | 9.0.0 | sim |
| Capacitor: `@capgo/native-purchases` 9.0.2 | 9.1.0 | sim |

Lido no código ou na lista de mudanças de cada pacote, em 30/12/2026. O "plugin da Google para Unity" (`GooglePlayPlugins`) é outro, e a página dele ainda ensina a API antiga: use o Unity IAP.

**App Store.** Use StoreKit 2, do iOS 15 em diante. A API antiga, com `SKPaymentQueue`, está [obsoleta desde o iOS 18](https://developer.apple.com/documentation/storekit/skpaymentqueue) (aberta em 30/12/2026).

## Testar sem pagar

| Onde | Como | O que só dá para ver aqui |
|---|---|---|
| No computador | a loja falsa desta skill, o *Fake Store* da Unity | resposta perdida, aviso repetido, servidor caindo |
| Google, com conta de teste (*license tester*) | cartões que [aprovam, recusam, aprovam ou recusam minutos depois, e aprovam e estornam](https://developer.android.com/google/play/billing/test/one-time) | pendente e estorno. A compra que você não confirmou volta em **3 minutos**, e não em 3 dias |
| Google, *Play Billing Lab* | troca o país, acelera a assinatura e [simula código de erro](https://developer.android.com/google/play/billing/test-response-codes) | preço de outro país, cartão recusado na renovação |
| Apple, no Xcode | arquivo `.storekit`, [sem internet e sem cadastro](https://developer.apple.com/documentation/xcode/setting-up-storekit-testing-in-xcode) | o começo, antes de criar os produtos |
| Apple, sandbox e TestFlight | [conta de sandbox](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox) | compra interrompida, pedido ao responsável (*Ask to Buy*), renovação acelerada, limpar o histórico |
| Steam | [`ISteamMicroTxnSandbox`](https://partner.steamgames.com/doc/webapi/ISteamMicroTxn) no lugar de `ISteamMicroTxn` | autorizar no overlay sem gastar a carteira |

Páginas abertas em 30/12/2026.

**Quatro enganos que comem uma tarde:**

- Na trilha de teste da Google, quem **não** é *license tester* [paga de verdade](https://developer.android.com/google/play/billing/test/setup).
- O nome do pacote do teste precisa ser o que está no Play Console, e a conta de teste é a que baixou o app.
- Produto recém-criado ou mudado leva [até 1 hora](https://developer.apple.com/documentation/storekit/testing-in-app-purchases-with-sandbox) para aparecer no sandbox da Apple. Produto que nunca aparece costuma ser contrato de apps pagos sem aceite.
- **App ainda não publicado:** a App Store Server API de produção responde **401** com a chave certa, e só o sandbox funciona. São [relatos no fórum da Apple](https://developer.apple.com/forums/thread/711801) (busca); não achamos página oficial. `lojaApple` tenta os dois ambientes. Se os dois respondem 401, aí é a chave.

## Comissão

Faça a conta com a sua linha, e não com "30%". O imposto vem à parte: contador.

| Loja | Fica com | Fonte |
|---|---|---|
| App Store, programa de pequenas empresas | **15%**, para quem recebeu até US$ 1 milhão no ano anterior e para conta nova. **Precisa se inscrever** | [página do programa](https://developer.apple.com/app-store/small-business-program/), aberta em 30/12/2026 |
| App Store, fora do programa | 30%; na assinatura, 15% depois de um ano da mesma pessoa | [assinaturas](https://developer.apple.com/app-store/subscriptions/) dão 70% e 85% a você, aberta em 30/12/2026. Os 30% do resto são conhecimento |
| App Store **do Brasil** | 21% de comissão + 5% de processamento. No programa: 10% + 5% | [termos do Brasil](https://developer.apple.com/support/app-distribution-in-brazil/), aberta em 30/12/2026 |
| Google Play, Brasil e outros fora da lista abaixo | 15% no primeiro US$ 1 milhão do ano, 30% depois, 15% na assinatura | [ajuda](https://support.google.com/googleplay/android-developer/answer/112622) (busca) |
| Google Play, Europa, Reino Unido e Estados Unidos desde 30/06/2026; outros países entram por data | modelo novo, com taxa por serviço e outra pelo pagamento. O resultado da busca fala em 10% no primeiro US$ 1 milhão e na assinatura, mais 5% se o pagamento for o da Google, e o resto do mundo até setembro de 2027 | [ajuda](https://support.google.com/googleplay/android-developer/answer/16954621) (busca; a tabela veio embaralhada, **leia a página**) |
| Steam | 30%, menos acima de certos valores | conhecimento; está no contrato |
| itch.io | você escolhe; o padrão é 10%, fora a taxa do pagamento | [itch.io](https://itch.io/docs/creators/payments) (busca) |

Pagamento por fora da loja muda por país e mês a mês. No Brasil, na App Store, a comissão continua e o menor de 18 passa por barreira: os detalhes estão nas armadilhas de `mobile-release`.

## Preço por país

- **Mostre o texto que a loja manda** (`formatted_price`, `localizedPriceString`, `displayPrice`). Preço escrito no jogo erra a moeda, o imposto e a promoção.
- Escolha o preço no seu país-base e deixe a loja converter; a Apple [reajusta sozinha com câmbio e imposto](https://developer.apple.com/help/app-store-connect/manage-in-app-purchases/set-a-price-for-an-in-app-purchase/) os países que você não mexeu (aberta em 30/12/2026).
- **Depois corrija à mão os países que importam.** Conversão pelo câmbio deixa caro onde se ganha menos. A Steam sugere valores [por poder de compra](https://partner.steamgames.com/doc/store/pricing) (aberta em 30/12/2026): servem de referência também para o celular.
- Não venda saldo que muda de país. Um pacote barato em um lugar e transferível para outro vira comércio.
- Preço diferente para cada **pessoa**, calculado por máquina: na Europa precisa [avisar na tela de compra](https://developer.android.com/google/play/billing/integrate) (aberta em 30/12/2026). E a pessoa ao lado descobre. Não faça.

## O que derruba o app

| Regra | O que acontece no jogo | Correção |
|---|---|---|
| Apple [3.1.1](https://developer.apple.com/app-store/review/guidelines/) | chave de licença, código no site ou link de pagamento para conteúdo digital; moeda comprada que vence; sorteio sem as chances; sem "Restaurar compras" | compra da loja, moeda sem prazo, chances antes da compra, botão de restaurar |
| Apple 3.1.3(b) | item comprado no site ou na Steam que não existe à venda no app | pode valer no app, desde que também esteja à venda nele |
| Apple 2.1(b) | quem revisa não acha a compra, ou ela não funciona | envie a compra junto com o build e diga nas notas como chegar a ela |
| Apple 2.3.2 | captura de tela mostra o que só vem pagando, sem dizer | escreva na imagem ou na descrição |
| Apple 3.1.2 | assinatura sem dizer o que dá e quanto custa, com menos de 7 dias, ou que tira o que a pessoa já tinha comprado | tela com preço, período e conteúdo antes do botão |
| Apple 2.5.18 | anúncio sem botão de fechar claro, que finge ser parte do jogo, ou sem jeito de denunciar | veja [anuncio-e-assinatura.md](anuncio-e-assinatura.md) |
| Apple 1.3 | loja ou anúncio em jogo da categoria Kids | barreira para o adulto; quase nenhum SDK de anúncio |
| Google, [pagamentos](https://support.google.com/googleplay/android-developer/answer/9858738) (busca) | venda digital por fora do Play sem estar em um programa que permita; sorteio sem as chances perto da compra | Play Billing, e chances na mesma tela |
| Google, [anúncios](https://support.google.com/googleplay/android-developer/answer/9857753) (busca) | anúncio de tela cheia que aparece no meio da ação, ou que não fecha depois de 15 s | só em pausa natural; o com prêmio, pedido pela pessoa, fica fora dessa regra |

Regras da Apple no texto de 16/10/2026, aberto em 30/12/2026. Menores, sorteio pago e o Brasil: `age-rating-compliance`.

## Steam

- Compra dentro do jogo passa pela API de microtransação, [só com a Carteira Steam](https://partner.steamgames.com/doc/features/microtransactions). DLC não precisa dela: a loja vende, e o jogo pergunta se a pessoa tem.
- **A ordem é outra.** Seu servidor cria o pedido (`InitTxn`), a pessoa aprova no overlay, e é o seu servidor que cobra, com `FinalizeTxn`. Só entregue depois que ela cobrar. Com `lojaSteam`, de [scripts/lojas.mjs](../scripts/lojas.mjs): `steam.cobrar(orderid)` e, com ou sem resposta, `livro.processar('steam:' + orderid)`, que pergunta com `QueryTxn`.
- Crie o `orderid`, guarde-o com a conta e chame `livro.processar()` logo depois do `InitTxn`. A compra entra como pendente, e a revisão acha o que se perdeu.
- Na compra pelo navegador, quem não voltou ao seu site [não deve ser cobrado](https://partner.steamgames.com/doc/features/microtransactions/implementation), mesmo que tenha aprovado.
- A Steam não manda aviso de reembolso. Ela pede que você chame `GetReport` [pelo menos uma vez por dia](https://partner.steamgames.com/doc/features/microtransactions/implementation): é a `revisar()`.
- **Anúncio pago não é aceito:** jogo que vive de anúncio precisa de [outro modelo](https://partner.steamgames.com/doc/store/pricing) lá.

Páginas abertas em 30/12/2026.
