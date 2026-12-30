// trecho: loja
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
// fim: loja
