# Compra no app com Unity IAP

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) ou mais nova, com o pacote `com.unity.purchasing` **5.6.2**.

| Arquivo | O que faz | Conferido |
|---|---|---|
| `BalcaoDeCompras.cs` | o estado de cada botão, e quando dá para confirmar | compilado e testado |
| `CarteiraNoAparelho.cs` | jogo sem servidor: crédito e id da compra no mesmo save | compilado e testado |
| `LojaDaUnity.cs` | liga os dois ao Unity IAP | compilado contra os nomes da documentação 5.6 |

Os testes estão em [demo/unity/ComprasTestes.cs](../demo/unity/ComprasTestes.cs) e servem no Edit Mode do seu projeto.

## Versão

- **5.6.2 ou mais nova.** Até a 5.6.1, uma compra que não passou na verificação do StoreKit podia chegar a `OnPurchasePending` como se fosse boa ([lista de mudanças](https://docs.unity3d.com/Packages/com.unity.purchasing@5.6/changelog/CHANGELOG.html), aberta em 30/12/2026).
- A 4.13 e as anteriores trazem a Billing Library 7 ou mais velha, e o Google Play já não aceita. A 4.14 e a 4.15 entram até 31/08/2027.
- `IStoreListener`, `ConfigurationBuilder` e `ProcessPurchase` são da versão 4. Exemplo com eles é antigo.
- A 5.5 trouxe o `PurchasingController`, para vender por várias lojas ao mesmo tempo. Para App Store e Google Play, o `StoreController` daqui basta.

## O balcão

```csharp demo/unity/BalcaoDeCompras.cs#balcao
using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

public enum SituacaoDaCompra { Livre, Abrindo, EsperandoPagamento, Entregando, Comprado }

/// Falhou: não confirme, e tente de novo com a mesma ordem. DeOutraConta: o servidor diz que a compra é de outra conta do jogo; não confirme nem insista.
public enum Entrega { Falhou, Entregue, DeOutraConta }

/// Onde o crédito é gravado. Entregue só depois de estar no disco ou no servidor. A mesma transação pode chegar duas vezes.
public interface ICarteira { Task<Entrega> Creditar(string transacao, string produto, int quantidade); }

/// O estado de cada produto na tela, e a regra de quando a compra pode ser confirmada na loja. Sem nada da Unity.
public sealed class BalcaoDeCompras
{
    sealed class Linha { public bool consumivel; public SituacaoDaCompra situacao; }

    readonly Dictionary<string, Linha> linhas = new Dictionary<string, Linha>();
    readonly HashSet<string> emAndamento = new HashSet<string>();
    readonly ICarteira carteira;

    public event Action<string, SituacaoDaCompra> Mudou;

    /// jaTem: os permanentes que o save conhece. Sem isso, quem abre o jogo sem internet perde o que comprou.
    public BalcaoDeCompras(IEnumerable<KeyValuePair<string, bool>> produtoEConsumivel, ICarteira carteira, ICollection<string> jaTem = null)
    {
        this.carteira = carteira;
        foreach (var p in produtoEConsumivel)
            linhas[p.Key] = new Linha { consumivel = p.Value, situacao = jaTem != null && jaTem.Contains(p.Key) ? SituacaoDaCompra.Comprado : SituacaoDaCompra.Livre };
    }

    public bool Conhece(string produto) => linhas.ContainsKey(produto);
    public SituacaoDaCompra Situacao(string produto) => linhas.TryGetValue(produto, out var l) ? l.situacao : SituacaoDaCompra.Livre;

    /// Chame no toque do botão. false: já há uma compra deste produto em andamento, ou a pessoa já tem.
    public bool Abrir(string produto)
    {
        if (!linhas.TryGetValue(produto, out var l) || l.situacao != SituacaoDaCompra.Livre) return false;
        Mudar(produto, SituacaoDaCompra.Abrindo);
        return true;
    }

    public void Falhou(string produto) { if (Situacao(produto) == SituacaoDaCompra.Abrindo) Mudar(produto, SituacaoDaCompra.Livre); }
    public void EsperarPagamento(string produto) => Mudar(produto, SituacaoDaCompra.EsperandoPagamento);
    public void Devolvida(string produto) { if (Situacao(produto) == SituacaoDaCompra.Comprado) Mudar(produto, SituacaoDaCompra.Livre); }

    /// Permanente que a loja lista como confirmado: aparelho novo ou "Restaurar compras". Passa pela carteira, senão some na próxima abertura sem internet.
    public Task<Entrega> JaTem(string transacao, string produto) => linhas.TryGetValue(produto, out var l) && !l.consumivel ? Entregar(transacao, produto, 1) : Task.FromResult(Entrega.Entregue);

    /// Depois de listar as compras: a que esperava pagamento e saiu da lista foi recusada, ou venceu.
    public void SoltarPendentes(ICollection<string> aindaNaLoja)
    {
        foreach (var p in linhas.Where(l => l.Value.situacao == SituacaoDaCompra.EsperandoPagamento && !aindaNaLoja.Contains(l.Key)).Select(l => l.Key).ToList()) Mudar(p, SituacaoDaCompra.Livre);
    }

    /// Confirme na loja só com Entregue.
    public async Task<Entrega> Entregar(string transacao, string produto, int quantidade)
    {
        if (string.IsNullOrEmpty(transacao) || !linhas.TryGetValue(produto, out var linha)) return Entrega.Falhou; // produto que esta versão não conhece
        if (!emAndamento.Add(transacao)) return Entrega.Falhou; // a mesma compra chegou outra vez enquanto o servidor responde
        if (linha.situacao != SituacaoDaCompra.Comprado) Mudar(produto, SituacaoDaCompra.Entregando); // conferir o que a pessoa já tem não pode ligar o anúncio dela
        var saida = Entrega.Falhou;
        try { saida = await carteira.Creditar(transacao, produto, quantidade); }
        catch (Exception) { /* sem rede: igual a não gravou */ }
        finally { emAndamento.Remove(transacao); }
        if (saida == Entrega.Entregue) Mudar(produto, linha.consumivel ? SituacaoDaCompra.Livre : SituacaoDaCompra.Comprado);
        if (saida == Entrega.DeOutraConta) Mudar(produto, SituacaoDaCompra.Livre);
        return saida;
    }

    void Mudar(string produto, SituacaoDaCompra nova)
    {
        if (!linhas.TryGetValue(produto, out var l) || l.situacao == nova) return;
        l.situacao = nova;
        Mudou?.Invoke(produto, nova);
    }
}
```

## A carteira no aparelho

```csharp demo/unity/CarteiraNoAparelho.cs#carteira
using System;
using System.Collections.Generic;
using System.Threading.Tasks;

/// O que vai para o save: o crédito e o id da compra juntos.
[Serializable]
public sealed class DadosDaCarteira
{
    public int gemas;
    public List<string> transacoes = new List<string>();
    public List<string> permanentes = new List<string>();
}

/// Para jogo sem servidor. gravar recebe os dados e devolve false se o disco recusou (use a gravação atômica de save-system).
public sealed class CarteiraNoAparelho : ICarteira
{
    readonly Func<DadosDaCarteira, bool> gravar;
    readonly IReadOnlyDictionary<string, int> gemasPorProduto; // o que não está aqui é permanente
    public DadosDaCarteira Dados { get; private set; }

    public CarteiraNoAparelho(DadosDaCarteira dados, IReadOnlyDictionary<string, int> gemasPorProduto, Func<DadosDaCarteira, bool> gravar)
    {
        Dados = dados; this.gemasPorProduto = gemasPorProduto; this.gravar = gravar;
    }

    public Task<Entrega> Creditar(string transacao, string produto, int quantidade)
    {
        if (Dados.transacoes.Contains(transacao)) return Task.FromResult(Entrega.Entregue); // já creditada: faltou só confirmar na loja
        var novo = new DadosDaCarteira { gemas = Dados.gemas, transacoes = new List<string>(Dados.transacoes) { transacao }, permanentes = new List<string>(Dados.permanentes) };
        if (gemasPorProduto.TryGetValue(produto, out var gemas)) novo.gemas += gemas * quantidade;
        else if (!novo.permanentes.Contains(produto)) novo.permanentes.Add(produto);
        if (!gravar(novo) || !gravar(novo)) return Task.FromResult(Entrega.Falhou); // duas vezes: a cópia de segurança também precisa conhecer a compra
        Dados = novo;
        return Task.FromResult(Entrega.Entregue);
    }

    /// Reembolso de um permanente. O id da compra fica: se ela aparecer de novo, não credita.
    public bool Retirar(string produto)
    {
        var novo = new DadosDaCarteira { gemas = Dados.gemas, transacoes = Dados.transacoes, permanentes = Dados.permanentes.FindAll(p => p != produto) };
        if (!gravar(novo) || !gravar(novo)) return false;
        Dados = novo;
        return true;
    }
}
```

Com servidor, escreva outra `ICarteira`: `Creditar` manda a chave que recebeu (`google:...`, `google_assinatura:...` ou `apple:...`) para `POST /compras` ([servidor.md](servidor.md)). Devolva `DeOutraConta` se vier `minha: false`, `Entregue` com o estado `entregue` ou `confirmada`, e `Falhou` em todo o resto, inclusive resposta que não é JSON.

**Para esconder anúncio, leia `Balcao.Situacao("sem_anuncio") == SituacaoDaCompra.Comprado`.** Servidor fora do ar não muda isso.

## O componente

Não executado aqui; confirme na sua versão. Ponha em um objeto da primeira cena, preencha os ids e chame `Iniciar` depois de carregar o save.

```csharp demo/unity/LojaDaUnity.cs#loja
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Purchasing;

/// Liga o BalcaoDeCompras ao Unity IAP. Um objeto só, na primeira cena, vivo até o jogo fechar.
public sealed class LojaDaUnity : MonoBehaviour
{
    [Serializable] public struct Item { public string id; public ProductType tipo; }

    [SerializeField] List<Item> itens = new List<Item>(); // os ids criados no Play Console e no App Store Connect
    [SerializeField] float esperaParaRepetir = 5f;        // s

    readonly Dictionary<string, PendingOrder> pagas = new Dictionary<string, PendingOrder>(); // guardadas até a loja confirmar
    StoreController loja;
    bool pronta, buscaMarcada;

    public BalcaoDeCompras Balcao { get; private set; }
    public event Action Pronta;           // já dá para mostrar os preços
    public event Action<string> Aviso;
    public event Action<string> Devolvida; // reembolso visto no aparelho: tire o item do save (CarteiraNoAparelho.Retirar)

    /// conta: um Guid só do jogo, igual em todo aparelho da pessoa. Nunca e-mail ou nome.
    public void Iniciar(ICarteira carteira, Guid conta, ICollection<string> jaTem)
    {
        DontDestroyOnLoad(gameObject); // se a cena leva este objeto, ninguém mais recebe nem confirma compra
        Balcao = new BalcaoDeCompras(itens.ToDictionary(i => i.id, i => i.tipo == ProductType.Consumable), carteira, jaTem);
        loja = UnityIAPServices.StoreController();

        // Tudo ligado antes do Connect: a compra que ficou de outra sessão chega logo depois.
        loja.OnStoreDisconnected += f => { Debug.LogWarning($"loja fora do ar: {f.Message}"); if (f.IsRetryable) StartCoroutine(Depois(Conectar)); };
        loja.OnProductsFetched += _ => { pronta = true; Pronta?.Invoke(); loja.FetchPurchases(); };
        loja.OnProductsFetchFailed += f => Debug.LogWarning($"produto não veio: {string.Join(", ", f.FailedFetchProducts.Select(p => p.id))}");
        loja.OnPurchasesFetched += Listou;
        loja.OnPurchasesFetchFailed += f => Debug.LogWarning($"compras não vieram: {f.Message}");
        loja.OnPurchasePending += Paga;
        loja.OnPurchaseDeferred += o => Balcao.EsperarPagamento(Produto(o));
        loja.OnPurchaseFailed += NaoPassou;
        loja.OnPurchaseConfirmed += Confirmou;
        loja.GooglePlayStoreExtendedService?.SetObfuscatedAccountId(conta.ToString()); // o mesmo texto nas duas lojas: o servidor compara
        loja.AppleStoreExtendedService?.SetAppAccountToken(conta);
        if (loja.AppleStoreExtendedPurchaseService != null) loja.AppleStoreExtendedPurchaseService.OnEntitlementRevoked += id => { Balcao.Devolvida(id); Devolvida?.Invoke(id); };
        Conectar();
    }

    async void Conectar()
    {
        await loja.Connect();
        loja.FetchProducts(itens.Select(i => new ProductDefinition(i.id, i.tipo)).ToList());
    }

    void OnApplicationPause(bool pausou) { if (!pausou && pronta) loja.FetchPurchases(); } // pagou, ou o responsável aprovou, com o jogo em segundo plano

    public string Preco(string id) => loja?.GetProductById(id)?.metadata.localizedPriceString ?? ""; // o texto da loja, na moeda da pessoa
    public void Comprar(string id) { if (loja != null && Balcao.Abrir(id)) loja.PurchaseProduct(id); }
    public void Restaurar() => loja?.RestoreTransactions((ok, erro) => Aviso?.Invoke(ok ? "Compras conferidas." : "Não deu para conferir agora.")); // botão obrigatório na App Store

    /// Na Unity, "pending" é paga e à sua espera. A que ainda não foi paga é a "deferred".
    async void Paga(PendingOrder ordem)
    {
        var item = ordem.CartOrdered.Items()[0];
        if (!Balcao.Conhece(item.Product.definition.id)) { Debug.LogWarning($"produto que esta versão não conhece: {item.Product.definition.id}"); return; } // sem confirmar, o dinheiro volta
        pagas[ordem.Info.TransactionID] = ordem;
        var saida = await Balcao.Entregar(Chave(ordem, item), item.Product.definition.id, item.Quantity);
        if (saida == Entrega.Entregue) loja.ConfirmPurchase(ordem);
        else if (saida == Entrega.Falhou) StartCoroutine(Depois(() => Paga(ordem))); // nesta sessão, FetchPurchases não traz a mesma ordem de novo
        else Aviso?.Invoke("Esta compra é de outra conta do jogo. Entre com ela para usar.");
    }

    async void Registrar(ConfirmedOrder ordem)
    {
        var item = ordem.CartOrdered.Items()[0];
        if (await Balcao.JaTem(Chave(ordem, item), item.Product.definition.id) != Entrega.Falhou || buscaMarcada) return;
        buscaMarcada = true;
        StartCoroutine(Depois(() => { buscaMarcada = false; loja.FetchPurchases(); }));
    }

    IEnumerator Depois(Action fazer)
    {
        yield return new WaitForSecondsRealtime(esperaParaRepetir); // anda com o jogo em pausa
        fazer();
    }

    /// O evento diz "confirmada", mas também traz a confirmação que falhou.
    void Confirmou(Order ordem)
    {
        if (!(ordem is FailedOrder falha) || falha.FailureReason == PurchaseFailureReason.DuplicateTransaction) return;
        if (pagas.TryGetValue(falha.Info.TransactionID ?? "", out var original)) StartCoroutine(Depois(() => Paga(original))); // o item já foi entregue: repetir só confirma
    }

    void NaoPassou(FailedOrder falha)
    {
        Balcao.Falhou(Produto(falha));
        if (falha.FailureReason != PurchaseFailureReason.UserCancelled) Aviso?.Invoke("A compra não passou. Tente de novo.");
    }

    /// Lista vazia não prova reembolso: sem internet, a Google pode omitir o que a pessoa tem. Sumir daqui só solta o botão que esperava pagamento.
    void Listou(Orders ordens)
    {
        foreach (var o in ordens.ConfirmedOrders) Registrar(o);
        foreach (var o in ordens.DeferredOrders) Balcao.EsperarPagamento(Produto(o));
        Balcao.SoltarPendentes(ordens.DeferredOrders.Select(Produto).Concat(ordens.PendingOrders.Select(Produto)).ToList());
    }

    /// A chave que o servidor espera, com a loja na frente. Sem servidor, é só um id que não se repete.
    static string Chave(Order o, CartItem item)
    {
        if (o.Info.Google == null) return (o.Info.Apple != null ? "apple:" : "teste:") + o.Info.TransactionID;
        return (item.Product.definition.type == ProductType.Subscription ? "google_assinatura:" : "google:") + o.Info.Google.PurchaseToken;
    }

    static string Produto(Order o) => o.CartOrdered.Items()[0].Product.definition.id;
}
```

## Conferir no editor

1. No editor, o *Fake Store* abre uma janela de comprar ou cancelar. Compre as gemas: o botão passa por `Abrindo`, `Entregando` e volta a `Livre`.
2. Faça `gravar` devolver `false` uma vez. O botão fica em `Entregando`, e 5 s depois a compra entra. As gemas sobem uma vez só.
3. Troque de cena durante a compra: ela termina do mesmo jeito.
4. No Android, use a conta de teste e o cartão lento: `OnPurchaseDeferred` primeiro, e `OnPurchasePending` minutos depois.
5. No iPhone, o botão de restaurar traz o "sem anúncios" em um aparelho limpo. Feche o jogo, ligue o modo avião e abra: ele continua lá.
6. No Android, com o cartão lento que recusa: ao voltar para o jogo, o botão sai de `EsperandoPagamento`.

## Só na Unity

- **Os nomes estão trocados em relação à Google.** `PendingOrder` é compra **paga**, à espera da sua entrega. A que ainda não foi paga é a `DeferredOrder`. Entregar na segunda é dar item de graça.
- **A mesma ordem não volta na mesma sessão.** `FetchPurchases` só a traz de novo na próxima abertura. Guarde a `PendingOrder` e tente outra vez com ela.
- **`OnPurchaseConfirmed` também avisa falha:** olhe se veio `ConfirmedOrder` ou `FailedOrder`. A falha não desfaz a compra; repita a confirmação, e não a entrega.
- **Lista de compras vazia não é reembolso.** Sem internet, a Google pode omitir o que a pessoa tem, e o pacote só escreve um aviso no console ([restaurar](https://docs.unity.com/en-us/iap/restore-purchases), aberta em 30/12/2026). Reembolso se descobre no servidor, ou por `OnEntitlementRevoked` na Apple.
- **Objeto da loja em cena que descarrega** solta os eventos, e ninguém confirma mais nada. Em 3 dias, a Google devolve o dinheiro.
- **Ligue os eventos antes de `Connect()`.** A compra que sobrou da sessão anterior chega logo depois.
- **Apple precisa de `jwsRepresentation` no servidor**, e não do `Receipt`: o recibo antigo está obsoleto ([validação](https://docs.unity.com/en-us/iap/receipt-validation), aberta em 30/12/2026). Com o id da transação, `lojaApple` busca a versão assinada sozinha.
- **Jogo da categoria Kids:** o pacote inclui o AdSupport desde a 5.4, e a Apple pode recusar. Defina `IAP_DISABLE_IDFA` ([página](https://docs.unity.com/en-us/iap/apple-kids-category), aberta em 30/12/2026).
