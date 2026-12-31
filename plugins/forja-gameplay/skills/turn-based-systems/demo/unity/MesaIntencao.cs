// trecho: intencao
using System.Collections.Generic;
using System.Linq;

/// O inimigo que mostra o que vai fazer. O estado guarda a ação e o alvo; o número sai de Anuncio(), com o jogo de agora.
public sealed partial class Mesa
{
    /// No fim da vez dele, escolhe a próxima jogada. O plano roda em ordem; um passo com mais de uma opção é sorteio.
    void Planejar(Boneco u)
    {
        PassoDoPlano[] plano = Tipo(u).plano; Intencao i = u.intencao;
        string[] opcoes = plano[i.plano % plano.Length].opcoes;
        i.plano++;
        i.acao = opcoes[Escolha(Enumerable.Repeat(1, opcoes.Length).ToArray())];
        Anunciar(u, i);
    }
    /// Contra quem vai a jogada: um inimigo ao acaso, ou o aliado que perdeu mais vida. Se o alvo cai antes da hora, Dano() chama de novo.
    void Anunciar(Boneco u, Intencao i)
    {
        int Falta(Boneco b) => Tipo(b).vida - b[Campo.Vida];
        Alvo quer = acoes[i.acao].alvo; Boneco[] lista = Inimigos(u).ToArray();
        i.alvo = quer == Alvo.Aliado ? Vivos.Where(b => b.lado == u.lado).Aggregate((a, b) => Falta(b) > Falta(a) ? b : a).id
            : quer == Alvo.Inimigo && lista.Length > 0 ? lista[Escolha(Enumerable.Repeat(1, lista.Length).ToArray())].id : "";
        Mudar(u, i);
        Fato(TipoDeFato.Planejou, u.id, i.alvo, i.acao);
    }

    /// O comando de quem anunciou e está na vez; null se ninguém anunciou. Atordoado (intencao com acao vazia, por Mudar) ou sem poder agir, passa a vez.
    public ComandoDeTurno? Anunciado(string quem = null)
    {
        quem ??= E.agora.vez.FirstOrDefault();
        if (E.agora.fim != "" || E.agora.espera.Aberta || quem == null || Tipo(porId[quem]).plano.Length == 0) return null;
        ComandoDeTurno cmd = ComandoDeTurno.Agir(quem, porId[quem].intencao.acao, porId[quem].intencao.alvo);
        return Validar(cmd) == "" ? cmd : ComandoDeTurno.Passar(quem);
    }

    /// Os dois no formato de Prever(). bruto["h1"].max é o número do ícone; previsto["h1"], a vida que sai mesmo, com o bloqueio de agora.
    public sealed class Mostrada { public string acao, alvo; public Dictionary<string, Previsto> bruto, previsto; }
    /// Para desenhar em cima do inimigo. É a vez dele de verdade, jogada em uma cópia: fraco, bloqueio e veneno mudam o número sozinhos. Chame de novo a cada fato. null quando não há intenção.
    public Mostrada Anuncio(string quem)
    {
        Boneco u = Vivo(quem);
        if (E.agora.fim != "" || u == null || !u.intencao.Aberta) return null;
        var m = new Mesa(Dados, E.Copia());
        for (int n = 0; n < 99 && m.E.agora.fim == "" && (m.E.agora.espera.Aberta || !m.E.agora.vez.Contains(quem)); n++) // até a vez dele, com todos passando
            m.Fazer(m.E.agora.espera.Aberta ? ComandoDeTurno.Responder(m.E.agora.espera.quem, "") : ComandoDeTurno.Passar(m.E.agora.vez[0]));
        ComandoDeTurno cmd = ComandoDeTurno.Agir(quem, u.intencao.acao, u.intencao.alvo);
        var previsto = m.Prever(cmd);
        foreach (Boneco x in m.Inimigos(u)) { x.numeros[(int)Campo.Bloqueio] = 0; x.numeros[(int)Campo.Vida] += 9999; } // a vida que sobra é para o golpe que mata não esconder os seguintes
        return new Mostrada { acao = u.intencao.acao, alvo = u.intencao.alvo, bruto = m.Prever(cmd), previsto = previsto };
    }
}
// fim: intencao
