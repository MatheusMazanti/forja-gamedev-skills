// trecho: balcao
using System;
using System.Collections.Generic;
using System.Threading.Tasks;

public enum SituacaoDaCompra { Livre, Abrindo, EsperandoPagamento, Entregando, Comprado }

/// Onde o crédito é gravado. Creditar devolve true só depois de estar no disco ou no servidor. A mesma transação pode chegar duas vezes.
public interface ICarteira { Task<bool> Creditar(string transacao, string produto, int quantidade); }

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
    public void JaTem(string produto) { if (linhas.TryGetValue(produto, out var l) && !l.consumivel) Mudar(produto, SituacaoDaCompra.Comprado); }
    public void Devolvida(string produto) { if (Situacao(produto) == SituacaoDaCompra.Comprado) Mudar(produto, SituacaoDaCompra.Livre); }

    /// true: gravado, pode confirmar na loja. false: não confirme, e tente de novo com a mesma ordem.
    public async Task<bool> Entregar(string transacao, string produto, int quantidade)
    {
        if (string.IsNullOrEmpty(transacao) || !linhas.TryGetValue(produto, out var linha)) return false; // produto que esta versão não conhece
        if (!emAndamento.Add(transacao)) return false; // a mesma compra chegou outra vez enquanto o servidor responde
        Mudar(produto, SituacaoDaCompra.Entregando);
        var gravou = false;
        try { gravou = await carteira.Creditar(transacao, produto, quantidade); }
        catch (Exception) { /* sem rede: igual a não gravou */ }
        finally { emAndamento.Remove(transacao); }
        if (gravou) Mudar(produto, linha.consumivel ? SituacaoDaCompra.Livre : SituacaoDaCompra.Comprado);
        return gravou;
    }

    void Mudar(string produto, SituacaoDaCompra nova)
    {
        if (!linhas.TryGetValue(produto, out var l) || l.situacao == nova) return;
        l.situacao = nova;
        Mudou?.Invoke(produto, nova);
    }
}
// fim: balcao
