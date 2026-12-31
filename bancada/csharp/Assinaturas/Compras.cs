// Unity IAP 5.6 (pacote com.unity.purchasing). Ver a nota no começo de Nucleo.cs.
using System;
using System.Collections.Generic;
using System.Threading.Tasks;

namespace UnityEngine.Purchasing
{
    public enum ProductType { Consumable = 0, NonConsumable = 1, Subscription = 2, Unknown = 3 }
    public enum PurchaseFailureReason { PurchasingUnavailable, ExistingPurchasePending, ProductUnavailable, SignatureInvalid, UserCancelled, PaymentDeclined, DuplicateTransaction, StoreNotConnected, UserNotAuthenticated, NotSupported, ValidationFailure, Unknown }

    public class ProductDefinition { public ProductDefinition(string id, ProductType type) { } public string id => throw So.Assinatura; public ProductType type => throw So.Assinatura; }
    public class ProductMetadata { public string localizedPriceString => throw So.Assinatura; public string localizedTitle => throw So.Assinatura; public string isoCurrencyCode => throw So.Assinatura; }
    public class Product { public ProductDefinition definition => throw So.Assinatura; public ProductMetadata metadata => throw So.Assinatura; public bool availableToPurchase => throw So.Assinatura; }
    public class CartItem { public CartItem(Product product) { } public Product Product => throw So.Assinatura; public int Quantity => throw So.Assinatura; }
    public interface ICart { IReadOnlyList<CartItem> Items(); }
    public interface IAppleOrderInfo { string jwsRepresentation { get; set; } }
    public interface IGoogleOrderInfo { string PurchaseToken { get; } string OrderId { get; } }
    public interface IOrderInfo { string TransactionID { get; } string Receipt { get; } IAppleOrderInfo Apple { get; } IGoogleOrderInfo Google { get; } }

    public abstract class Order { protected Order(ICart cart, IOrderInfo info) { } public ICart CartOrdered => throw So.Assinatura; public IOrderInfo Info => throw So.Assinatura; }
    public class PendingOrder : Order { public PendingOrder(ICart cart, IOrderInfo info) : base(cart, info) { } }
    public class ConfirmedOrder : Order { public ConfirmedOrder(ICart cart, IOrderInfo info) : base(cart, info) { } }
    public class DeferredOrder : Order { public DeferredOrder(ICart cart, IOrderInfo info) : base(cart, info) { } }
    public class FailedOrder : Order { public FailedOrder(Order order, PurchaseFailureReason reason, string details) : base(null, null) { } public PurchaseFailureReason FailureReason => throw So.Assinatura; public string Details => throw So.Assinatura; }
    public class Orders { public IReadOnlyList<ConfirmedOrder> ConfirmedOrders => throw So.Assinatura; public IReadOnlyList<PendingOrder> PendingOrders => throw So.Assinatura; public IReadOnlyList<DeferredOrder> DeferredOrders => throw So.Assinatura; }

    public class StoreConnectionFailureDescription { public string Message => throw So.Assinatura; public bool IsRetryable => throw So.Assinatura; }
    public class ProductFetchFailed { public string FailureReason => throw So.Assinatura; public List<ProductDefinition> FailedFetchProducts => throw So.Assinatura; }
    public class PurchasesFetchFailureDescription { public string Message => throw So.Assinatura; }

    public interface IRetryPolicy { }
    public interface IAppleStoreExtendedService { void SetAppAccountToken(Guid appAccountToken); }
    public interface IAppleStoreExtendedPurchaseService { event Action<string> OnEntitlementRevoked; }
    public interface IGooglePlayStoreExtendedService { void SetObfuscatedAccountId(string accountId); }

    public class StoreController
    {
        public StoreController(string storeName = null) { }
        public IAppleStoreExtendedService AppleStoreExtendedService => throw So.Assinatura;
        public IAppleStoreExtendedPurchaseService AppleStoreExtendedPurchaseService => throw So.Assinatura;
        public IGooglePlayStoreExtendedService GooglePlayStoreExtendedService => throw So.Assinatura;
        public Task Connect() => throw So.Assinatura;
        public void FetchProducts(List<ProductDefinition> productDefinitions, IRetryPolicy retryPolicy = null) => throw So.Assinatura;
        public void FetchPurchases() => throw So.Assinatura;
        public Product GetProductById(string catalogListingId) => throw So.Assinatura;
        public void PurchaseProduct(string catalogListingId) => throw So.Assinatura;
        public void ConfirmPurchase(PendingOrder order) => throw So.Assinatura;
        public void RestoreTransactions(Action<bool, string> callback) => throw So.Assinatura;
        public event Action<StoreConnectionFailureDescription> OnStoreDisconnected { add { } remove { } }
        public event Action<List<Product>> OnProductsFetched { add { } remove { } }
        public event Action<ProductFetchFailed> OnProductsFetchFailed { add { } remove { } }
        public event Action<Orders> OnPurchasesFetched { add { } remove { } }
        public event Action<PurchasesFetchFailureDescription> OnPurchasesFetchFailed { add { } remove { } }
        public event Action<PendingOrder> OnPurchasePending { add { } remove { } }
        public event Action<DeferredOrder> OnPurchaseDeferred { add { } remove { } }
        public event Action<FailedOrder> OnPurchaseFailed { add { } remove { } }
        public event Action<Order> OnPurchaseConfirmed { add { } remove { } }
    }

    public static class UnityIAPServices { public static StoreController StoreController(string storeName = null) => throw So.Assinatura; }
}
