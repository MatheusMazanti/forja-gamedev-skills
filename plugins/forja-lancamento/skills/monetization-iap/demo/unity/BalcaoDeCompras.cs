// trecho: balcao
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
// fim: balcao
