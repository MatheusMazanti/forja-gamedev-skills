using System;
using System.Collections.Generic;
using System.Linq;

/// O que vai para o arquivo com o JsonUtility: a semente, os comandos, um resumo por comando e o estado de agora.
[Serializable] public sealed class GravacaoDeTurnos
{
    public int versao;
    public uint semente;
    public List<ComandoDeTurno> comandos = new List<ComandoDeTurno>();
    public List<uint> contas = new List<uint>();
    public EstadoDaMesa estado;

    public static (GravacaoDeTurnos, Mesa) Comecar(DadosDeTurnos dados, uint semente)
    {
        Mesa m = Mesa.Nova(dados, semente);
        return (new GravacaoDeTurnos { versao = dados.versao, semente = semente, estado = m.E }, m); // o mesmo objeto da mesa: ao gravar, já está em dia
    }
    public string Fazer(Mesa m, ComandoDeTurno c) { string motivo = m.Fazer(c); if (motivo == "") { comandos.Add(c); contas.Add(Resumo(m.E)); } return motivo; }
    public void Desfazer(Mesa m) { if (!m.Desfazer()) return; comandos.RemoveAt(comandos.Count - 1); contas.RemoveAt(contas.Count - 1); }

    /// Continua do estado, e não da repetição: assim o save abre mesmo depois de uma atualização que mudou as regras.
    public Mesa Abrir(DadosDeTurnos dados) => new Mesa(dados, estado);
    /// Joga tudo de novo. Devolve o índice do primeiro comando que deu outro resultado, ou -1. Com a versão das regras diferente, não prova nada.
    public int Repetir(DadosDeTurnos dados)
    {
        Mesa m = Mesa.Nova(dados, semente);
        for (int i = 0; i < comandos.Count; i++) if (m.Fazer(comandos[i]) != "" || Resumo(m.E) != contas[i]) return i;
        return -1;
    }

    /// Um número que resume o estado. Igual nas três engines, para achar em que comando duas partidas se separaram.
    public static uint Resumo(EstadoDaMesa e)
    {
        Andamento a = e.agora;
        var partes = new List<string> { $"{a.sorte}", $"{a.rodada}", string.Join(",", a.vez), $"{a.pilha.Length}", a.espera.quem ?? "", a.fim };
        partes.AddRange(e.copias.Select(c => $"{c.acao}{c.custo}"));
        foreach (Boneco b in e.bonecos)
        {
            partes.AddRange(new[] { b.id, b.tipo, b.lado });
            partes.AddRange(b.numeros.Select(n => $"{n}"));
            partes.AddRange(b.montes.Select(m => string.Join(",", m.cartas)));
            if (b.intencao.tem) partes.AddRange(new[] { $"{b.intencao.plano}", b.intencao.acao, b.intencao.alvo });
        }
        uint h = 2166136261;
        foreach (char letra in string.Join("|", partes)) h = unchecked((h ^ letra) * 16777619);
        return h;
    }
}
