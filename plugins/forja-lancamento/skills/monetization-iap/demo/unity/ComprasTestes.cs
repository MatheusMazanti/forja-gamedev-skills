using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using NUnit.Framework;

public class ComprasTestes
{
    static readonly Dictionary<string, int> Gemas = new Dictionary<string, int> { { "gemas_100", 100 } };
    readonly List<DadosDaCarteira> disco = new List<DadosDaCarteira>(); // o último é o arquivo; o anterior é a cópia de segurança
    bool discoCheio;

    CarteiraNoAparelho Carteira(DadosDaCarteira dados = null) => new CarteiraNoAparelho(dados ?? new DadosDaCarteira(), Gemas, d => { if (discoCheio) return false; disco.Add(d); return true; });
    static BalcaoDeCompras Balcao(ICarteira carteira, params string[] jaTem) => new BalcaoDeCompras(new Dictionary<string, bool> { { "gemas_100", true }, { "sem_anuncio", false } }, carteira, jaTem);

    [SetUp] public void Limpar() { disco.Clear(); discoCheio = false; }

    [Test]
    public void AMesmaTransacaoCreditaUmaVez()
    {
        var carteira = Carteira(); var balcao = Balcao(carteira);
        Assert.That(balcao.Entregar("t1", "gemas_100", 2).Result, Is.EqualTo(Entrega.Entregue));
        Assert.That(balcao.Entregar("t1", "gemas_100", 2).Result, Is.EqualTo(Entrega.Entregue), "a confirmação se perdeu: a compra repetida precisa ser confirmada de novo");
        Assert.That(carteira.Dados.gemas, Is.EqualTo(200), "a compra repetida creditou outra vez");
        Assert.That(balcao.Situacao("gemas_100"), Is.EqualTo(SituacaoDaCompra.Livre), "consumível entregue deveria liberar o botão");
    }

    [Test]
    public void ACopiaDeSegurancaTambemConheceACompra()
    {
        disco.Add(new DadosDaCarteira()); // o save de antes da compra
        Balcao(Carteira()).Entregar("t1", "gemas_100", 1).Wait();
        Assert.That(disco[disco.Count - 2].gemas, Is.EqualTo(100), "a cópia de segurança não conhecia a compra"); // o arquivo principal se perdeu, e a loja já esqueceu a compra consumida
    }

    [Test]
    public void DiscoCheioNaoConfirmaNemCredita()
    {
        var carteira = Carteira(); var balcao = Balcao(carteira); discoCheio = true;
        Assert.That(balcao.Entregar("t1", "gemas_100", 1).Result, Is.EqualTo(Entrega.Falhou), "mandou confirmar uma compra que não foi gravada");
        Assert.That(carteira.Dados.gemas, Is.Zero, "mostrou gemas que não estão no disco");
        discoCheio = false;
        Assert.That(balcao.Entregar("t1", "gemas_100", 1).Result == Entrega.Entregue && carteira.Dados.gemas == 100, Is.True, "a segunda tentativa deveria entregar");
    }

    sealed class Servidor : ICarteira
    {
        public readonly TaskCompletionSource<Entrega> resposta = new TaskCompletionSource<Entrega>();
        public int pedidos;
        public Task<Entrega> Creditar(string transacao, string produto, int quantidade) { pedidos++; return resposta.Task; }
    }

    [Test]
    public void CompraRepetidaEsperaAPrimeiraResposta()
    {
        var servidor = new Servidor(); var balcao = Balcao(servidor);
        var primeira = balcao.Entregar("t1", "sem_anuncio", 1); var segunda = balcao.Entregar("t1", "sem_anuncio", 1);
        Assert.That(segunda.Result, Is.EqualTo(Entrega.Falhou), "a segunda cópia não pode confirmar antes de o servidor responder");
        Assert.That(balcao.Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Entregando));
        servidor.resposta.SetResult(Entrega.Entregue);
        Assert.That(primeira.Result == Entrega.Entregue && servidor.pedidos == 1 && balcao.Situacao("sem_anuncio") == SituacaoDaCompra.Comprado, Is.True, "a mesma compra foi mandada duas vezes ao servidor");
    }

    [Test]
    public void ServidorForaDoArNaoConfirma()
    {
        var servidor = new Servidor(); servidor.resposta.SetException(new TimeoutException());
        Assert.That(Balcao(servidor).Entregar("t1", "gemas_100", 1).Result, Is.EqualTo(Entrega.Falhou), "erro de rede virou compra confirmada");
        var balcao = Balcao(servidor, "sem_anuncio"); balcao.JaTem("t2", "sem_anuncio").Wait();
        Assert.That(balcao.Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Comprado), "o servidor caiu, e quem já tinha comprado voltou a ver anúncio");
    }

    [Test]
    public void CompraDeOutraContaNaoVale()
    {
        var servidor = new Servidor(); servidor.resposta.SetResult(Entrega.DeOutraConta); var balcao = Balcao(servidor);
        Assert.That(balcao.Entregar("t1", "sem_anuncio", 1).Result, Is.EqualTo(Entrega.DeOutraConta));
        Assert.That(balcao.Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Livre), "a compra de outra conta prendeu o botão, ou apareceu como comprada");
    }

    [Test]
    public void AparelhoNovoGuardaOPermanenteNoSave()
    {
        var carteira = Carteira(); var balcao = Balcao(carteira);
        balcao.JaTem("t1", "sem_anuncio").Wait();
        Assert.That(balcao.Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Comprado));
        Assert.That(Balcao(Carteira(), disco.LastOrDefault()?.permanentes.ToArray() ?? new string[0]).Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Comprado), "restaurou em aparelho novo, e na abertura sem internet o item sumiu");
        balcao.JaTem("t2", "gemas_100").Wait();
        Assert.That(carteira.Dados.gemas, Is.Zero, "consumível antigo na lista da loja creditou de novo");
    }

    [Test]
    public void PagamentoQueVenceuSoltaOBotao()
    {
        var balcao = Balcao(Carteira(), "sem_anuncio"); balcao.Abrir("gemas_100"); balcao.EsperarPagamento("gemas_100");
        balcao.SoltarPendentes(new[] { "gemas_100" }); Assert.That(balcao.Situacao("gemas_100"), Is.EqualTo(SituacaoDaCompra.EsperandoPagamento), "ainda está na lista da loja");
        balcao.SoltarPendentes(new string[0]); Assert.That(balcao.Situacao("gemas_100"), Is.EqualTo(SituacaoDaCompra.Livre), "o pagamento venceu, e o botão ficou preso");
        Assert.That(balcao.Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Comprado), "lista vazia tirou o item comprado");
    }

    [Test]
    public void OBotaoSegueACompra()
    {
        var balcao = Balcao(Carteira()); var passos = new List<SituacaoDaCompra>(); balcao.Mudou += (_, s) => passos.Add(s);
        Assert.That(balcao.Abrir("gemas_100") && !balcao.Abrir("gemas_100"), Is.True, "o toque duplo abriu duas compras");
        balcao.EsperarPagamento("gemas_100"); balcao.Falhou("gemas_100");
        Assert.That(balcao.Situacao("gemas_100"), Is.EqualTo(SituacaoDaCompra.EsperandoPagamento), "uma falha de outra compra soltou o botão da que espera pagamento");
        balcao.Entregar("t1", "gemas_100", 1).Wait();
        Assert.That(passos.SequenceEqual(new[] { SituacaoDaCompra.Abrindo, SituacaoDaCompra.EsperandoPagamento, SituacaoDaCompra.Entregando, SituacaoDaCompra.Livre }), Is.True, string.Join(", ", passos));
        Assert.That(balcao.Conhece("produto_novo") || balcao.Entregar("t2", "produto_novo", 1).Result != Entrega.Falhou, Is.False, "confirmou um produto que o jogo não conhece");
    }

    [Test]
    public void PermanenteValeSemInternetEsoSaiNoReembolso()
    {
        var balcao = Balcao(Carteira(), "sem_anuncio");
        Assert.That(balcao.Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Comprado), "abriu sem internet e perdeu o que comprou");
        balcao.JaTem("t9", "gemas_100").Wait(); Assert.That(balcao.Abrir("gemas_100"), Is.True, "consumível nunca fica comprado");
        balcao.Devolvida("sem_anuncio"); Assert.That(balcao.Abrir("sem_anuncio"), Is.True, "depois do reembolso, dá para comprar de novo");
        var carteira = Carteira(); carteira.Creditar("t1", "sem_anuncio", 1).Wait(); carteira.Creditar("t2", "gemas_100", 1).Wait();
        Assert.That(carteira.Retirar("sem_anuncio") && carteira.Dados.permanentes.Count == 0 && carteira.Dados.gemas == 100 && disco[disco.Count - 1].permanentes.Count == 0, Is.True, "o reembolso não tirou o item do save, ou levou as gemas");
        carteira.Creditar("t1", "sem_anuncio", 1).Wait(); Assert.That(carteira.Dados.permanentes, Is.Empty, "a compra devolvida voltou a valer");
    }
}
