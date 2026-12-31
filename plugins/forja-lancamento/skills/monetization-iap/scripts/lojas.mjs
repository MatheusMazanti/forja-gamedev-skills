#!/usr/bin/env node
// Lojas de verdade no formato que o LivroDeCompras entende: Google Play, App Store, Steam e Stripe.   Uso: node lojas.mjs --teste
// O cliente de cada loja entra por parâmetro. Nomes de método e de campo conferidos em 30/12/2026 com o TypeScript, contra
// @googleapis/androidpublisher 42.5.0, @apple/app-store-server-library 4.0.0 e stripe 23.4.0; na Steam, com a página de ISteamMicroTxn.
import { pathToFileURL } from 'node:url';

const DIA = 864e5;
const traduzir = (tabela, valor, loja) => { if (!(valor in tabela)) throw new Error(`${loja}: situação que este código não conhece: ${valor}`); return tabela[valor]; };
const aMesma = (id) => id;
/** contaDe recebe a conta que a loja guardou e devolve a do seu jogo, ou null se não achar: a compra fica com quem a trouxer, ou espera em 'sem_dono'. */
const comConta = async (vista, contaDe) => ({ ...vista, conta: vista.conta === null ? null : (await contaDe(vista.conta)) ?? null });

/** Junta as lojas em uma só. A chave da compra vira "google:TOKEN", e um token nunca se confunde com o de outra loja. */
export function variasLojas(lojas) {
  const rota = (chave) => { const [nome] = chave.split(':', 1), loja = lojas[nome]; if (!loja) throw new Error(`loja desconhecida: ${nome}`); return [loja, chave.slice(nome.length + 1), nome]; };
  return {
    async consultar(chave) { const [loja, token, nome] = rota(chave), v = await loja.consultar(token), por = (x) => (x ? `${nome}:${x}` : null); return { ...v, token: por(v.token), substitui: por(v.substitui) }; },
    async confirmar(chave, op) { const [loja, token] = rota(chave); return loja.confirmar(token, op); },
    async *mudancas() {
      const erros = [];
      for (const [nome, loja] of Object.entries(lojas)) try { for await (const token of loja.mudancas()) yield `${nome}:${token}`; } catch (e) { erros.push(`${nome}: ${e.message}`); }
      if (erros.length) throw new Error(erros.join('; ')); // uma loja fora do ar não esconde os reembolsos das outras
    },
  };
}

/** Resposta de purchases.productsv2.getproductpurchasev2. */
export function daGoogle(r, anulada = false) {
  const linhas = r.productLineItem ?? [], pago = Date.parse(r.purchaseCompletionTime ?? '');
  const situacao = traduzir({ PENDING: 'pendente', PURCHASED: 'paga', CANCELLED: 'desfeita' }, r.purchaseStateContext?.purchaseState, 'Google');
  return {
    situacao: anulada ? 'desfeita' : situacao,
    // refundableQuantity é o que sobrou depois de reembolso parcial. Zero ou ausente com a compra PURCHASED é devolução sem revogar: a pessoa fica com o item.
    itens: linhas.map(({ productId, productOfferDetails: o = {} }) => ({ produto: productId, quantidade: o.refundableQuantity || o.quantity || 1 })),
    conta: r.obfuscatedExternalAccountId ?? null, teste: Boolean(r.testPurchaseContext), confirmarAte: Number.isNaN(pago) ? null : pago + 3 * DIA,
    reconhecida: r.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED',
    consumida: linhas.length > 0 && linhas.every((l) => l.productOfferDetails?.consumptionState === 'CONSUMPTION_STATE_CONSUMED'),
  };
}

async function* devolvidasDaGoogle(api, filtro) {
  let pagina;
  do {
    const { data } = await api.purchases.voidedpurchases.list({ ...filtro, token: pagina });
    yield* data.voidedPurchases ?? [];
    pagina = data.tokenPagination?.nextPageToken;
  } while (pagina);
}

/** api: androidpublisher({ version: 'v3', auth }). anuladas: { has, add } em tabela, e não na memória: a lista da Google só guarda 30 dias. */
export const lojaGoogle = ({ api, packageName, anuladas, contaDe = aMesma }) => ({
  async consultar(token) { return comConta(daGoogle((await api.purchases.productsv2.getproductpurchasev2({ packageName, token })).data, await anuladas.has(token)), contaDe); },
  async confirmar(token, { consumir, produtos: [productId] }) { await api.purchases.products[consumir ? 'consume' : 'acknowledge']({ packageName, productId, token }); }, // consumir já confirma
  async *mudancas() {
    for await (const v of devolvidasDaGoogle(api, { packageName, includeQuantityBasedPartialRefund: true })) { if (!v.voidedQuantity) await anuladas.add(v.purchaseToken); yield v.purchaseToken; } // com voidedQuantity, é parcial
  },
});

/** Resposta de purchases.subscriptionsv2.get. CANCELED ainda vale: a pessoa só desligou a renovação. */
export function daGoogleAssinatura(r, agora = Date.now()) {
  const vale = traduzir({ PENDING: null, PENDING_PURCHASE_CANCELED: null, PENDING_PURCHASE_EXPIRED: null, ACTIVE: true, IN_GRACE_PERIOD: true, CANCELED: true, ON_HOLD: false, PAUSED: false, EXPIRED: false }, r.subscriptionState?.replace('SUBSCRIPTION_STATE_', ''), 'Google');
  const linhas = r.lineItems ?? [], fim = Math.max(0, ...linhas.map((l) => Date.parse(l.expiryTime ?? '') || 0)), inicio = Date.parse(r.startTime ?? '');
  const volta = r.outOfAppPurchaseContext; // reassinou pela Play Store depois de vencer: quem é a pessoa vem daqui
  return {
    situacao: vale !== null ? 'paga' : r.subscriptionState.endsWith('PENDING') ? 'pendente' : 'desfeita',
    itens: linhas.map((l) => ({ produto: l.productId, quantidade: 1 })), ate: vale ? fim : Math.min(fim, agora - 1),
    conta: (r.externalAccountIdentifiers ?? volta?.expiredExternalAccountIdentifiers)?.obfuscatedExternalAccountId ?? null, substitui: r.linkedPurchaseToken ?? volta?.expiredPurchaseToken ?? null, teste: Boolean(r.testPurchase),
    reconhecida: r.acknowledgementState === 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED', confirmarAte: Number.isNaN(inicio) ? null : inicio + 3 * DIA,
  };
}

export const lojaGoogleAssinatura = ({ api, packageName, contaDe = aMesma }) => ({
  async consultar(token) { return comConta(daGoogleAssinatura((await api.purchases.subscriptionsv2.get({ packageName, token })).data), contaDe); },
  async confirmar(token, { produtos: [subscriptionId] }) { await api.purchases.subscriptions.acknowledge({ packageName, subscriptionId, token }); }, // renovação não precisa
  async *mudancas() { // só as devolvidas: pelas vencidas, revisar() já pergunta de novo
    const tokens = new Set();
    for await (const v of devolvidasDaGoogle(api, { packageName, type: 1 })) tokens.add(v.purchaseToken); // 1 traz avulsas e assinaturas, sem dizer qual é qual
    for await (const v of devolvidasDaGoogle(api, { packageName, type: 0 })) tokens.delete(v.purchaseToken); // 0 traz só as avulsas
    yield* tokens;
  },
});

/** Mensagem do Pub/Sub → { id, token } para livro.aviso(), ou null quando não é compra. Cheque antes a autenticação do push. */
export async function avisoDaGoogle(message, { anuladas }) {
  const d = JSON.parse(Buffer.from(message.data, 'base64').toString('utf8')), nulo = d.voidedPurchaseNotification, id = `google:${message.messageId}`;
  if (nulo) {
    if (nulo.productType === 2 && nulo.refundType === 1) await anuladas.add(nulo.purchaseToken); // avulsa, devolvida por inteiro
    return { id, token: `${nulo.productType === 1 ? 'google_assinatura' : 'google'}:${nulo.purchaseToken}` };
  }
  if (d.oneTimeProductNotification) return { id, token: `google:${d.oneTimeProductNotification.purchaseToken}` };
  if (d.subscriptionNotification) return { id, token: `google_assinatura:${d.subscriptionNotification.purchaseToken}` };
  return null;
}

const daAssinatura = (t) => t.type === 'Auto-Renewable Subscription';
/** Transação já verificada (JWSTransactionDecodedPayload). fimDaCarencia vem da renovação, quando o cartão falhou e a loja está tentando de novo. */
export function daApple(t, fimDaCarencia = 0) {
  // Reembolso de 40% do preço tira 40% das gemas. O permanente fica: não existe meio item. A assinatura acaba, porque a Apple devolve o tempo que faltava.
  const parcial = t.revocationType === 'REFUND_PRORATED' && !daAssinatura(t), sobra = !t.revocationDate ? 1 : parcial ? 1 - (t.revocationPercentage ?? 1e5) / 1e5 : 0;
  return {
    situacao: sobra > 0 && !t.isUpgraded ? 'paga' : 'desfeita', // pendente não existe aqui: a Apple só cria a transação depois de aprovada
    itens: [{ produto: t.productId, quantidade: (t.quantity ?? 1) * sobra }], ate: t.expiresDate ? Math.max(t.expiresDate, fimDaCarencia) : null,
    token: t.originalTransactionId ?? t.transactionId, conta: t.appAccountToken?.toLowerCase() ?? null, teste: t.environment !== 'Production', confirmarAte: null,
  };
}

/** ambientes: [{ cliente, verificador }], produção primeiro e sandbox depois: a compra de quem revisa e a do TestFlight nascem no sandbox. */
export function lojaApple({ ambientes, contaDe = aMesma, agora = Date.now }) {
  const texto = (e) => e.message || `App Store respondeu ${e.httpStatusCode}, erro ${e.apiError}`; // o erro da biblioteca da Apple vem sem mensagem
  const em = async (pedir) => {
    const erros = [];
    for (const a of ambientes) try { return await pedir(a); } catch (e) { erros.push(texto(e)); } // não achou aqui, ou o app ainda não foi publicado e a produção responde 401: tenta o próximo
    throw new Error(erros.join('; '));
  };
  const abrir = async ({ cliente, verificador }, id) => verificador.verifyAndDecodeTransaction((await cliente.getTransactionInfo(id)).signedTransactionInfo);
  const olhar = (id) => em(async (a) => {
    const t = await abrir(a, id), { token } = daApple(t), { cliente, verificador } = a;
    if (!daAssinatura(t)) return daApple(token === id ? t : await abrir(a, token)); // a compra restaurada tem id novo, e quem é devolvida é a original
    const grupos = (await cliente.getAllSubscriptionStatuses(id)).data ?? [], ultima = grupos.flatMap((g) => g.lastTransactions ?? []).find((x) => x.originalTransactionId === token);
    const nova = await verificador.verifyAndDecodeTransaction(ultima.signedTransactionInfo), renova = await verificador.verifyAndDecodeRenewalInfo(ultima.signedRenewalInfo);
    return daApple(nova, renova.gracePeriodExpiresDate);
  });
  return {
    consultar: async (id) => comConta(await olhar(id), contaDe),
    confirmar: (id) => em(({ cliente }) => cliente.finishTransaction(id)), // dispensável se o jogo chama finish() depois da resposta do servidor
    async *mudancas() {
      const erros = [];
      for (const { cliente, verificador } of ambientes) try {
        let pagina = null, mais;
        do {
          const r = await cliente.getNotificationHistory(pagina, { startDate: agora() - 7 * DIA, endDate: agora() });
          for (const n of r.notificationHistory ?? []) { const a = await avisoDaApple(n.signedPayload, verificador); if (a) yield a.token.slice('apple:'.length); }
          pagina = r.paginationToken ?? null; mais = r.hasMore;
        } while (mais);
      } catch (e) { erros.push(e); }
      const contam = erros.length < ambientes.length ? erros.filter((e) => e.httpStatusCode !== 401) : erros; // 401 em um ambiente só é o app que ainda não foi publicado; em todos, é a chave
      if (contam.length) throw new Error(contam.map(texto).join('; '));
    },
  };
}

/** signedPayload do aviso V2 → { id, token }. */
export async function avisoDaApple(signedPayload, verificador) {
  const n = await verificador.verifyAndDecodeNotification(signedPayload); // assinatura inválida lança erro: responda 400
  if (!n.data?.signedTransactionInfo) return null;
  const t = await verificador.verifyAndDecodeTransaction(n.data.signedTransactionInfo);
  return { id: `apple:${n.notificationUUID}`, token: `apple:${daApple(t).token}` };
}

/** params de ISteamMicroTxn/QueryTxn. Na Steam o token é o orderid que o seu servidor criou. */
export function daSteam(p) {
  const situacao = traduzir({ Init: 'pendente', Approved: 'pendente', Succeeded: 'paga', PartialRefund: 'paga', Failed: 'desfeita', Refunded: 'desfeita', Chargedback: 'desfeita', RefundedSuspectedFraud: 'desfeita', RefundedFriendlyFraud: 'desfeita' }, p.status, 'Steam');
  const vale = (i) => p.status !== 'PartialRefund' || i.itemstatus === 'Succeeded';
  return { situacao, itens: p.items.map((i) => ({ produto: String(i.itemid), quantidade: vale(i) ? Number(i.qty) : 0 })), conta: String(p.steamid), confirmarAte: null, reconhecida: true, consumida: true };
}

/** pedir(verbo, 'QueryTxn/v3', campos) chama https://partner.steam-api.com/ISteamMicroTxn/ (ou ISteamMicroTxnSandbox/) com a chave de publisher e devolve o objeto response.
 *  contaDe(steamid) devolve a conta do seu jogo: sem isso, quem joga na Steam e no celular tem duas carteiras. */
export function lojaSteam({ pedir, appid, contaDe = aMesma, desde = () => new Date(Date.now() - 7 * DIA).toISOString().replace(/\.\d+Z$/, 'Z') }) {
  const params = (r) => { if (r.result !== 'OK') throw new Error(`Steam ${r.error?.errorcode}: ${r.error?.errordesc}`); return r.params; };
  return {
    /** Quem cobra é você. Chame quando o jogo avisar que a pessoa aprovou no overlay, e depois processar(). Sem resposta daqui, processar() descobre se cobrou. */
    async cobrar(orderid) { params(await pedir('POST', 'FinalizeTxn/v2', { appid, orderid })); },
    async consultar(orderid) { return comConta(daSteam(params(await pedir('GET', 'QueryTxn/v3', { appid, orderid }))), contaDe); },
    async confirmar() {}, // entregou, acabou: a Steam não espera confirmação
    async *mudancas() { for (const o of params(await pedir('GET', 'GetReport/v5', { appid, type: 'CHARGEBACK', time: desde() })).orders ?? []) yield String(o.orderid); },
  };
}

// trecho: stripe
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
// fim: stripe

async function teste() {
  const { LivroDeCompras, BancoNaMemoria } = await import('./compras.mjs');
  const erros = [], ver = (ok, msg) => { if (!ok) erros.push(msg); }, igual = (a, b, msg) => ver(JSON.stringify(a) === JSON.stringify(b), `${msg}: ${JSON.stringify(a)}`);
  const lanca = (fn) => { try { fn(); return false; } catch { return true; } };
  const iso = (ms) => new Date(ms).toISOString(), t0 = Date.parse('2026-12-30T12:00:00Z');

  // Google, compra avulsa
  const g = (extra = {}, linha = {}) => ({ purchaseStateContext: { purchaseState: 'PURCHASED' }, purchaseCompletionTime: iso(t0), acknowledgementState: 'ACKNOWLEDGEMENT_STATE_PENDING', obfuscatedExternalAccountId: 'ana',
    productLineItem: [{ productId: 'gemas_100', productOfferDetails: { quantity: 3, refundableQuantity: 3, consumptionState: 'CONSUMPTION_STATE_YET_TO_BE_CONSUMED', ...linha } }], ...extra });
  ver(daGoogle(g()).confirmarAte === t0 + 3 * DIA && daGoogle(g({ purchaseStateContext: { purchaseState: 'PENDING' }, purchaseCompletionTime: undefined })).confirmarAte === null, 'o prazo da Google conta do pagamento');
  igual(daGoogle(g({}, { refundableQuantity: 1 })).itens, [{ produto: 'gemas_100', quantidade: 1 }], 'reembolso parcial da Google');
  ver(daGoogle(g({}, { refundableQuantity: 0 })).itens[0].quantidade === 3 && daGoogle(g(), true).situacao === 'desfeita', 'devolver sem revogar deixa o item; compra anulada tira');
  ver(!daGoogle(g({ acknowledgementState: 'ACKNOWLEDGEMENT_STATE_ACKNOWLEDGED' })).consumida, 'reconhecer não é consumir');
  ver(lanca(() => daGoogle({})), 'resposta vazia da Google não pode virar compra desfeita');

  // Google, assinatura
  const a = (estado, extra = {}) => ({ subscriptionState: `SUBSCRIPTION_STATE_${estado}`, startTime: iso(t0), lineItems: [{ productId: 'vip', expiryTime: iso(t0 + 30 * DIA) }], ...extra }), vale = (e) => { const v = daGoogleAssinatura(a(e), t0); return v.situacao === 'paga' && v.ate > t0; };
  ver(vale('ACTIVE') && vale('IN_GRACE_PERIOD') && vale('CANCELED'), 'renovação cancelada ou em carência ainda vale até o fim do período');
  ver(!vale('ON_HOLD') && !vale('PAUSED') && !vale('EXPIRED') && daGoogleAssinatura(a('PENDING')).situacao === 'pendente' && daGoogleAssinatura(a('PENDING_PURCHASE_CANCELED')).situacao === 'desfeita', 'assinatura suspensa, pausada ou vencida não vale');

  // Os adaptadores com clientes de mentira, na forma dos oficiais, e o livro por cima
  const chamadas = [], anuladas = new Set(), nuvem = { tk1: g(), tk2: g({ productLineItem: [{ productId: 'sem_anuncio', productOfferDetails: { quantity: 1 } }] }) };
  const api = { purchases: {
    productsv2: { getproductpurchasev2: async ({ token }) => ({ data: nuvem[token] }) },
    products: { consume: async (p) => { chamadas.push(`consume ${p.productId}`); }, acknowledge: async (p) => { chamadas.push(`acknowledge ${p.productId}`); } },
    subscriptionsv2: { get: async () => ({ data: a('ACTIVE', { startTime: iso(Date.now()), lineItems: [{ productId: 'vip', expiryTime: iso(Date.now() + 30 * DIA) }], externalAccountIdentifiers: { obfuscatedExternalAccountId: 'ana' } }) }) },
    subscriptions: { acknowledge: async (p) => { chamadas.push(`acknowledge ${p.subscriptionId}`); } },
    voidedpurchases: { list: async ({ token }) => ({ data: token ? { voidedPurchases: [{ purchaseToken: 'tk2' }] } : { voidedPurchases: [{ purchaseToken: 'tk1', voidedQuantity: 1 }], tokenPagination: { nextPageToken: 'p2' } } }) },
  } };
  const naApple = { 1: { transactionId: '1', type: 'Consumable', productId: 'gemas_100', quantity: 1, appAccountToken: 'ana', environment: 'Sandbox' },
    5: { transactionId: '5', originalTransactionId: '5', type: 'Auto-Renewable Subscription', productId: 'vip', expiresDate: 1 }, 6: { transactionId: '6', originalTransactionId: '5', type: 'Auto-Renewable Subscription', productId: 'vip', expiresDate: Date.now() - DIA, appAccountToken: 'bia', environment: 'Production' } };
  const abrirJws = { verifyAndDecodeTransaction: async (s) => naApple[s], verifyAndDecodeRenewalInfo: async () => ({ gracePeriodExpiresDate: Date.now() + 5 * DIA }), verifyAndDecodeNotification: async (s) => JSON.parse(s) };
  const naoAchou = Object.assign(new Error('não achou'), { apiError: 4040010 }), historico = [{ signedPayload: JSON.stringify({ notificationUUID: 'u1', data: { signedTransactionInfo: '6' } }) }, { signedPayload: JSON.stringify({ notificationUUID: 'u2' }) }];
  const cliente = (tem) => ({ getTransactionInfo: async (id) => { if (!tem.includes(id)) throw naoAchou; return { signedTransactionInfo: id }; }, getAllSubscriptionStatuses: async () => ({ data: [{ lastTransactions: [{ originalTransactionId: '5', signedTransactionInfo: '6', signedRenewalInfo: 'r' }] }] }),
    finishTransaction: async (id) => { if (!tem.includes(id)) throw naoAchou; chamadas.push(`finish ${id}`); }, getNotificationHistory: async () => ({ notificationHistory: tem.includes('5') ? historico : [], hasMore: false }) });
  let naSteam = { orderid: '77', steamid: '7656', status: 'Approved', items: [{ itemid: '12', qty: '1', itemstatus: 'Approved' }, { itemid: '12', qty: '1', itemstatus: 'Approved' }] };
  const pedir = async (verbo, metodo) => { if (metodo.startsWith('Finalize')) { chamadas.push('finalize'); naSteam = { ...naSteam, status: 'Succeeded' }; throw new Error('resposta perdida'); } return { result: 'OK', params: metodo.startsWith('GetReport') ? { orders: [{ orderid: '77' }] } : naSteam }; };
  const sessao = { id: 'cs_1', status: 'complete', payment_status: 'unpaid', client_reference_id: 'caio', livemode: true, line_items: { data: [{ quantity: 2, price: { lookup_key: 'gemas_100' } }] }, payment_intent: { status: 'processing', latest_charge: { refunded: false } } };
  const stripe = { checkout: { sessions: { retrieve: async () => sessao, list: async () => ({ data: [sessao] }) } }, refunds: { list: async function* () { yield { payment_intent: 'pi_1' }; } } };

  const steam = lojaSteam({ pedir, appid: 480, contaDe: (id) => (id === '7656' ? 'davi' : null) });
  const loja = variasLojas({ google: lojaGoogle({ api, packageName: 'br.estudio.jogo', anuladas }), google_assinatura: lojaGoogleAssinatura({ api, packageName: 'br.estudio.jogo' }),
    apple: lojaApple({ ambientes: [{ cliente: cliente(['5', '6']), verificador: abrirJws }, { cliente: cliente(['1']), verificador: abrirJws }] }), steam, web: lojaStripe({ stripe }) });
  const livro = new LivroDeCompras({ loja, banco: new BancoNaMemoria(), catalogo: { gemas_100: { tipo: 'consumivel', da: { gemas: 100 } }, 12: { tipo: 'consumivel', da: { gemas: 10 } }, sem_anuncio: { tipo: 'permanente' }, vip: { tipo: 'assinatura' } } });
  await livro.processar('google:tk1'); await livro.processar('google:tk2'); await livro.processar('google_assinatura:s1'); await livro.processar('apple:1'); await livro.processar('apple:6'); await livro.processar('apple:5');
  igual(chamadas.sort(), ['acknowledge sem_anuncio', 'acknowledge vip', 'consume gemas_100', 'finish 1', 'finish 5'], 'consumível se consome, o resto se confirma, e a compra do sandbox é achada no segundo ambiente');
  ver((await livro.saldo('ana', 'gemas')) === 400 && (await livro.tem('ana', 'sem_anuncio')) && (await livro.tem('ana', 'vip')), `Google e Apple na mesma conta: ${await livro.saldo('ana', 'gemas')}`); ver(await livro.tem('bia', 'vip'), 'na carência da Apple, a assinatura ainda vale');
  naApple[6].revocationDate = Date.now(); await livro.processar('apple:5'); ver(!(await livro.tem('bia', 'vip')), 'as renovações da Apple viraram assinaturas separadas, e o reembolso só derrubou uma'); delete naApple[6].revocationDate;
  ver((await livro.processar('steam:77')).estado === 'pendente' && !chamadas.includes('finalize'), 'consultar não pode cobrar a pessoa'); await steam.cobrar('77').catch(() => { /* a resposta se perdeu, mas a Steam cobrou */ }); await livro.processar('steam:77');
  ver((await livro.saldo('davi', 'gemas')) === 20 && chamadas.filter((c) => c === 'finalize').length === 1, `item repetido em duas linhas, ou cobrança dupla na Steam: ${await livro.saldo('davi', 'gemas')}`);
  ver((await livro.processar('web:cs_1')).estado === 'pendente', 'boleto em aberto não é compra paga'); Object.assign(sessao, { payment_status: 'paid' }); await livro.processar('web:cs_1'); ver((await livro.saldo('caio', 'gemas')) === 200, 'boleto pago deveria entregar');
  nuvem.tk1 = g({}, { refundableQuantity: 2 }); naSteam = { ...naSteam, status: 'PartialRefund', items: [{ itemid: '12', qty: '1', itemstatus: 'Refunded' }, { itemid: '12', qty: '1', itemstatus: 'Succeeded' }] }; sessao.payment_intent.latest_charge.refunded = true;
  igual((await livro.revisar()).falhas, [], 'a revisão deveria passar por todas as lojas');
  ver((await livro.saldo('ana', 'gemas')) === 300 && !(await livro.tem('ana', 'sem_anuncio')) && (await livro.saldo('davi', 'gemas')) === 10 && (await livro.saldo('caio', 'gemas')) === 0, 'reembolso achado na revisão, sem nenhum aviso');
  ver(daSteam({ ...naSteam, status: 'Chargedback' }).situacao === 'desfeita' && daStripe({ ...sessao, status: 'expired', payment_status: 'unpaid', payment_intent: null }).situacao === 'desfeita', 'estorno da Steam e sessão vencida da Stripe');

  for (const chave of ['web:cs_1', 'steam:77']) ver((await loja.confirmar(chave, { consumir: true, produtos: [] }).then(() => 'ok', (e) => e.message)) === 'ok', 'Steam e Stripe não esperam confirmação, e o livro pode pedir mesmo assim');

  // Avisos: só dizem qual compra olhar
  const pubsub = (d) => ({ messageId: 'm1', data: Buffer.from(JSON.stringify(d)).toString('base64') });
  igual(await avisoDaGoogle(pubsub({ oneTimeProductNotification: { purchaseToken: 'x', notificationType: 1 } }), { anuladas }), { id: 'google:m1', token: 'google:x' }, 'aviso de compra avulsa');
  igual(await avisoDaGoogle(pubsub({ voidedPurchaseNotification: { purchaseToken: 'y', productType: 2, refundType: 1 } }), { anuladas }), { id: 'google:m1', token: 'google:y' }, 'aviso de reembolso'); ver(anuladas.has('y'), 'o reembolso total precisa ficar anotado');
  await avisoDaGoogle(pubsub({ voidedPurchaseNotification: { purchaseToken: 'z', productType: 2, refundType: 2 } }), { anuladas }); ver(!anuladas.has('z') && (await avisoDaGoogle(pubsub({ testNotification: {} }), { anuladas })) === null, 'reembolso parcial não anula a compra, e aviso de teste não é compra');
  igual(await avisoDaApple(historico[0].signedPayload, abrirJws), { id: 'apple:u1', token: 'apple:5' }, 'assinatura da Apple usa o id original');

  // Cada situação de cada loja, uma por uma
  const tabela = (loja, f, casos) => { for (const [estado, certo] of Object.entries(casos)) { let s; try { s = f(estado); } catch (e) { s = e.message; } ver(s === certo, `tabela de estados, ${loja} ${estado}: deveria ser ${certo}, e veio ${s}`); } };
  tabela('Google', (e) => daGoogle(g({ purchaseStateContext: { purchaseState: e } })).situacao, { PENDING: 'pendente', PURCHASED: 'paga', CANCELLED: 'desfeita' });
  tabela('Google, assinatura', (e) => daGoogleAssinatura(a(e), t0).situacao, { PENDING: 'pendente', PENDING_PURCHASE_CANCELED: 'desfeita', PENDING_PURCHASE_EXPIRED: 'desfeita', ACTIVE: 'paga', EXPIRED: 'paga' });
  tabela('Steam', (e) => daSteam({ ...naSteam, status: e }).situacao, { Init: 'pendente', Approved: 'pendente', Succeeded: 'paga', PartialRefund: 'paga', Failed: 'desfeita', Refunded: 'desfeita', Chargedback: 'desfeita', RefundedSuspectedFraud: 'desfeita', RefundedFriendlyFraud: 'desfeita' });
  const st = (extra, pi = {}) => daStripe({ ...sessao, status: 'complete', payment_status: 'unpaid', payment_intent: { status: 'processing', latest_charge: null, ...pi }, ...extra }).situacao;
  tabela('Stripe', (e) => ({ aberta: () => st({ status: 'open', payment_intent: null }), boleto: () => st({}), boletoVencido: () => st({}, { status: 'requires_payment_method' }), cancelada: () => st({}, { status: 'canceled' }), vencida: () => st({ status: 'expired', payment_intent: null }), paga: () => st({ payment_status: 'paid' }), cupom: () => st({ payment_status: 'no_payment_required', payment_intent: null }), devolvida: () => st({ payment_status: 'paid' }, { latest_charge: { refunded: true } }) })[e](),
    { aberta: 'pendente', boleto: 'pendente', boletoVencido: 'desfeita', cancelada: 'desfeita', vencida: 'desfeita', paga: 'paga', cupom: 'paga', devolvida: 'desfeita' });
  const ap = (extra) => daApple({ transactionId: '20', type: 'Consumable', productId: 'gemas_100', environment: 'Production', ...extra });
  tabela('Apple', (e) => ap({ comum: {}, devolvida: { revocationDate: 1, revocationType: 'REFUND_FULL' }, antiga: { revocationDate: 1 }, familia: { revocationDate: 1, revocationType: 'FAMILY_REVOKE' }, parcial: { revocationDate: 1, revocationType: 'REFUND_PRORATED', revocationPercentage: 40000 }, trocada: { isUpgraded: true }, assinaturaParcial: { type: 'Auto-Renewable Subscription', revocationDate: 1, revocationType: 'REFUND_PRORATED', revocationPercentage: 40000 } }[e]).situacao,
    { comum: 'paga', devolvida: 'desfeita', antiga: 'desfeita', familia: 'desfeita', parcial: 'paga', trocada: 'desfeita', assinaturaParcial: 'desfeita' });
  ver(daGoogle(g({ testPurchaseContext: {} })).teste && !daGoogle(g()).teste && daGoogleAssinatura(a('ACTIVE', { testPurchase: {} })).teste && ap({ environment: 'Sandbox' }).teste && !ap({}).teste && daStripe({ ...sessao, livemode: false }).teste, 'compra de teste passou por compra de verdade');

  // Assinatura da Google: troca de plano, volta pela Play Store e reembolso sem aviso
  const daqui = Date.now(), sub = (produto, conta, extra = {}) => a('ACTIVE', { startTime: iso(daqui), lineItems: [{ productId: produto, expiryTime: iso(daqui + 300 * DIA) }], externalAccountIdentifiers: conta ? { obfuscatedExternalAccountId: conta } : undefined, ...extra });
  const subs = { mes: sub('vip', 'ana'), ano: sub('vip_ano', null, { linkedPurchaseToken: 'mes', subscriptionState: 'SUBSCRIPTION_STATE_PENDING' }), volta: sub('vip', null, { outOfAppPurchaseContext: { expiredExternalAccountIdentifiers: { obfuscatedExternalAccountId: 'bia' }, expiredPurchaseToken: 'x' } }), volta2: sub('vip', null, { outOfAppPurchaseContext: { expiredPurchaseToken: 'dela' } }), dela: sub('vip', 'caio') };
  const apiSubs = { purchases: { subscriptionsv2: { get: async ({ token }) => { if (!subs[token]) throw new Error(`${token} não é assinatura`); return { data: subs[token] }; } }, subscriptions: { acknowledge: async () => {} }, voidedpurchases: { list: async ({ type = 0 }) => ({ data: { voidedPurchases: [{ purchaseToken: 'gemas' }, ...(type === 1 ? [{ purchaseToken: 'ano' }] : [])] } }) } } };
  const planos = new LivroDeCompras({ loja: variasLojas({ google_assinatura: lojaGoogleAssinatura({ api: apiSubs, packageName: 'x' }) }), banco: new BancoNaMemoria(), catalogo: { vip: { tipo: 'assinatura' }, vip_ano: { tipo: 'assinatura' } } });
  await planos.processar('google_assinatura:mes'); await planos.processar('google_assinatura:ano'); const antes = await planos.tem('ana', 'vip'); subs.ano = { ...subs.ano, subscriptionState: 'SUBSCRIPTION_STATE_ACTIVE' }; await planos.processar('google_assinatura:ano');
  ver(antes && (await planos.tem('ana', 'vip_ano')) && !(await planos.tem('ana', 'vip')), 'a troca de plano da Google não achou o dono, somou os dois ou cortou o velho antes de pagar');
  const donos = []; for (const x of ['volta', 'dela', 'volta2']) donos.push((await planos.processar(`google_assinatura:${x}`)).conta); igual(donos, ['bia', 'caio', 'caio'], 'quem voltou a assinar pela Play Store ficou sem dono');
  subs.ano = { ...subs.ano, subscriptionState: 'SUBSCRIPTION_STATE_EXPIRED' }; igual((await planos.revisar()).falhas, [], 'a lista da Google mistura avulsa e assinatura'); ver(!(await planos.tem('ana', 'vip_ano')), 'a assinatura devolvida sem aviso continuou valendo');

  // App Store: app ainda não publicado, compra restaurada, reembolso parcial e conta com outro nome
  const semLoja = (codigo) => async () => { throw Object.assign(new Error(''), { httpStatusCode: codigo, apiError: null }); }, fora = (codigo) => ({ cliente: { getTransactionInfo: semLoja(codigo), finishTransaction: semLoja(codigo), getNotificationHistory: semLoja(codigo) }, verificador: abrirJws });
  Object.assign(naApple, { 20: { transactionId: '20', originalTransactionId: '20', type: 'Non-Consumable', productId: 'sem_anuncio' }, 21: { transactionId: '21', originalTransactionId: '20', type: 'Non-Consumable', productId: 'sem_anuncio' }, 30: { transactionId: '30', originalTransactionId: '30', type: 'Consumable', productId: 'gemas_100', appAccountToken: '7E3FB20B-0000-4000-8000-000000000001' } });
  const sandbox = { cliente: cliente(['5', '6', '20', '21', '30']), verificador: abrirJws }, livroApple = (ambientes, contaDe) => new LivroDeCompras({ loja: variasLojas({ apple: lojaApple({ ambientes, contaDe }) }), banco: new BancoNaMemoria(), catalogo: { gemas_100: { tipo: 'consumivel', da: { gemas: 100 } }, sem_anuncio: { tipo: 'permanente' }, vip: { tipo: 'assinatura' } } });
  const tentar = (p) => p.catch((e) => ({ erro: e.message })), novo = livroApple([fora(401), sandbox]), entrou = await tentar(novo.processar('apple:20', 'ana')); naApple[6].expiresDate = Date.now() + DIA; const visto = await novo.revisar();
  ver(entrou.estado === 'confirmada' && !visto.falhas.length && (await novo.tem('bia', 'vip')), `app que ainda não foi publicado: a produção responde 401, e a compra do sandbox se perdeu: ${JSON.stringify([entrou, visto])}`);
  const caida = livroApple([fora(500), sandbox]), chaveRuim = livroApple([fora(401), fora(401)]), queixas = [(await caida.revisar()).falhas[0], (await chaveRuim.revisar()).falhas[0], (await tentar(chaveRuim.processar('apple:20'))).erro];
  ver(/500/.test(queixas[0]) && /401/.test(queixas[1]) && /401/.test(queixas[2]) && (await caida.tem('bia', 'vip')), `produção fora do ar ou chave recusada precisa aparecer na revisão, sem esconder o sandbox: ${queixas}`);
  ver(!(await tentar(novo.processar('apple:21', 'caio'))).minha && (await tentar(novo.processar('apple:21', 'ana'))).minha && !(await novo.tem('caio', 'sem_anuncio')), 'a compra restaurada valeu para duas contas');
  naApple[20].revocationDate = 1; await tentar(novo.processar('apple:21')); ver(!(await novo.tem('ana', 'sem_anuncio')), 'a compra restaurada sobreviveu ao reembolso da original');
  const conta = async (contaDe) => { const l = livroApple([sandbox], contaDe); return [await l.processar('apple:30', 'k3f9'), l]; }, [semTraduzir] = await conta(), [traduzida, lt] = await conta((uuid) => (uuid === '7e3fb20b-0000-4000-8000-000000000001' ? 'k3f9' : null)), [sumida] = await conta(async () => null);
  ver(semTraduzir.conta === '7e3fb20b-0000-4000-8000-000000000001' && !semTraduzir.minha && traduzida.minha && sumida.minha, 'o UUID da loja não virou a conta do jogo');
  Object.assign(naApple[30], { revocationDate: 1, revocationType: 'REFUND_PRORATED', revocationPercentage: 40000 }); await lt.processar('apple:30'); await lt.processar('apple:30'); ver((await lt.saldo('k3f9', 'gemas')) === 60, `a Apple devolveu 40% do dinheiro, e deveriam sobrar 60 gemas: ${await lt.saldo('k3f9', 'gemas')}`);

  if (erros.length) { console.error(erros.map((e) => `FALHOU ${e}`).join('\n')); process.exit(1); }
  console.log('OK: Google, Apple, Steam e Stripe chegam ao livro no mesmo formato, com reembolso, carência e resposta perdida');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--teste')) await teste();
  else console.log('Módulo do servidor: import { variasLojas, lojaGoogle, lojaApple, lojaSteam, lojaStripe } from "./lojas.mjs".');
}
