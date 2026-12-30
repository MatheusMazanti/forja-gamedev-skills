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
        Assert.That(balcao.Entregar("t1", "gemas_100", 2).Result, Is.True);
        Assert.That(balcao.Entregar("t1", "gemas_100", 2).Result, Is.True, "a confirmação se perdeu: a compra repetida precisa ser confirmada de novo");
        Assert.That(carteira.Dados.gemas, Is.EqualTo(200), "a compra repetida creditou outra vez");
        Assert.That(balcao.Situacao("gemas_100"), Is.EqualTo(SituacaoDaCompra.Livre), "consumível entregue deveria liberar o botão");
    }

    [Test]
    public void ACopiaDeSegurancaTambemConheceACompra()
    {
        Balcao(Carteira()).Entregar("t1", "gemas_100", 1).Wait();
        var copia = Carteira(disco[disco.Count - 2]); // o arquivo principal se perdeu
        Assert.That(Balcao(copia).Entregar("t1", "gemas_100", 1).Result && copia.Dados.gemas == 100, Is.True, "a cópia de segurança não conhecia a compra");
    }

    [Test]
    public void DiscoCheioNaoConfirmaNemCredita()
    {
        var carteira = Carteira(); var balcao = Balcao(carteira); discoCheio = true;
        Assert.That(balcao.Entregar("t1", "gemas_100", 1).Result, Is.False, "mandou confirmar uma compra que não foi gravada");
        Assert.That(carteira.Dados.gemas, Is.Zero, "mostrou gemas que não estão no disco");
        discoCheio = false;
        Assert.That(balcao.Entregar("t1", "gemas_100", 1).Result && carteira.Dados.gemas == 100, Is.True, "a segunda tentativa deveria entregar");
    }

    sealed class Servidor : ICarteira
    {
        public readonly TaskCompletionSource<bool> resposta = new TaskCompletionSource<bool>();
        public int pedidos;
        public Task<bool> Creditar(string transacao, string produto, int quantidade) { pedidos++; return resposta.Task; }
    }

    [Test]
    public void CompraRepetidaEsperaAPrimeiraResposta()
    {
        var servidor = new Servidor(); var balcao = Balcao(servidor);
        var primeira = balcao.Entregar("t1", "sem_anuncio", 1); var segunda = balcao.Entregar("t1", "sem_anuncio", 1);
        Assert.That(segunda.Result, Is.False, "a segunda cópia não pode confirmar antes de o servidor responder");
        Assert.That(balcao.Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Entregando));
        servidor.resposta.SetResult(true);
        Assert.That(primeira.Result && servidor.pedidos == 1 && balcao.Situacao("sem_anuncio") == SituacaoDaCompra.Comprado, Is.True, "a mesma compra foi mandada duas vezes ao servidor");
    }

    [Test]
    public void ServidorForaDoArNaoConfirma()
    {
        var servidor = new Servidor(); servidor.resposta.SetException(new TimeoutException());
        Assert.That(Balcao(servidor).Entregar("t1", "gemas_100", 1).Result, Is.False, "erro de rede virou compra confirmada");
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
        Assert.That(balcao.Entregar("t2", "produto_novo", 1).Result, Is.False, "confirmou um produto que o jogo não conhece");
    }

    [Test]
    public void PermanenteValeSemInternetEsoSaiNoReembolso()
    {
        var balcao = Balcao(Carteira(), "sem_anuncio");
        Assert.That(balcao.Situacao("sem_anuncio"), Is.EqualTo(SituacaoDaCompra.Comprado), "abriu sem internet e perdeu o que comprou");
        balcao.JaTem("gemas_100"); Assert.That(balcao.Abrir("gemas_100"), Is.True, "consumível nunca fica comprado");
        balcao.Devolvida("sem_anuncio"); Assert.That(balcao.Abrir("sem_anuncio"), Is.True, "depois do reembolso, dá para comprar de novo");
    }
}
