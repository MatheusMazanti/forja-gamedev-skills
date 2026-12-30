# O servidor que entrega e desfaz a compra

**Prova:** executado no Node 22, contra lojas de mentira: `compras.mjs`, `banco-sqlite.mjs` e `lojas.mjs`, todos com `--teste`. Nomes de método e de campo conferidos em 30/12/2026, com o TypeScript, contra os pacotes oficiais da Google, da Apple e da Stripe. **Nada rodou contra uma loja de verdade:** faça a compra de teste de [lojas.md](lojas.md) antes de confiar.

## Precisa de servidor?

| O jogo | Guarde o saldo |
|---|---|
| sozinho, sem ranking que importe, sem conta | no aparelho, com o id da compra junto (`godot.md` e `unity.md` têm o código) |
| com conta, ranking, troca entre jogadores, dois aparelhos ou assinatura | no servidor |

No aparelho, quem mexe no save ganha gemas, e o reembolso de consumível passa sem ninguém ver. É um risco aceitável em jogo sozinho.

## Os quatro arquivos

| Arquivo | O que faz |
|---|---|
| [scripts/compras.mjs](../scripts/compras.mjs) | `LivroDeCompras`: estados, entrega única, reembolso, revisão, gasto |
| [scripts/banco-sqlite.mjs](../scripts/banco-sqlite.mjs) | as tabelas e as transações, em um arquivo |
| [scripts/lojas.mjs](../scripts/lojas.mjs) | Google, Apple, Steam e Stripe no mesmo formato |
| [scripts/loja-falsa.mjs](../scripts/loja-falsa.mjs) | a loja de mentira, para os testes do seu servidor |

Copie os quatro. Se o seu banco é outro, escreva uma classe com `proximo()` e `transacao(fn)`, e as mesmas funções dentro de `t`. Depois rode `await provar(criar)`, de `compras.mjs`: são as mesmas provas, e `erros` precisa voltar vazio. `criar()` devolve um banco **vazio a cada chamada**; em um banco de verdade, um schema novo por vez. Em Postgres, `ler` precisa de `SELECT ... FOR UPDATE`, e `proximo` é uma `SEQUENCE`.

## Ligar

Não executado aqui com contas de verdade; confirme na sua versão. Os tipos dos pacotes `@googleapis/androidpublisher` 42.5.0 e `@apple/app-store-server-library` 4.0.0 (que pede Node 22) aceitam este código:

```js
import { readFileSync } from 'node:fs';
import { androidpublisher, auth } from '@googleapis/androidpublisher';
import { AppStoreServerAPIClient, SignedDataVerifier, Environment } from '@apple/app-store-server-library';
import { LivroDeCompras } from './compras.mjs';
import { BancoSqlite } from './banco-sqlite.mjs';
import { variasLojas, lojaGoogle, lojaGoogleAssinatura, lojaApple } from './lojas.mjs';

const packageName = 'br.estudio.jogo', { APPLE_KEY, APPLE_KEY_ID, APPLE_ISSUER, APPLE_APP_ID } = process.env;
const api = androidpublisher({ version: 'v3', auth: new auth.GoogleAuth({ scopes: ['https://www.googleapis.com/auth/androidpublisher'] }) });
const raizes = [readFileSync('AppleRootCA-G3.cer')]; // de apple.com/certificateauthority
const ambientes = [Environment.PRODUCTION, Environment.SANDBOX].map((ambiente) => ({
  cliente: new AppStoreServerAPIClient(APPLE_KEY, APPLE_KEY_ID, APPLE_ISSUER, packageName, ambiente),
  verificador: new SignedDataVerifier(raizes, true, ambiente, packageName, ambiente === Environment.PRODUCTION ? Number(APPLE_APP_ID) : undefined),
}));

export const banco = new BancoSqlite('compras.db');
export const livro = new LivroDeCompras({ banco, catalogo: JSON.parse(readFileSync('catalogo.json', 'utf8')), loja: variasLojas({
  google: lojaGoogle({ api, packageName, anuladas: banco.anuladas }),
  google_assinatura: lojaGoogleAssinatura({ api, packageName }),
  apple: lojaApple({ ambientes }),
}) });

async function revisar() {
  try { const r = await livro.revisar(); if (r.falhas.length || r.emRisco.length) console.error('compras para olhar:', r); } // troque por algo que chegue a uma pessoa
  catch (e) { console.error('a revisão não rodou:', e); } // sem isto, um erro aqui derruba o servidor
}
revisar(); setInterval(revisar, 3600e3); // já ao subir: o que ficou aberto com o servidor fora não espera 1 hora
```

**A conta é o mesmo texto em três lugares:** na sessão, no `appAccountToken` da Apple e no `obfuscatedAccountId` da Google. A Apple só aceita **UUID**, e aqui ele chega em **minúsculas**. Se forem diferentes, o crédito vai para uma conta em que ninguém entra, e o livro responde `confirmada`. A conta do seu jogo não é um UUID em minúsculas? Crie um para cada conta, mande esse pelas lojas e traduza na volta: `lojaApple({ ambientes, contaDe: async (uuid) => contaDoUuid(uuid) })`, e o mesmo em `lojaGoogle` e `lojaGoogleAssinatura`. `contaDoUuid` é sua, e devolve `null` se não achar: a compra fica com quem a trouxer, ou em `sem_dono`.

A chave da Google é uma conta de serviço com acesso no Play Console, em `GOOGLE_APPLICATION_CREDENTIALS`. A da Apple sai de *Users and Access > Integrations > In-App Purchase*. As duas ficam só no servidor.

## As rotas

| Rota | Quem chama | Confira antes | Faça | Responda |
|---|---|---|---|---|
| `POST /compras` | o jogo, com a sessão | a sessão é válida; no máximo 20 chaves por pedido (ponto de partida) | `livro.processar(chave, conta)`. A chave é a loja mais o token: `google:`, `google_assinatura:` ou `apple:` | o `estado`, `minha` e o saldo novo. O jogo só confirma na loja com `entregue` ou `confirmada`. `minha: false` é compra de outra conta do jogo: diga isso na tela |
| `POST /avisos/google` | Pub/Sub, por push | o token de autenticação do push | `avisoDaGoogle(corpo.message, { anuladas: banco.anuladas })` e depois `livro.aviso()` | 200 no fim; 500 se deu erro |
| `POST /avisos/apple` | App Store Server Notifications V2 | a assinatura (quem confere é `avisoDaApple`, com o verificador do ambiente) | `livro.aviso()` | 200 no fim; 500 se deu erro |
| `POST /avisos/stripe` | Stripe | `stripe.webhooks.constructEvent`, com o corpo **cru**, antes de virar JSON | veja [web.md](web.md) | 200 no fim; 500 se deu erro |
| `POST /gastar` | o jogo, com a sessão | o preço vem do **seu** catálogo | `livro.gastar(conta, 'gemas', preco, pedido, { [item]: 1 })` | `true` ou `false`, e os saldos, com o do item |

`avisoDaGoogle` e `avisoDaApple` devolvem `null` no aviso que não é de compra, como o de teste. Passe assim mesmo: `livro.aviso(null)` devolve `ignorado`, e a resposta é 200.

**O `true` de `gastar` não é ordem para entregar.** Ele também responde a pedido repetido, e quem altera o jogo repete quantos quiser. O item entra no livro junto com o gasto, uma vez, e o que a pessoa tem é `livro.saldo(conta, item)`.

**Responder 200 antes de terminar é como se perde compra:** a loja entende que você recebeu e não repete. A Apple tenta de novo cinco vezes, 1, 12, 24, 48 e 72 horas depois da anterior, [e só em produção](https://developer.apple.com/documentation/appstoreservernotifications/responding-to-app-store-server-notifications) (aberta em 30/12/2026).

## Ligar os avisos

- **Google:** crie o tópico no Pub/Sub e informe-o no Play Console. Marque **assinaturas, compras anuladas e todos os produtos avulsos**: a compra avulsa [não avisa por padrão](https://developer.android.com/google/play/billing/lifecycle/one-time) (aberta em 30/12/2026). Dá para mandar as compras de teste a [outro tópico](https://developer.android.com/google/play/billing/rtdn-reference).
- **Apple:** em App Store Connect, uma URL para produção e outra para sandbox, com a **versão 2**. Peça um aviso `TEST` pela API e veja a resposta; antes de o app ser publicado, só no sandbox ([passos](https://developer.apple.com/documentation/appstoreservernotifications/enabling-app-store-server-notifications), aberta em 30/12/2026).
- O aviso repete, chega fora de ordem e às vezes se perde. Por isso ele nunca é a prova: ele só diz qual compra consultar.

## As tabelas (testadas em `banco-sqlite.mjs`)

```js scripts/banco-sqlite.mjs#tabelas
const TABELAS = `
CREATE TABLE IF NOT EXISTS compras (
  token         TEXT PRIMARY KEY,           -- "google:..." ou "apple:...": é a chave única que impede a entrega dupla
  conta         TEXT,
  estado        TEXT NOT NULL,
  vez           INTEGER NOT NULL,           -- ordem da consulta à loja; resposta com vez menor é velha
  itens         TEXT NOT NULL,              -- JSON: { produto: { tipo, entregue, da } }
  consumir      INTEGER NOT NULL,
  confirmada    INTEGER NOT NULL,
  confirmarAte  INTEGER,                    -- ms; na Google, 3 dias depois do pagamento
  ate           INTEGER NOT NULL,           -- ms; fim do período pago da assinatura
  substituida   INTEGER NOT NULL,
  teste         INTEGER NOT NULL,           -- compra de teste: fora da receita
  desde         INTEGER NOT NULL            -- ms; depois de 60 dias em aberto, a revisão desiste
);
CREATE INDEX IF NOT EXISTS compras_conta ON compras (conta);
CREATE INDEX IF NOT EXISTS compras_estado ON compras (estado, ate);
CREATE TABLE IF NOT EXISTS linhas (         -- só se acrescenta: a soma é o saldo, e o histórico explica qualquer reclamação
  id      INTEGER PRIMARY KEY,
  conta   TEXT NOT NULL,
  moeda   TEXT NOT NULL,
  quanto  INTEGER NOT NULL,                 -- negativo no gasto e no reembolso
  token   TEXT REFERENCES compras (token) DEFERRABLE INITIALLY DEFERRED,
  pedido  TEXT UNIQUE,                      -- gasto:conta:id do toque no botão, ou premio:id que veio de fora
  em      INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS linhas_conta ON linhas (conta, moeda);
CREATE TABLE IF NOT EXISTS avisos (id TEXT PRIMARY KEY, em INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS anuladas (token TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS contador (n INTEGER NOT NULL);
INSERT INTO contador SELECT 0 WHERE NOT EXISTS (SELECT 1 FROM contador);`;
```

## Reembolso: decida antes

O livro tira o que foi dado, e o saldo pode ficar negativo. É o que a [página de fraude da Google](https://developer.android.com/google/play/billing/security) (aberta em 30/12/2026) sugere: com saldo negativo, a pessoa não gasta até voltar ao zero. O que fazer além disso é decisão sua:

- **Uma vez:** só explique na tela, sem acusar. Pode ter sido a mãe, o banco ou um engano.
- **Várias vezes, sempre depois de gastar:** desligue a compra para a conta e olhe com uma pessoa.
- **Item que já foi trocado com outro jogador:** tirar de quem comprou de boa-fé é pior que o prejuízo. Segure a troca do que acabou de ser comprado; a Steam pede [72 horas](https://partner.steamgames.com/doc/features/microtransactions) (aberta em 30/12/2026).

A Apple pode [desfazer um reembolso](https://developer.apple.com/documentation/appstoreservernotifications/notificationtype) (`REFUND_REVERSED`, aberta em 30/12/2026), e o item precisa voltar. O livro já faz isso: ele olha a situação de agora, e não o nome do aviso.

**Parte do dinheiro.** A Apple pode devolver [só uma porcentagem](https://developer.apple.com/documentation/appstoreserverapi/revocationpercentage) (aberta em 30/12/2026). Com 40% de volta, o livro tira 40% das gemas daquela compra, o item permanente fica e a assinatura acaba. Se a sua regra é outra, mude em `daApple`.

Na Google, devolver dinheiro por gentileza e deixar o item com a pessoa é `orders.refund` **sem** `revoke`. Para tirar o item, `revoke=true`, e chega aviso.

## Pagou e não recebeu

A pessoa reclama, e a revisão não acusou nada. Peça o **número do pedido**, que vem no e-mail da loja, e ache a chave (nomes conferidos nos pacotes; não executado aqui, confirme na sua versão):

| Loja | Do número do pedido à chave |
|---|---|
| Google | `(await api.orders.get({ packageName, orderId })).data.purchaseToken`, com `google:` ou `google_assinatura:` na frente |
| Apple | `cliente.lookUpOrderId(orderId)`, [só com o cliente de produção](https://developer.apple.com/documentation/appstoreserverapi/look-up-order-id). Cada item de `signedTransactions` passa por `verificador.verifyAndDecodeTransaction`, e a chave é `apple:` com o `originalTransactionId` |
| Steam e Stripe | o pedido é seu: `steam:` com o `orderid`, `web:` com o id da sessão |

Chame primeiro `livro.processar(chave)`, sem conta. Se faltava entregar, entrega; se já tinha entregado, nada muda. O `estado` diz a causa:

- `confirmada`, com outra `conta`: a pessoa comprou em outra conta do jogo.
- `sem_dono`: confira o recibo e chame de novo com a conta dela. Quem vier primeiro fica com a compra.
- `desconhecida`: falta o produto no catálogo. `pendente`: ainda não caiu. `desfeita`: o dinheiro voltou.

Vale também para o consumível que o iPhone já terminou: a Apple [responde por ele](https://developer.apple.com/documentation/appstoreserverapi/get-transaction-info) (páginas abertas em 30/12/2026).

## Só do servidor

- **Compra recusada por fraude:** não deixe os 3 dias correrem. A Google pede [reembolso na hora](https://developer.android.com/google/play/billing/integrate) (aberta em 30/12/2026), com `orders.refund` e `revoke=true`: o prazo que vence parece falha sua.
- **`emRisco` na revisão** é alarme de verdade: falta menos de um dia para a Google devolver o dinheiro e tirar o item. As causas comuns são credencial vencida, produto criado na loja e esquecido no catálogo, e compra sem conta.
- **Use `purchaseToken`, e nunca `orderId`, como chave.** Compra com código promocional [não tem `orderId`](https://developer.android.com/google/play/billing/security) (aberta em 30/12/2026).
- **Compra de teste na produção:** TestFlight compra sempre no sandbox, e quem revisa o app também (esta segunda parte é conhecimento). Bloquear reprova o app; liberar para todos dá gema de graça a quem está no TestFlight. Passe `aceitaTeste: (conta) => ...` com a conta que você deu à revisão e as da equipe.
- **Mudou o pacote de 100 para 120 gemas?** O reembolso da compra antiga tira 100. O livro guarda o que cada compra valia no dia.
- **Tirou o produto da loja?** Deixe no catálogo do servidor. A compra que ele já viu se resolve sozinha, até no reembolso; a que ainda vai chegar, sem catálogo, vira `desconhecida`.
- **A mesma pessoa em duas contas do jogo.** A compra fica com a primeira. Tenha um jeito de o suporte transferir, com registro de quem pediu.
