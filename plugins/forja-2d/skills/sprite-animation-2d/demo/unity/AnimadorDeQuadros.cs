// trecho: animador
using System;
using System.Collections.Generic;

/// Uma animação: a duração de cada quadro e o que acontece ao entrar nele.
[Serializable]
public class Clipe
{
    public string nome = "parado";
    public int[] ms = { 200, 200 };   // duração de cada quadro
    public bool repete = true;        // vale para a base; ação sempre toca uma vez
    public int prioridade;            // golpe 1, dano 2, morte 3
    public bool fica;                 // morte: segura o último quadro
    public string[] eventos = { };    // um por quadro, ou vazio

    public string EventoDe(int i) => i < eventos.Length ? eventos[i] : null;
}

/// Relógio e estados da animação quadro a quadro. Não usa nada da Unity.
public sealed class AnimadorDeQuadros
{
    readonly Dictionary<string, Clipe> clipes = new Dictionary<string, Clipe>();
    readonly List<string> avisos = new List<string>();
    string fundo;
    float ritmo = 1f, tempo;
    bool emAcao, semAviso;

    public Clipe Atual { get; private set; }
    public int Quadro { get; private set; }

    public AnimadorDeQuadros(IEnumerable<Clipe> todos, string inicial)
    {
        foreach (Clipe c in todos)
        {
            // Elemento novo no Inspector pode nascer com 0, e um laço só de zeros congelaria o editor
            if (c.ms.Length == 0 || Array.Exists(c.ms, m => m <= 0)) throw new ArgumentException($"{c.nome}: quadro sem duração");
            clipes.Add(c.nome, c);
        }
        fundo = inicial;
        Tocar(inicial);
    }

    /// O que o corpo está fazendo. Chame todo passo: o mesmo nome não recomeça.
    public void Base(string nome, float novoRitmo = 1f)
    {
        fundo = nome;
        ritmo = novoRitmo;
        if (!emAcao && Atual.nome != nome) Tocar(nome);
    }

    /// Golpe, dano, morte: toca uma vez por cima da base e volta sozinho.
    public bool Agir(string nome)
    {
        if (emAcao && clipes[nome].prioridade <= Atual.prioridade) return false;
        if (emAcao && !semAviso) avisos.Add("fim:" + Atual.nome); // o dano cortou o golpe: é aqui que a hitbox desliga
        emAcao = true;
        Tocar(nome);
        return true;
    }

    /// Avança dt segundos. saida recebe os eventos de TODOS os quadros por que passou, na ordem, e "fim:nome" de cada ação.
    public void Avancar(float dt, List<string> saida)
    {
        tempo += dt * 1000f * (emAcao ? 1f : ritmo);
        SemRajada();
        while (tempo >= Atual.ms[Quadro] - 1e-3f) // a folga absorve o arredondamento de 6 × 1/60 s
        {
            float sobra = tempo - Atual.ms[Quadro];
            if (Quadro < Atual.ms.Length - 1) Quadro++;
            else if (!emAcao && Atual.repete) Quadro = 0;
            else if (emAcao && !Atual.fica)
            {
                emAcao = false;
                avisos.Add("fim:" + Atual.nome);
                Tocar(fundo);
                tempo = sobra;
                SemRajada();
                continue;
            }
            else // pulo, queda e morte seguram o último quadro
            {
                if (emAcao && !semAviso) avisos.Add("fim:" + Atual.nome);
                semAviso = true;
                tempo = 0f;
                break;
            }
            tempo = sobra; // guardar a sobra mantém a velocidade igual em qualquer FPS
            Avisar();
        }
        saida.Clear();
        saida.AddRange(avisos);
        avisos.Clear();
    }

    /// Aplicativo que voltou do fundo: a base dá no máximo uma volta de passos. Vale também para o que sobra de um golpe.
    void SemRajada()
    {
        int volta = 0;
        foreach (int m in Atual.ms) volta += m;
        if (!emAcao && tempo > 2 * volta) tempo = volta + tempo % volta;
    }

    void Tocar(string nome)
    {
        Atual = clipes[nome];
        Quadro = 0;
        tempo = 0f;
        semAviso = false;
        Avisar();
    }

    void Avisar()
    {
        string e = Atual.EventoDe(Quadro);
        if (!string.IsNullOrEmpty(e)) avisos.Add(e);
    }
}
// fim: animador
