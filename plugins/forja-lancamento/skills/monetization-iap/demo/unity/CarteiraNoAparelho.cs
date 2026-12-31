// trecho: carteira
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
// fim: carteira
