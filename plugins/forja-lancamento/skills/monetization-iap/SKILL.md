---
name: monetization-iap
description: Vende dentro do jogo sem perder nem duplicar compra, com Google Play Billing, StoreKit, Steam, assinatura e anúncio com prêmio. Use quando a pessoa pagou e não recebeu, o dinheiro voltou sozinho, ou quando pedirem "compra no app", "IAP", "restaurar compras", "AdMob" ou "ganhar dinheiro com o jogo".
metadata:
  forja-origem: complementar
  forja-verificacao: script, godot, unity, fonte, conhecimento
---

# Monetization and IAP

A tela de comprar leva um dia. O que dá trabalho é a compra que ficou no meio: a rede caiu depois do pagamento, o jogo fechou, a pessoa pagou em dinheiro no dia seguinte, o banco estornou. Sem cuidado, alguém paga e não recebe, ou recebe duas vezes. O código desta skill resolve isso, e foi testado contra uma loja de mentira que faz tudo dar errado.

Nada aqui rodou contra uma loja de verdade, e o que é de Unity não rodou no editor (não executado aqui; confirme na sua versão). Antes de lançar, faça as compras de teste de [references/lojas.md](references/lojas.md).

## Quando usar

- Escolher como o jogo ganha dinheiro, antes de desenhar a loja.
- Pôr ou consertar compra, assinatura, passe ou anúncio com prêmio.
- "Paguei e não veio", "o item sumiu", "a Google devolveu o dinheiro sozinha", "não consigo comprar de novo".

**Não é esta skill:** quanto custa cada item em moeda do jogo e o ritmo de ganho (`economy-progression`); sorteio pago, menores e a lei (`age-rating-compliance`); conta, build e envio (`mobile-release`); compra no Roblox (`roblox-workflow`); a tela da loja (`game-ui`).

## Peça assim

> Ponha compra no app em **[jogo, Godot 4.8, Android e iPhone]**: **[gemas_100, consumível; sem_anuncio, permanente]**. Use o código de `monetization-iap`: grave o crédito e o id da compra juntos, e só depois confirme na loja. Ao abrir e ao voltar para o jogo, pergunte à loja o que ficou aberto. Trate compra pendente, cancelada, repetida e reembolsada, e ponha "Restaurar compras". Rode os testes contra a loja falsa e me mostre a saída. Não crie produto, preço nem conta, e não escreva chave em arquivo: isso é comigo. Termine com a lista de compras de teste que eu preciso fazer no aparelho.

## Escolha o modelo pelo jogo

Prática da área, e não regra. Um modelo principal e, no máximo, um de apoio.

| O jogo | Comece por | Cuidado |
|---|---|---|
| história de 3 a 10 horas, no computador | pago, com demo | DLC só depois que o jogo está inteiro |
| a mesma história, no celular | grátis no começo, e **uma** compra que abre o resto | diga antes de baixar que é só o começo |
| partidas de 1 a 3 minutos | anúncio com prêmio e "tirar anúncios" | com pouca gente, anúncio paga centavos: faça a conta |
| quebra-cabeça com fases | pacote de fases permanente, e dica com anúncio ou comprada | fase impossível para vender dica mata a nota |
| conteúdo novo toda temporada | aparência e passe | nada que dê vantagem contra outra pessoa |
| servidor que custa todo mês | aparência e passe, vendidos desde o teste | some o servidor na conta antes de lançar |
| novidade de verdade todo mês | assinatura | sem conteúdo novo, a pessoa cancela |
| para criança | pago uma vez, sem anúncio | `age-rating-compliance` vem antes |
| na Steam | pago ou grátis com itens, e DLC | [anúncio pago não é aceito](https://partner.steamgames.com/doc/store/pricing) (aberta em 30/12/2026) |

**Regra para todos:** venda o que dá gosto, e não o fim de um incômodo que você pôs. Anúncio, assinatura e passe em detalhe: [references/anuncio-e-assinatura.md](references/anuncio-e-assinatura.md).

## Como fazer

1. **Escreva o catálogo primeiro.** Cada produto tem um id que nunca muda, um tipo e o que ele dá. São três tipos: **consumível** (gemas, compra quantas vezes quiser), **permanente** (tirar anúncio, uma vez) e **assinatura**. Trocar o tipo depois é criar outro produto.
2. **Decida quem guarda o saldo.** Jogo sozinho e sem conta: o aparelho. Com ranking, troca, dois aparelhos ou assinatura: o servidor ([references/servidor.md](references/servidor.md)).
3. **Copie a ponte da sua engine**, na tabela abaixo. Confira a versão: a Google recusa atualização com biblioteca de compra velha, e quem traz a biblioteca é o plugin.
4. **Entregue nesta ordem:** a loja diz que está **paga** → grave o crédito e o id da compra **juntos** → só então confirme na loja → avise a pessoa. Invertido, um tropeço no meio perde a compra.
5. **Pergunte à loja ao abrir o jogo e ao voltar para ele.** É assim que chegam o boleto pago, a aprovação do responsável, o código promocional e a compra que ficou no meio.
6. **Trate a mesma compra chegando de novo.** O id dela é a chave: se já está gravado, não credite, só confirme.
7. **Desfaça no reembolso,** pelo servidor. Saldo gasto fica negativo, e a pessoa não gasta até voltar ao zero.
8. **Ponha "Restaurar compras"** nas opções. A Apple exige, e o suporte agradece.
9. **Mostre o preço que a loja manda,** com a moeda dela. Preço por país e comissão: [references/lojas.md](references/lojas.md).
10. **Teste sem pagar** com a loja falsa, depois com conta de teste no aparelho, e só então abra em um país.

## A loja na tela

- **Dinheiro ao lado da moeda do jogo:** "espada, 300 gemas (uns R$ 15)". Quem precisa fazer conta para saber quanto gastou se arrepende depois.
- **Pacotes que fecham.** Item de 120 gemas com pacote só de 100 é sobra de propósito, e as pessoas percebem.
- **De 3 a 5 ofertas por vez** (ponto de partida), com a mais barata à vista e dizendo o que vem dentro.
- **A loja só abre quando a pessoa pede.** Nunca sozinha, nem na derrota.
- **Dinheiro passa sempre pela tela da loja do celular.** Gasto grande de gemas pede um segundo toque.
- **Teto de gasto:** mostre quanto saiu no mês e deixe a pessoa pôr um limite. Para menor, a loja começa fechada até o responsável abrir: `age-rating-compliance`.

## Os estados de uma compra

| Estado | O que é | O jogador vê | Sai daqui quando |
|---|---|---|---|
| `pendente` | escolheu pagar em dinheiro, boleto, ou espera o responsável | "aguardando pagamento", e o botão parado | a loja diz que foi paga ou cancelada. **Não entregue** |
| `entregue` | paga e creditada; a loja ainda não sabe | o item | a confirmação passa |
| `confirmada` | fim do caminho normal | o item | reembolso |
| `desfeita` | cancelada, devolvida ou estornada | o item sai, com uma frase que explica | a Apple desfaz o reembolso: volta |
| `sem_dono` | paga por fora do jogo, sem conta | nada ainda | a pessoa entra no jogo |
| `desconhecida` | produto que o seu catálogo não tem | nada ainda | você corrige o catálogo |
| `recusada` | compra de teste de quem não podia | nada | não sai |

**O relógio da Google:** compra paga e não confirmada em [3 dias](https://developer.android.com/google/play/billing/integrate) volta para a pessoa sozinha, e o item é revogado. O prazo começa no pagamento, e não no pedido (aberta em 30/12/2026). Consumível se **consome**, o que já confirma. Só confirmado, sem consumir, ele trava: a pessoa não compra de novo.

Na Apple não há esse prazo, mas a transação sem `finish()` [volta a cada abertura](https://developer.apple.com/documentation/storekit/transaction/updates), e o consumível terminado [some da lista](https://developer.apple.com/documentation/storekit/transaction/currententitlements) (abertas em 30/12/2026). Terminou sem gravar? Ela ainda existe: o servidor acha pelo número do pedido ("Pagou e não recebeu", em [references/servidor.md](references/servidor.md)), e o app, do iOS 18 em diante, com a chave [`SKIncludeConsumableInAppPurchaseHistory`](https://developer.apple.com/documentation/bundleresources/information-property-list/skincludeconsumableinapppurchasehistory) (aberta em 30/12/2026).

## Código

| Sua engine | Abra | Prova |
|---|---|---|
| Godot | [references/godot.md](references/godot.md) | executado no Godot 4.8, contra um cliente falso igual ao do plugin |
| Unity | [references/unity.md](references/unity.md) | compila e a lógica foi testada; não rodou no editor |
| Navegador e Capacitor | [references/web.md](references/web.md) | a tradução da Stripe executada; páginas e plugins não executados aqui |
| O servidor, com qualquer engine | [references/servidor.md](references/servidor.md) | executado no Node 22, contra lojas falsas |
| Unreal ou outra | os estados acima e o servidor; não há ponte pronta aqui | – |

O coração é [scripts/compras.mjs](scripts/compras.mjs). Ele não segue o que o aviso diz: a cada aviso, pergunta à loja como a compra está **agora** e lança só a diferença. Por isso repetir, embaralhar e perder avisos não muda o resultado.

```bash
node scripts/compras.mjs --teste        # 60 rodadas de caos: a rede perde 30% das respostas, 20% dos avisos somem, o servidor cai
node scripts/banco-sqlite.mjs --teste   # as mesmas provas, em um arquivo SQLite
node scripts/lojas.mjs --teste          # Google, Apple, Steam e Stripe no mesmo formato
node scripts/loja-falsa.mjs --teste     # a loja falsa faz o que promete
```

## A conta do dinheiro

```bash
node scripts/metricas.mjs eventos.jsonl --comissao 0.15 --ate 2027-02-28
```

Uma linha por evento, com `instalou`, `entrou`, `compra`, `reembolso` e `anuncio`. Sai assim (dados inventados, 600 pessoas):

```text
retenção D1          36,8%  (221 de 600; margem 33,1% a 40,8%)
retenção D30         8,6%  (18 de 209; margem 5,5% a 13,2%)
conversão            3,5%  (21 de 600; margem 2,3% a 5,3%)
ARPDAU               0,081   receita líquida ÷ jogadores-dia
por pessoa até D30   0,282
```

- **Retenção** D7 é quem voltou **no** sétimo dia, sobre quem já teve sete dias para voltar. Contar quem instalou ontem derruba o número à toa.
- **Conversão** é quem pagou alguma vez, sobre quem instalou.
- **ARPDAU** é a receita líquida dividida pela soma de jogadores de cada dia. Descontados comissão e reembolso.
- **"Por pessoa até D30"** é o teto do que trazer alguém pode custar. Anúncio de divulgação mais caro que isso perde dinheiro a cada instalação.
- **Olhe a margem.** Com 40 pessoas, 10% e 25% podem ser o mesmo jogo. Não compare com "a média do mercado": ela mistura gêneros, países e gente comprada com anúncio. Compare com a sua versão anterior.

Exemplo: pacote de R$ 9,90, comissão de 15% e 3 vendas a cada 100 pessoas dão R$ 0,25 por instalação, antes do imposto. Se o servidor custa mais que isso por pessoa, mude o modelo antes de lançar.

Quais eventos coletar e como pedir permissão: `game-telemetry`.

## Verifique

- **Compre e mate o jogo** assim que a tela da loja fechar. Abra de novo: o item está lá, uma vez.
- **Compre com o cartão lento** da conta de teste e feche o jogo. O item só aparece depois do pagamento, e aparece sozinho.
- **Deixe o servidor fora do ar** e compre. O jogo diz que está entregando, e quem já tinha comprado não vê anúncio. Ligue o servidor: chega em cerca de 1 minuto.
- **Entre com outra conta do jogo** no mesmo aparelho: o item não aparece, e a tela explica.
- **Espere 5 minutos** depois da compra de teste no Android. Se veio e-mail de cancelamento, você não está confirmando.
- **Compre o mesmo consumível três vezes seguidas.**
- **Devolva pelo painel** depois de gastar: o saldo fica negativo, e o jogo explica.
- **Aparelho limpo, mesma conta:** o permanente volta sozinho ou por "Restaurar compras", e continua lá na abertura seguinte, sem internet.
- **Modo avião:** quem tirou os anúncios continua sem anúncio.
- Mude o país da conta de teste: preço e moeda mudam em todas as telas.

No repositório da Forja (a pasta `bancada/` não vem com o plugin): `node bancada/scripts.mjs monetization-iap`, `node bancada/godot.mjs monetization-iap` e `node bancada/csharp.mjs monetization-iap`.

## Armadilhas

- **Creditar na resposta da confirmação.** É o que muito exemplo faz. Se ela se perde, a loja já consumiu a compra e ninguém credita.
- **Confirmar primeiro "para garantir os 3 dias".** Troca um reembolso por uma pessoa que pagou e não recebeu.
- **Erro de rede lido como "não tem compra".** O jogo tira o item de todo mundo no dia em que a loja engasga. Só tire com uma resposta que deu certo.
- **`PENDING` no Android não é o `PendingOrder` da Unity.** O primeiro não foi pago; o segundo foi.
- **Validar o recibo no aparelho e achar que basta.** Quem altera o jogo altera a conferência. O que vale contra outra pessoa mora no servidor.
- **Comparar só "é válido?".** O recibo pode ser verdadeiro e já usado, ou de outra conta. Guarde o id como chave única.
- **Cortar a assinatura no cancelamento.** Cancelar é não renovar: vale até o fim do que foi pago.
- **Produto criado na loja e esquecido no servidor.** A compra fica `desconhecida`, e em 3 dias a Google devolve. Atualize o servidor antes de ligar o produto, e não apague do catálogo o que já foi vendido.
- **Cada compra presa com o seu próprio temporizador.** Com o servidor fora, as tentativas se multiplicam e ele não consegue voltar. Uma busca marcada por vez, com espera que dobra.
- **Pedido de gasto conferido só pelo id.** O id nasce no aparelho: quem gastou 1 gema com ele reaproveita na compra cara. Compare conta, moeda e valor, como `gastar`.
- **A compra e o jogo em contas diferentes.** Mande o id da conta do jogo na compra, sem e-mail nem nome. Sem isso, o aviso que chega não diz de quem é.
- **Botão de "não" escondido, contador falso, "última chance" todo dia.** Vendem na primeira semana e custam nota, reembolso e, com menor de idade, multa.
- **Mudar o que o item vendido faz.** Enfraquecer o que a pessoa comprou é o caminho curto para o estorno. Compense antes.

## Skills vizinhas

`economy-progression` dá o ritmo e o preço em moeda do jogo. `age-rating-compliance` diz o que não vender e a quem. `mobile-release` envia o app e os formulários. `save-system` grava a carteira do aparelho. `game-ui` faz a tela. `game-telemetry` coleta os eventos da conta. `steam-release` cuida da página e das DLCs.
