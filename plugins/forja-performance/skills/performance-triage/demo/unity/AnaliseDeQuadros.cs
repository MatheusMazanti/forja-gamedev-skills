// trecho: analise
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

/// Os critérios de quadros.py, para ler o resultado sem tirar o arquivo do aparelho. E o que o script não vê: quem segura o quadro e por que piorou.
public sealed class AnaliseDeQuadros
{
    const double Tolerancia = 0.5, Oscilacao = 3.5, OscilacaoFatia = 0.21; // ms, ms e fatia do orçamento: o que o VSync balança sozinho
    const double Apertado = 0.8; // acima de 80% do orçamento, qualquer variação perde a vez da tela: é a margem do exemplo de FrameTiming, na documentação

    public readonly int Quadros, Engasgos;
    public readonly double Orcamento, Media, P50, P95, P99, PiorUmPorCento, Acima, Deriva; // ms, menos as duas últimas
    public readonly double Principal, Render, Gpu;                                        // medianas em ms; -1 sem medida
    public readonly List<string> Diagnostico = new List<string>();
    public double Trabalho => Math.Max(Gpu, Math.Max(Principal, Render));                 // CPU e GPU trabalham ao mesmo tempo: quem manda é o maior

    public AnaliseDeQuadros(AnelDeQuadros anel, double alvo)
    {
        int n = Quadros = anel.Quantos, quarto = Math.Max(1, n / 4);
        double De(Func<Quadro, float> campo, double p, int inicio, int fim) => Percentil(Enumerable.Range(inicio, fim - inicio).Select(i => (double)campo(anel[i])), p);
        double[] ms = Enumerable.Range(0, n).Select(i => (double)anel[i].ms).ToArray();
        Orcamento = 1000 / alvo;
        (Media, P50, P95, P99) = (ms.Average(), Percentil(ms, 50), Percentil(ms, 95), Percentil(ms, 99));
        PiorUmPorCento = ms.OrderByDescending(x => x).Take(Math.Max(1, n / 100)).Average();

        // 1,8 e não 2: com VSync, perder um quadro dá exatamente o dobro da mediana, ou um arredondamento a menos.
        int[] engasgos = Enumerable.Range(0, n).Where(i => ms[i] > Math.Max(1.8 * P50, Orcamento * 1.5)).ToArray();
        Engasgos = engasgos.Length;
        Deriva = De(q => q.ms, 50, n - quarto, n) / De(q => q.ms, 50, 0, quarto);

        // Na oscilação do VSync, um quadro atrasado é seguido de um adiantado, e a média fica na batida. Média acima dela é trabalho a mais.
        bool colada = Math.Abs(P50 - Orcamento) <= Tolerancia;
        double inteiros = ms.Where(x => x <= Orcamento * 1.5).DefaultIfEmpty(P50).Average();
        bool oscila = colada && inteiros - Math.Max(P50, Orcamento) <= 0.1;
        double limite = Orcamento + (oscila ? Math.Min(Oscilacao, OscilacaoFatia * Orcamento) : Tolerancia);
        Acima = ms.Count(x => x > limite) / (double)n;

        if (Deriva > 1.25)
        {
            Diagnostico.Add("piora com o tempo: vazamento, objetos que não somem ou aquecimento do aparelho");
            Diagnostico.Add(PorQuePiorou(De(q => q.chamadas, 50, 0, quarto), De(q => q.chamadas, 50, n - quarto, n), De(q => q.memoria, 50, 0, quarto), De(q => q.memoria, 50, n - quarto, n)));
        }
        if (P50 > Orcamento + Tolerancia) Diagnostico.Add(Texto($"lento o tempo todo: falta cortar {P50 - Orcamento:F1} ms por quadro"));
        else if (P95 > limite) Diagnostico.Add(Texto($"lento em parte do tempo: {Acima * 100:F0}% dos quadros passam do orçamento e o p95 é {P95:F1} ms"));
        else if (P99 > limite) Diagnostico.Add(Texto($"picos: {Acima * 100:F1}% dos quadros passam do orçamento e o p99 é {P99:F1} ms"));
        if (Engasgos > 0) Diagnostico.Add(Ritmado(engasgos) ? "engasgos em intervalo regular: coleta de lixo ou tarefa periódica" : "engasgos irregulares: carregamento, compilação de shader ou criação de objetos");
        if (Diagnostico.Count == 0) Diagnostico.Add("dentro do orçamento");

        // Se só alguns quadros são lentos, a mediana mostra os outros, os bons. Cada coluna é medida na mesma altura da fila, e não na mesma linha:
        // a GPU que atrasa neste quadro só alonga o tempo de um dos próximos.
        // Com engasgo raro, vale o meio da fila dos engasgos, e não o pior: um número maluco da GPU não decide.
        double altura = P50 > Orcamento + Tolerancia ? 50 : P95 > limite ? 95 : P99 > limite ? 99 : Engasgos > 0 ? 100 - 50.0 * Engasgos / n : 0;
        double[] Colunas(double p) => new[] { De(q => q.principal, p, 0, n), De(q => q.render, p, 0, n), De(q => q.gpu, p, 0, n) };
        double[] meio = Colunas(50), alto = altura > 50 ? Colunas(altura) : meio;
        (Principal, Render, Gpu) = (meio[0], meio[1], meio[2]);
        Diagnostico.Add(QuemSegura(altura, alto[0], alto[1], alto[2]));
    }

    string QuemSegura(double altura, double principal, double render, double gpu)
    {
        double maior = Math.Max(gpu, Math.Max(principal, render));
        if (maior < 0) return "sem CPU e GPU separadas: ligue Frame Timing Stats, ou use uma build de desenvolvimento";
        string conta = Texto($"{(maior == gpu ? "GPU" : maior == render ? "CPU, na thread de render" : "CPU, na thread principal")}, com {maior:F1} ms de {Orcamento:F1}");
        string semGpu = gpu < 0 ? ". A GPU não foi informada: teste com metade da resolução" : "";
        if (altura == 0) return "em dia. O maior trabalho é " + conta + semGpu;
        if (maior > Orcamento) return (altura == 50 ? "quem segura: " : "quem segura os quadros lentos: ") + conta + semGpu;
        if (gpu < 0) return "a CPU cabe: " + conta + semGpu;
        if (maior > Apertado * Orcamento) return "o trabalho cabe por pouco: " + conta + ". Confira o limite de quadros. Se ele está certo, corte aqui";
        if (altura > 50) return "os quadros lentos não têm trabalho a mais: o quadro ficou pronto e esperou. Veja espera_ms no CSV. O maior é " + conta;
        return Texto($"não é lentidão, é limite: o trabalho cabe em {maior:F1} ms, e sai um quadro a cada {P50:F1} ms. Veja Application.targetFrameRate e a economia de bateria");
    }

    // 10% de aumento é ponto de partida.
    static string PorQuePiorou(double chamadasAntes, double chamadasDepois, double memoriaAntes, double memoriaDepois)
    {
        if (chamadasDepois > chamadasAntes * 1.1 && chamadasAntes > 0) return Texto($"as chamadas de desenho foram de {chamadasAntes:F0} para {chamadasDepois:F0}: objetos que não somem");
        if (memoriaDepois > memoriaAntes * 1.1 && memoriaAntes > 0) return Texto($"a memória foi de {memoriaAntes:F0} para {memoriaDepois:F0} MB: vazamento");
        return chamadasAntes < 0 || memoriaAntes < 0 ? "sem contadores para dizer qual dos três" : "chamadas e memória não subiram: aquecimento, se o jogo fez a mesma coisa no começo e no fim";
    }

    static bool Ritmado(int[] em)
    {
        int[] dist = em.Skip(1).Zip(em, (b, a) => b - a).ToArray();
        return dist.Length >= 3 && dist.Max() - dist.Min() <= 0.2 * dist.Average();
    }

    static double Percentil(IEnumerable<double> valores, double p) // -1 se ninguém informou
    {
        double[] o = valores.Where(x => x >= 0).OrderBy(x => x).ToArray();
        return o.Length == 0 ? -1 : o[Math.Min(o.Length - 1, (int)(p / 100 * o.Length))];
    }

    static string Texto(FormattableString s) => s.ToString(CultureInfo.InvariantCulture);
    static string Ou(double ms) => ms < 0 ? "?" : Texto($"{ms:F1}");

    public override string ToString() => Texto($"{Quadros} quadros, orçamento de {Orcamento:F1} ms\nmédia {Media:F1} | p50 {P50:F1} | p95 {P95:F1} | p99 {P99:F1} | 1% pior {PiorUmPorCento:F1} ms | acima do orçamento {Acima * 100:F1}% | engasgos {Engasgos} | fim/início {Deriva:F2}x\n")
        + $"principal {Ou(Principal)} | render {Ou(Render)} | GPU {Ou(Gpu)} ms\n- " + string.Join("\n- ", Diagnostico);
}
// fim: analise
