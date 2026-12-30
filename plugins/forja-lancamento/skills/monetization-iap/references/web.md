# Compra em jogo de navegador

**Prova:** a tradução da Stripe foi executada em `scripts/lojas.mjs --teste`, com uma sessão de mentira. Os nomes foram conferidos nos tipos do pacote `stripe` 23.4.0, em 30/12/2026. A página de pagamento e os plugins do Capacitor não foram executados aqui; confirme na sua versão.

## Onde o jogo abre decide quem cobra

| Onde | Quem cobra |
|---|---|
| seu site | você, com uma página de pagamento pronta (Stripe Checkout ou outra que fale Pix) |
| itch.io | a página do jogo no itch: venda o download ou aceite apoio. Compra dentro do jogo de navegador não apareceu na documentação deles (busca) |
| portal de jogos | o SDK do portal, quase sempre com anúncio. Leia o contrato: vários proíbem pagamento de fora |
| app feito com Capacitor | **a loja do celular**, e nunca a página do site |
| Steam (Electron ou parecido) | a API de microtransação da Steam: [lojas.md](lojas.md) |

## No seu site

1. **O jogo pede, o servidor cria a sessão.** O produto vem do seu catálogo, pelo id. Preço que veio do navegador é preço que a pessoa escolheu.
2. **A página é da empresa de pagamento.** Número de cartão nunca passa pelo seu código.
3. **Quem entrega é o aviso, e não a página de "obrigado".** A pessoa fecha a aba, o Pix cai meia hora depois, e o boleto no dia seguinte.
4. **O jogo pergunta o saldo ao servidor** ao voltar o foco, e de 3 em 3 segundos por 1 minuto depois de pagar (ponto de partida).

Não executado aqui; confirme na sua versão. `livro` e `lojaStripe` são de [servidor.md](servidor.md):

```js
// criar a sessão. lookup_key é o id do produto no seu catálogo
const { data: [preco] } = await stripe.prices.list({ lookup_keys: ['gemas_100'] });
const sessao = await stripe.checkout.sessions.create({
  mode: 'payment', line_items: [{ price: preco.id, quantity: 1 }], client_reference_id: conta,
  success_url: 'https://jogo.exemplo/?pago=1', cancel_url: 'https://jogo.exemplo/',
}, { idempotencyKey: pedido }); // pedido nasce no toque do botão: toque duplo abre a mesma página
await livro.processar(`web:${sessao.id}`, conta); // entra como pendente, e a revisão acha o que o aviso perder

// receber o aviso, com o corpo cru
const e = stripe.webhooks.constructEvent(corpoCru, req.headers['stripe-signature'], process.env.STRIPE_WEBHOOK_SECRET);
if (e.type.startsWith('checkout.session.')) await livro.aviso({ id: `web:${e.id}`, token: `web:${e.data.object.id}` });
if (e.type === 'charge.refunded') await livro.revisar(); // o aviso traz a cobrança, e a revisão acha a sessão dela
```

`daStripe` e `lojaStripe` são estas (testadas em `scripts/lojas.mjs`, com uma sessão de mentira):

```js scripts/lojas.mjs#stripe
/** Checkout Session com expand: ['line_items', 'payment_intent.latest_charge']. O produto é a lookup_key do preço. */
export function daStripe(s) {
  const pi = s.payment_intent, pago = s.payment_status === 'paid' || s.payment_status === 'no_payment_required';
  const morreu = s.status === 'expired' || pi?.status === 'canceled' || (s.status === 'complete' && pi?.status === 'requires_payment_method'); // boleto que venceu
  return {
    situacao: pi?.latest_charge?.refunded ? 'desfeita' : pago ? 'paga' : morreu ? 'desfeita' : 'pendente',
    itens: s.line_items.data.map((l) => ({ produto: l.price.lookup_key, quantidade: l.quantity })), conta: s.client_reference_id, teste: !s.livemode, confirmarAte: null, reconhecida: true, consumida: true,
  };
}

export const lojaStripe = ({ stripe, agora = Date.now }) => ({
  async consultar(id) { return daStripe(await stripe.checkout.sessions.retrieve(id, { expand: ['line_items', 'payment_intent.latest_charge'] })); },
  async confirmar() {},
  async *mudancas() {
    for await (const r of stripe.refunds.list({ created: { gte: Math.floor(agora() / 1000) - 7 * 86400 }, limit: 100 }))
      for (const s of (await stripe.checkout.sessions.list({ payment_intent: String(r.payment_intent) })).data) yield s.id;
  },
});
```

Assine estes avisos: `checkout.session.completed`, `checkout.session.async_payment_succeeded`, `checkout.session.async_payment_failed`, `checkout.session.expired` e `charge.refunded`. **`completed` não quer dizer pago:** com boleto, `payment_status` ainda é `unpaid`. `daStripe` olha isso.

Dois casos pedem uma pessoa, porque `lojaStripe` não tira o item sozinha: compra contestada no banco (`charge.dispute.created`) e reembolso de só uma parte do valor.

## No app, com Capacitor

O jogo é o mesmo, e a compra passa pela loja. Dois plugins, lidos no npm em 30/12/2026:

| Plugin | Billing Library | Licença |
|---|---|---|
| `capacitor-plugin-cdv-purchase` 13.20.1 | 9.0.0 | MIT |
| `@capgo/native-purchases` 9.0.2 | 9.1.0 | MPL-2.0 |

Em qualquer um, a ordem é a desta skill: a loja diz que foi paga, o servidor confere e grava, e só então o jogo termina a transação. Se o plugin confirma sozinho, desligue isso.

**Mostre só o que vale ali.** No app, o botão do cartão some, e o texto "mais barato no site" também: na App Store, chamar para outro pagamento é recusa em quase todo país.

## Conferir

1. Compre em modo de teste, feche a aba antes de voltar, e abra o jogo em outro navegador com a mesma conta: o item está lá.
2. Reenvie o mesmo aviso pelo painel da empresa de pagamento, três vezes: o saldo não muda.
3. Troque o preço no pedido, pelas ferramentas do navegador: a página de pagamento mostra o preço certo.
4. Devolva a compra pelo painel: o saldo cai em até 1 hora, ou na hora com o aviso.
