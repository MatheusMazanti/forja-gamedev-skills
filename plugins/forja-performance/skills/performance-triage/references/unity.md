# Performance triage na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) até a 6.7 LTS (6000.7), sem pacote extra. Só `TesteDasMetades.cs` pede a URP.

## "Trava no celular": a ordem

"Trava" são quatro problemas. Pergunte qual, ou descubra pelo relatório:

| A pessoa conta que | Comece por |
|---|---|
| está lento, arrastado | o passo 1 |
| dá uma travadinha de vez em quando | o passo 2, com 30 s, e depois o Profiler no quadro do engasgo |
| começa bem e vai piorando, ou esquenta | o passo 2, com 10 minutos |
| fecha sozinho, ou congela e não volta | ["Fecha ou congela de vez"](#fecha-ou-congela-de-vez) |

1. **O limite é 30?** No Android e no iOS, a Unity roda a 30 FPS até alguém mandar outra coisa. Procure `Application.targetFrameRate` no projeto. Se não existe, ponha `Application.targetFrameRate = 60;` na primeira cena e teste de novo: pode ser só isso. Em tela de 90 ou 144 Hz, 60 não basta: veja ["Limite de quadros"](#limite-de-quadros-e-vsync-no-celular).
2. **Grave no aparelho** com `GravadorDeQuadros`: 30 s para achar o gargalo, 10 minutos para achar o aquecimento.
3. **Leia o relatório** que ele escreve no log. A última linha com traço diz quem segura o quadro:

| O relatório diz | Próximo passo |
|---|---|
| `quem segura: GPU` | o teste das metades: pixels, sombra ou passes de tela |
| `quem segura: CPU, na thread de render` | chamadas de desenho: `draw-call-batching` |
| `quem segura: CPU, na thread principal` | Profiler no aparelho, com a tabela mais abaixo |
| `quem segura os quadros lentos: ...` | o mesmo, mas só na hora ruim: ache a cena ou a ação em que `ms` sobe no CSV |
| `os quadros lentos não têm trabalho a mais` | o quadro ficou pronto e esperou a tela: no Android, ligue *Optimized Frame Pacing*. Se não resolver, a vista *Timeline* do Profiler mostra quem esperou por quem |
| `não é lentidão, é limite` | passo 1, e a economia de bateria do aparelho |
| `o trabalho cabe por pouco` | passo 1; se o limite está certo, corte até 80% do orçamento |
| `A GPU não foi informada` | o teste das metades: ele funciona sem esse número |
| `engasgos ...` | Profiler no quadro do engasgo: lixo, criação de objeto ou shader |
| `piora com o tempo` | a seção do aquecimento |

4. **Uma mudança por vez,** com o gravador antes e depois (outro nome em *Arquivo*, porque ele grava por cima), e a última medida na build final.

São sete arquivos. Quatro são C# comum, testado: `AnelDeQuadros.cs` guarda as amostras, `ArquivoDeQuadros.cs` escreve o CSV, `AnaliseDeQuadros.cs` aplica os critérios de `quadros.py`, e `PlacarDeCortes.cs` lê o teste das metades. Os testes servem também no Edit Mode do seu projeto: [AnelDeQuadrosTestes.cs](../demo/unity/AnelDeQuadrosTestes.cs), [ArquivoDeQuadrosTestes.cs](../demo/unity/ArquivoDeQuadrosTestes.cs), [AnaliseDeQuadrosTestes.cs](../demo/unity/AnaliseDeQuadrosTestes.cs) e [PlacarDeCortesTestes.cs](../demo/unity/PlacarDeCortesTestes.cs). Os outros três, `MedidorDeQuadros.cs`, `GravadorDeQuadros.cs` e `TesteDasMetades.cs`, só conversam com a Unity.

## AnelDeQuadros.cs, as amostras

```csharp demo/unity/AnelDeQuadros.cs#anel
using System;

/// Um quadro medido. Negativo quer dizer "a plataforma não informou".
public struct Quadro
{
    public float ms;                                  // tempo real de um quadro ao outro: é o que o jogador sente
    public float total, principal, render, gpu, espera; // ms de quatro quadros antes, os cinco do mesmo quadro; "espera" é VSync e limite de FPS
    public int chamadas, setpass, lixo;               // lixo em bytes
    public float memoria;                             // MB
}

/// Guarda os últimos quadros. Todo o espaço é reservado no começo: medir não pode criar o lixo que se quer medir.
public sealed class AnelDeQuadros
{
    readonly Quadro[] itens;
    int proximo;

    public AnelDeQuadros(int capacidade) => itens = new Quadro[capacidade];
    public int Quantos { get; private set; }
    public Quadro this[int i] => itens[(proximo - Quantos + i + itens.Length) % itens.Length]; // 0 é o mais antigo

    public void Por(in Quadro q)
    {
        itens[proximo] = q;
        proximo = (proximo + 1) % itens.Length;
        Quantos = Math.Min(Quantos + 1, itens.Length); // cheio, o novo entra no lugar do mais antigo
    }
}
```

## ArquivoDeQuadros.cs, o CSV

```csharp demo/unity/ArquivoDeQuadros.cs#arquivo
using System;
using System.Globalization;
using System.IO;
using System.Text;

/// O CSV, gravado enquanto o jogo roda. Quando falta memória, o sistema mata o jogo sem avisar: sobra o que já saiu para o arquivo.
public sealed class ArquivoDeQuadros : IDisposable
{
    public const double Cada = 5000; // ms entre uma descarga e outra: é o máximo que se perde
    public const string Colunas = "ms,total_ms,principal_ms,render_ms,gpu_ms,espera_ms,chamadas,setpass,gc_bytes,memoria_mb";

    readonly StreamWriter saida;
    readonly char[] texto = new char[32];
    double pendente;

    public ArquivoDeQuadros(string caminho, string sobre)
    {
        foreach (char c in ",;\t\r\n") sobre = sobre.Replace(c, '.');               // "iPhone14,2" viraria uma coluna com um quadro de 2 ms
        saida = new StreamWriter(caminho, false, new UTF8Encoding(false), 1 << 16); // 64 KB: cabem 5 s a 120 FPS, e nenhuma linha sai pela metade
        saida.Write("# " + sobre + "\n" + Colunas + "\n");
        saida.Flush();
    }

    /// Uma linha por quadro, sem criar lixo. O tempo do quadro vem na primeira coluna, que é a que o quadros.py lê; o que não foi informado fica vazio.
    public void Por(in Quadro q)
    {
        Ms(q.ms, ','); Ms(q.total, ','); Ms(q.principal, ','); Ms(q.render, ','); Ms(q.gpu, ','); Ms(q.espera, ',');
        Inteiro(q.chamadas, ','); Inteiro(q.setpass, ','); Inteiro(q.lixo, ','); Ms(q.memoria, '\n');
        pendente += q.ms;
        if (pendente >= Cada) Descarregar();
    }

    public void Descarregar() { pendente = 0; saida.Flush(); }
    public void Dispose() => saida.Dispose();

    // Sempre com ponto: em aparelho em português, o padrão é "16,67", e a vírgula parte a coluna em duas.
    void Ms(float v, char fim)
    {
        if (v >= 0f && v.TryFormat(texto, out int n, "F2", CultureInfo.InvariantCulture)) saida.Write(texto, 0, n);
        saida.Write(fim);
    }

    void Inteiro(int v, char fim)
    {
        if (v >= 0 && v.TryFormat(texto, out int n, default, CultureInfo.InvariantCulture)) saida.Write(texto, 0, n);
        saida.Write(fim);
    }
}
```

Por que não gravar tudo no fim: em um vazamento de memória, o fim não chega. O sistema mata o jogo sem chamar `OnApplicationPause` nem `OnDisable`. Assim, perdem-se no máximo 5 s. Uma linha custa menos de 1 µs em .NET 8 no computador (medido em 30/12/2026); no celular custa mais, e ainda é pouco perto de 16,7 ms.

## AnaliseDeQuadros.cs, os critérios

```csharp demo/unity/AnaliseDeQuadros.cs#analise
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
```

Com 400 gravações sorteadas (30/12/2026), de 30 a 120 FPS, ele e `quadros.py` deram o mesmo diagnóstico para o mesmo arquivo; em uma, o arredondamento trocou 33,3 por 33,4 ms no texto. Só a última linha é a mais: o script lê a coluna `ms`, e não as de CPU e GPU.

## MedidorDeQuadros.cs, a leitura da Unity

```csharp demo/unity/MedidorDeQuadros.cs#medidor
using System;
using System.Diagnostics;
using Unity.Profiling;
using UnityEngine;

/// Lê um quadro da Unity, sem alocar nada. Funciona em build de desenvolvimento e na final.
public sealed class MedidorDeQuadros : IDisposable
{
    readonly FrameTiming[] tempos = new FrameTiming[1];
    readonly ProfilerRecorder chamadas = ProfilerRecorder.StartNew(ProfilerCategory.Render, "Draw Calls Count");
    readonly ProfilerRecorder setpass = ProfilerRecorder.StartNew(ProfilerCategory.Render, "SetPass Calls Count");
    readonly ProfilerRecorder lixo = ProfilerRecorder.StartNew(ProfilerCategory.Memory, "GC Allocated In Frame"); // só existe em build de desenvolvimento
    readonly ProfilerRecorder memoria = ProfilerRecorder.StartNew(ProfilerCategory.Memory, "System Used Memory");
    long antes;

    /// Uma vez por quadro, no Update. Falso no primeiro: ele só marca a largada.
    public bool Ler(out Quadro q)
    {
        long agora = Stopwatch.GetTimestamp(); // o relógio do aparelho: pausa, câmera lenta e limite de deltaTime não mexem nele
        q = new Quadro { ms = (float)((agora - antes) * 1000.0 / Stopwatch.Frequency), total = -1f, principal = -1f, render = -1f, gpu = -1f, espera = -1f };
        bool inteiro = antes != 0;
        antes = agora;

        FrameTimingManager.CaptureFrameTimings();
        if (FrameTimingManager.GetLatestTimings(1, tempos) > 0) // zero na build final sem Frame Timing Stats, e nos quatro primeiros quadros
        {
            FrameTiming t = tempos[0];
            q.total = Informado(t.cpuFrameTime);
            q.principal = Informado(t.cpuMainThreadFrameTime); // já sem a espera pelo VSync e pela GPU
            q.render = Informado(t.cpuRenderThreadFrameTime);
            q.gpu = Informado(t.gpuFrameTime);
            q.espera = (float)t.cpuMainThreadPresentWaitTime;  // aqui zero é medida: a CPU não esperou
        }
        q.chamadas = Valor(chamadas);
        q.setpass = Valor(setpass);
        q.lixo = Valor(lixo);
        q.memoria = memoria.Valid ? memoria.LastValue / 1048576f : -1f;
        return inteiro;
    }

    /// O próximo quadro não conta: o jogo estava em segundo plano, ou carregando.
    public void Saltar() => antes = 0;

    static float Informado(double ms) => ms > 0 ? (float)ms : -1f; // zero é "não sei", e não "de graça"
    static int Valor(ProfilerRecorder r) => r.Valid ? (int)Math.Min(r.LastValue, int.MaxValue) : -1;

    public void Dispose() { chamadas.Dispose(); setpass.Dispose(); lixo.Dispose(); memoria.Dispose(); }
}
```

## GravadorDeQuadros.cs, um na cena lenta

```csharp demo/unity/GravadorDeQuadros.cs#gravador
using System.IO;
using UnityEngine;
using UnityEngine.Events;

/// Um por cena que está lenta. Espera a carga, grava, escreve o relatório no log e desliga. Ligado de novo, grava por cima.
public sealed class GravadorDeQuadros : MonoBehaviour
{
    [SerializeField, Min(1)] int alvo = 60;           // FPS que o jogo quer; o gravador não mexe no limite, só compara
    [SerializeField] float esperar = 5f;              // s de fora da conta, enquanto a cena termina de carregar
    [SerializeField, Min(1)] float segundos = 600f;   // 10 minutos: o aquecimento não aparece em 30 s
    [SerializeField] string arquivo = "tempos.csv";
    [SerializeField] UnityEvent<string> aoTerminar;   // opcional: ligue ao texto da tela, para ler sem cabo

    AnelDeQuadros anel;
    ArquivoDeQuadros csv;
    MedidorDeQuadros medidor;
    float passou, bateria;

    string Caminho => Path.Combine(Application.persistentDataPath, arquivo);

    void OnEnable()
    {
        anel = new AnelDeQuadros((int)(segundos * 120f)); // 120 FPS: 10 minutos ocupam 3 MB
        medidor = new MedidorDeQuadros();
        passou = 0f;
        bateria = SystemInfo.batteryLevel;
    }

    void Update()
    {
        if (!medidor.Ler(out Quadro q)) return;
        passou += q.ms / 1000f;
        if (passou <= esperar) return;
        if (csv == null) // só agora, porque antes o jogo ainda não escolheu o limite de quadros
        {
            csv = new ArquivoDeQuadros(Caminho, $"{SystemInfo.deviceModel} | {SystemInfo.graphicsDeviceType} | {Screen.width}x{Screen.height} | alvo {alvo} FPS | targetFrameRate {Application.targetFrameRate} | FrameTimingManager {(FrameTimingManager.IsFeatureEnabled() ? "ligado" : "desligado")} | {Build} | versão {Application.version}");
            medidor.Saltar();
            return;
        }
        anel.Por(q);
        csv.Por(q);
        if (passou >= esperar + segundos) enabled = false; // o OnDisable fecha a conta
    }

    void OnApplicationPause(bool pausado) // no celular, quem sai do jogo pode não voltar
    {
        if (!pausado) medidor?.Saltar();
        else if (csv != null) Relatar();
    }

    void OnDisable() // acabou o tempo, a cena trocou ou o jogo fechou
    {
        medidor.Dispose();
        if (csv == null) return;
        string relatorio = Relatar();
        csv.Dispose();
        csv = null;
        aoTerminar?.Invoke(relatorio);
    }

    string Relatar()
    {
        csv.Descarregar();
        string relatorio = anel.Quantos < 100 ? $"só {anel.Quantos} quadros: grave mais" : new AnaliseDeQuadros(anel, alvo).ToString();
        if (bateria > 0f) relatorio += $"\nbateria: de {bateria * 100f:F0}% a {SystemInfo.batteryLevel * 100f:F0}% em {passou / 60f:F0} min";
        Debug.Log($"{Caminho}\n{relatorio}", this);
        return relatorio;
    }

#if UNITY_EDITOR
    const string Build = "editor, que não vale como medida";
#elif DEVELOPMENT_BUILD
    const string Build = "build de desenvolvimento";
#else
    const string Build = "build final";
#endif
}
```

## O que ligar

1. Ponha `GravadorDeQuadros` em um objeto da cena lenta. *Alvo* é o FPS que o jogo quer. Para a primeira olhada, *Segundos* em 30.
2. **CPU e GPU na build final:** em *Edit → Project Settings → Player → Other Settings → Rendering*, ligue *Frame Timing Stats*. Na build de desenvolvimento isso já vem ligado. O começo do CSV diz se valeu: `FrameTimingManager ligado`. Se o jogo usa OpenGL ES no Android, ligue também *OpenGL: Profiler GPU Recorders*, na mesma lista. No OpenGL ES, essa medida pode deixar a GPU mais lenta: desligue as duas antes de publicar.
3. **A tela não pode apagar.** Ninguém toca no aparelho durante a medida, e a tela apagada corta a gravação e o teste das metades no meio. Enquanto mede, ponha `Screen.sleepTimeout = SleepTimeout.NeverSleep;` no primeiro script do jogo.
4. **Duas builds.** Com *Development Build* (em *File → Build Profiles*), para investigar; sem ela, para o número que vale:

| Coluna do CSV | Desenvolvimento | Final |
|---|---|---|
| `ms`, o tempo real do quadro | sim | sim |
| `principal_ms`, `render_ms`, `gpu_ms`, `espera_ms` | sim | com *Frame Timing Stats* |
| `chamadas`, `setpass`, `memoria_mb` | sim | sim |
| `gc_bytes`, o lixo do quadro | sim | não existe: vazio ou zero não quer dizer "sem lixo" |

`principal_ms` e `render_ms` já vêm sem a espera. CPU e GPU trabalham ao mesmo tempo, então cada uma tem o orçamento inteiro: 33,3 ms a 30 FPS, 16,7 a 60 e 8,3 a 120.

As colunas de `total_ms` a `espera_ms` são de quatro quadros antes, porque a Unity as entrega com esse atraso. Entre si, são do mesmo quadro. Para investigar um pico, procure o valor alto em cada coluna perto dele, e não só na mesma linha: uma GPU atrasada em um quadro alonga o tempo de um dos seguintes.

## Trazer o arquivo

O relatório sai no log, com o caminho do arquivo. Muitas vezes ele já basta.

**Android,** com a depuração USB ligada. Troque pelo *Package Name* do seu jogo:

```bash
adb logcat -d Unity:V "*:S"
adb pull /sdcard/Android/data/com.empresa.jogo/files/tempos.csv
python3 scripts/quadros.py tempos.csv --alvo 60
```

**iOS,** em um Mac, com o jogo instalado pelo Xcode. `devicectl list devices` mostra o nome do aparelho:

```bash
devicectl device copy from --device "Nome do iPhone" --domain-type appDataContainer --domain-identifier com.empresa.jogo --source Documents/tempos.csv --destination tempos.csv
```

**Sem cabo,** com um testador longe: ligue *Ao Terminar*, do gravador ou do teste das metades, à propriedade `text` de um texto da tela (a versão dinâmica, que recebe o relatório) e peça uma foto.

## Fecha ou congela de vez

O CSV fica no aparelho, até 5 s antes do fim. Traga o arquivo e olhe a última coluna, `memoria_mb`: se ela sobe até a última linha, foi memória. Depois pergunte o motivo ao sistema.

**Android 11 ou mais novo:**

```bash
adb shell dumpsys activity exit-info com.empresa.jogo
adb logcat -d -b crash
```

| Motivo | O que é |
|---|---|
| `LOW_MEMORY`, ou `SIGNALED` com status 9 em aparelho que não sabe dizer | faltou memória: `texture-compression`, e `unity-addressables-build-size` para soltar o que não usa mais |
| `ANR` | a thread principal parou de responder: laço sem fim, ou carga pesada sem ser assíncrona |
| `APP CRASH(EXCEPTION)` ou `APP CRASH(NATIVE)` | erro no código: o motivo está no `logcat` |

**iOS:** os relatórios estão no aparelho. `devicectl device info files --device "Nome do iPhone" --domain-type systemCrashLogs` mostra a lista. Um relatório *Jetsam* na hora em que o jogo fechou é falta de memória: nele, só o processo que o sistema fechou tem o campo `reason`.

## TesteDasMetades.cs, o gargalo em 75 s

No celular não há Inspector para ligar e desligar as coisas. Este componente faz os cortes sozinho e escreve o placar no log.

```csharp demo/unity/PlacarDeCortes.cs#placar
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

/// Compara a cena normal com cada corte. O que conta é o trabalho (o maior entre CPU e GPU): no celular o VSync não desliga, e o tempo de quadro anda em degraus.
public sealed class PlacarDeCortes
{
    public const double Decide = 0.2; // um corte que tira 20% do trabalho aponta o gargalo. Ponto de partida
    readonly List<(string nome, string culpado, AnaliseDeQuadros a)> cortes = new List<(string, string, AnaliseDeQuadros)>();
    readonly List<AnaliseDeQuadros> normais = new List<AnaliseDeQuadros>();

    /// Antes e depois dos cortes: se as duas não batem, o aparelho esquentou no meio, e a conta não vale.
    public void Normal(AnaliseDeQuadros a) => normais.Add(a);
    public void Corte(string nome, string culpado, AnaliseDeQuadros a) => cortes.Add((nome, culpado, a));

    // Uma régua só para todos. Se faltou a GPU em alguma medida, vale a média do tempo de quadro em todas: a mediana só anda em degraus.
    bool TemGpu => normais.Concat(cortes.Select(c => c.a)).All(a => a.Gpu > 0);
    double Peso(AnaliseDeQuadros a) => TemGpu ? a.Trabalho : a.Media;

    public string Veredito()
    {
        double normal = normais.Average(Peso), balanco = normais.Max(Peso) / normais.Min(Peso) - 1;
        if (balanco > Decide / 2) return Texto($"a cena normal variou {balanco * 100:F0}% entre o começo e o fim: deixe o aparelho esfriar e repita");
        var decidem = cortes.Where(c => 1 - Peso(c.a) / normal >= Decide).OrderBy(c => Peso(c.a)).ToArray();
        return decidem.Length == 0 ? "nenhum corte muda: o limite é VSync, rede ou disco, ou o custo está espalhado. Abra o Profiler" : "gargalo: " + string.Join("; depois ", decidem.Select(c => c.culpado));
    }

    public override string ToString() => Texto($"normal: {normais.Average(Peso):F1} ms {(TemGpu ? "de trabalho" : "por quadro, porque a GPU não foi informada")}\n")
        + string.Concat(cortes.Select(c => Texto($"{c.nome}: {Peso(c.a):F1} ms ({(Peso(c.a) / normais.Average(Peso) - 1) * 100:+0;-0;0}%)\n"))) + Veredito();

    static string Texto(FormattableString s) => s.ToString(CultureInfo.InvariantCulture);
}
```

```csharp demo/unity/TesteDasMetades.cs#metades
using System;
using System.Collections;
using System.Collections.Generic;
using System.Linq;
using UnityEngine;
using UnityEngine.Events;
using UnityEngine.Rendering.Universal;
using UnityEngine.SceneManagement;

/// Corta uma coisa por vez, sozinho, no aparelho, e escreve no log o que cada corte economiza. Leva cerca de 75 s. Use com o GravadorDeQuadros desligado.
public sealed class TesteDasMetades : MonoBehaviour
{
    [SerializeField, Min(1)] int alvo = 60;
    [SerializeField] float esperar = 10f, medir = 8f; // s: a carga da cena, e cada corte
    [SerializeField] Camera visao;                    // a que desenha o jogo; vazia, vale a que tem a tag MainCamera
    [SerializeField] Behaviour[] logica;              // os scripts do jogo que rodam todo quadro
    [SerializeField] UnityEvent<string> aoTerminar;   // opcional: ligue ao texto da tela, para ler sem cabo

    readonly PlacarDeCortes placar = new PlacarDeCortes();
    MedidorDeQuadros medidor;
    AnaliseDeQuadros medida;

    void OnEnable() => medidor = new MedidorDeQuadros();
    void OnDisable() => medidor.Dispose();
    void OnApplicationPause(bool pausado) { if (!pausado) medidor?.Saltar(); } // o tempo fora do jogo não é quadro

    IEnumerator Start()
    {
        yield return new WaitForSecondsRealtime(esperar);
        yield return StartCoroutine(Medir());
        placar.Normal(medida);
        foreach (var (nome, culpado, cortar) in Cortes())
        {
            cortar(true);
            yield return StartCoroutine(Medir());
            cortar(false);
            placar.Corte(nome, culpado, medida);
        }
        yield return StartCoroutine(Medir());
        placar.Normal(medida);
        string resultado = placar.ToString();
        Debug.Log(resultado, this);
        aoTerminar?.Invoke(resultado);
    }

    IEnumerator Medir()
    {
        yield return new WaitForSecondsRealtime(1f); // CPU e GPU chegam com quatro quadros de atraso, e o corte leva alguns quadros para valer
        var anel = new AnelDeQuadros((int)(medir * 120f));
        medidor.Saltar();
        for (float passou = 0f; passou < medir;)
        {
            yield return null;
            if (!medidor.Ler(out Quadro q)) continue;
            anel.Por(q);
            passou += q.ms / 1000f;
        }
        medida = new AnaliseDeQuadros(anel, alvo);
    }

    List<(string nome, string culpado, Action<bool> cortar)> Cortes()
    {
        // Só o que está ligado agora: na volta, nada que estava desligado pode acordar.
        GameObject[] raizes = SceneManager.GetActiveScene().GetRootGameObjects();
        Renderer[] metade = raizes.SelectMany(r => r.GetComponentsInChildren<Renderer>()).Where(r => r.enabled).Where((r, i) => i % 2 == 0).ToArray();
        Light[] luzes = raizes.SelectMany(r => r.GetComponentsInChildren<Light>()).Where(l => l.shadows != LightShadows.None).ToArray();
        LightShadows[] sombras = luzes.Select(l => l.shadows).ToArray();
        Behaviour[] rodando = logica.Where(b => b && b.enabled).ToArray();
        UniversalAdditionalCameraData dados = (visao ? visao : Camera.main).GetUniversalAdditionalCameraData();
        bool pos = dados.renderPostProcessing;
        int largura = Display.main.renderingWidth, altura = Display.main.renderingHeight;
        float tempo = Time.timeScale;

        return new List<(string, string, Action<bool>)>
        {
            ("metade da resolução", "GPU, pixels", sim => Display.main.SetRenderingResolution(sim ? largura / 2 : largura, sim ? altura / 2 : altura)), // só muda em Android e iOS
            ("metade dos objetos", "CPU (chamadas) ou vértices", sim => { foreach (Renderer r in metade) if (r) r.enabled = !sim; }),
            ("sem sombra", "segunda passada da cena", sim => { for (int i = 0; i < luzes.Length; i++) if (luzes[i]) luzes[i].shadows = sim ? LightShadows.None : sombras[i]; }),
            ("sem pós-processamento", "passes de tela", sim => dados.renderPostProcessing = pos && !sim),
            ("lógica parada", "CPU, código do jogo", sim => { Time.timeScale = sim ? 0f : tempo; foreach (Behaviour b in rodando) if (b) b.enabled = !sim; }),
        };
    }
}
```

Ponha em um objeto da cena lenta, arraste a câmera (vazia, vale a da tag *MainCamera*) e, em *Logica*, os scripts que rodam todo quadro: inimigos, geração de mapa, interface. O jogo precisa ficar em um ponto que represente o problema, sem ninguém jogar. Ele só mexe na cena ativa. Sem a URP, apague as linhas que usam `dados` e o `using` dela.

| Corte | O que o componente faz | À mão, para uma build de comparação |
|---|---|---|
| metade da resolução | `Display.main.SetRenderingResolution` com metade de cada lado: um quarto dos pixels, com a interface junto | *Render Scale* em 0,5, em *Quality* no URP Asset. A interface continua na resolução cheia |
| sem sombra | `shadows` em `None` em cada luz | *Main Light → Cast Shadows*, em *Lighting* no URP Asset |
| sem pós | `renderPostProcessing` da câmera | *Post Processing* na câmera |
| cor lisa | não faz: ele não sabe qual material serve no seu jogo | troque `sharedMaterials` de cada `Renderer` opaco por um material *Unlit*. Se só isso decide, o peso é do shader ou das texturas |
| lógica parada | `Time.timeScale = 0`, que para a física e a animação, e desliga os scripts da lista | |

- **A resolução decide, e o *Render Scale* não?** Os pixels são da interface: painel transparente em tela cheia, um por cima do outro.
- **Os dois decidem?** *Render Scale* de 0,7 a 0,85 é o conserto mais rápido que existe, e o texto do jogo continua nítido (ponto de partida: olhe no aparelho). Depois procure transparência empilhada, com a vista *Overdraw* do Rendering Debugger (abaixo).
- **Pelo código:** `UniversalRenderPipeline.asset.renderScale = 0.8f`. No editor, isso muda o asset do projeto e fica depois do Play.

## Limite de quadros e VSync no celular

- **`targetFrameRate` em -1, o padrão, são 30 FPS** no Android e no iOS, em qualquer tela.
- **`vSyncCount` não vale nada ali.** O VSync não desliga: em uma tela de 60 Hz, o quadro sai a cada 16,7, 33,3 ou 50 ms, sem meio-termo. Um jogo que precisa de 18 ms vive entre 60 e 30. Por isso o placar compara o trabalho, e não o tempo de quadro.
- **O valor desce para um divisor da tela.** Pedir 25 em 60 Hz dá 20. O caso que mais engana é pedir 60 em tela de 90 Hz: dá 45.
- **Um quadro curto, um longo, e a média certa?** No Player do Android, em *Resolution and Presentation*, ligue *Optimized Frame Pacing*: ele espaça os quadros por igual.
- **120 FPS no iPhone** pede *Enable ProMotion Support*, no Player do iOS. Sem ele, a tela responde 60.
- **No computador é o contrário:** com `vSyncCount` maior que zero, `targetFrameRate` é ignorado.

O FPS real é a tela dividida por um número inteiro, e a mediana entrega qual:

| `p50` do relatório | FPS | O que costuma ser |
|---|---|---|
| 33,3 ms | 30 | o limite padrão, ou trabalho entre 16,7 e 33,3 ms em tela de 60 Hz |
| 22,2 ms | 45 | alvo 60 em tela de 90 Hz: peça 90, ou fique com 45 |
| 20,8 ms | 48 | alvo 60 em tela de 144 Hz: peça 72 |
| 16,7 ms | 60 | no alvo |

`Screen.currentResolution.refreshRateRatio.value` diz quantos Hz a tela tem agora. Leia na hora de escolher: o aparelho pode mudar isso com o jogo aberto.

Escolha o alvo pelo trabalho medido, e não pelo desejo. Trinta constantes é melhor que 45 oscilando:

| Alvo | Orçamento de cada uma, CPU e GPU | Para aguentar uma sessão longa |
|---|---|---|
| 30 FPS | 33,3 ms | até 22 ms |
| 60 FPS | 16,7 ms | até 11 ms |
| 120 FPS | 8,3 ms | até 5 ms |

A última coluna é 65% do orçamento, para o aparelho descansar entre um quadro e outro. É ponto de partida da prática da área, e não regra.

## Aquecimento e bateria

1. Aparelho frio, brilho fixo, **fora do carregador e do cabo USB**, que também carrega: isso esquenta, e há telefone que baixa a tela para 60 Hz enquanto carrega. Ligue o cabo só depois, para trazer o arquivo.
2. Grave 10 minutos na mesma cena, com o mesmo caminho. O relatório compara o último quarto com o primeiro: `fim/início` acima de 1,25 é piora.
3. A linha seguinte separa os três motivos. Chamadas subindo: objetos que não somem. Memória subindo: vazamento. Nada subindo: aquecimento.
4. A bateria sai na última linha, do começo ao fim da gravação. Compare o jogo a 30 e a 60 FPS.

Contra o aquecimento, nesta ordem:

- **Alvo menor em menu, pausa e mapa:** `OnDemandRendering.renderFrameInterval = 2`, de `UnityEngine.Rendering`, desenha um quadro a cada dois e mantém os toques e a lógica no ritmo de antes. Volte a 1 no jogo.
- **Trabalho dentro da coluna "sessão longa"** da tabela acima.
- **Reagir antes do corte:** o [Adaptive Performance](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/runtime-performance-scaling/adaptive-performance/introduction) avisa quando o aparelho vai reduzir a velocidade (`WarningLevel.ThrottlingImminent`), e aí você baixa o *Render Scale*. Nem todo aparelho informa.

## O Profiler no aparelho

**Sem cabo nenhum, com a URP:** em build de desenvolvimento, dois toques com três dedos abrem o Rendering Debugger. *Display Stats* mostra os tempos de CPU e de GPU e, em *Bottlenecks*, qual dos dois limitou os últimos 60 quadros. As outras vistas, como *Overdraw*, só entram na build se você desligar *Strip Debug Variants*, em *Project Settings → Graphics → URP Global Settings*. Na 6.7, esse ajuste se chama *Strip Runtime Debug Shaders*, e a janela pede também *Managed Code Variant* em *Checked*, no Player.

1. Em *File → Build Profiles*, ligue *Development Build* e *Autoconnect Profiler* e use *Build And Run*.
2. Abra *Window → Analysis → Profiler*. Na lista de alvos, ao lado do botão de gravar, escolha o aparelho.
   - **Por cabo, no Android:** `AndroidProfiler(ADB@127.0.0.1:34999)`. Se ele sumiu depois de reiniciar o adb: `adb forward tcp:34999 localabstract:Unity-com.empresa.jogo`.
   - **Por Wi-Fi, Android e iOS:** os dois na mesma rede, com os dados móveis desligados. O firewall precisa liberar as portas 54998 a 55511.
3. Ligue o módulo *Highlights*, que vem desligado. Ele marca os quadros acima do alvo e diz se foi CPU ou GPU.
4. Em *CPU Usage*, a vista *Hierarchy* ordenada por *Time ms* mostra o que custa caro. A coluna *GC Alloc* mostra o lixo. A vista *Timeline* mostra quem espera por quem.
5. Deixe *Deep Profile* desligado: ele pesa em cada chamada e muda o resultado. Para saber de onde vem o lixo, ligue *Call Stacks* com `GC.Alloc`.

**Por que não medir no editor.** O jogo roda na mesma thread que as janelas do editor, com a placa do seu computador. O editor não usa o VSync da GPU, e `GetComponent` aloca memória ali e na build não. Serve para achar um script lento e conferir o conserto. O número que vale é o do aparelho.

**Frame Debugger,** em *Window → Analysis → Frame Debugger*, lista o quadro desenho por desenho. Ele se liga também à build de desenvolvimento no aparelho. Use quando o placar acusar chamadas, sombra ou passe de tela: cada evento mostra o que foi desenhado e, em *Batch cause*, por que não entrou no lote anterior.

## O que aparece no Profiler e qual skill abrir

| No Profiler | O que é | Abra |
|---|---|---|
| `WaitForTargetFPS` grande | sobra: é o limite de quadros esperando. Dentro de `Gfx.WaitForPresentOnGfxThread`, é a espera pela GPU | nada a cortar; veja o limite, acima |
| `Gfx.WaitForPresentOnGfxThread` na thread principal, com `Gfx.PresentFrame` na de render | a CPU espera a GPU, ou o VSync | o teste das metades |
| `GC.Alloc` todo quadro, e `GC.Collect` no quadro do engasgo | lixo | `object-pooling` |
| `Shader.CreateGPUProgram` ou `CreateGraphicsGraphicsPipelineImpl` no engasgo | shader compilado na primeira vez que aparece | `object-pooling`, "Engasga só no primeiro tiro" |
| `RenderLoop.DrawSRPBatcher` caro, com *SetPass Calls* alto no módulo *Rendering* | chamadas e trocas de shader | `draw-call-batching` |
| `CullScriptable` caro | objetos e luzes demais para testar a cada quadro | `draw-call-batching`, `procedural-instancing` |
| *Triangles* alto, e "metade dos objetos" decidiu | malha pesada ao longe | `level-of-detail` |
| `MainLightShadow` ou `AdditionalLightsShadow` | a cena desenhada de novo para a sombra | `soft-shadows` |
| `UberPostProcess` | pós-processamento | menos efeitos, e o *Render Scale* |
| `CopyColor` ou `CopyDepth` que ninguém pediu | cópia da tela inteira | desligue *Opaque Texture* e *Depth Texture* no URP Asset |
| `FixedBehaviourUpdate` e `Physics.Processing` várias vezes no mesmo quadro | a física corre atrás do atraso | `fixed-timestep` |
| *Texture Memory* domina o módulo *Memory* | textura sem compressão ou grande demais | `texture-compression` |
| *Total Used Memory* sobe a cada fase e não desce | conteúdo que ninguém soltou | `unity-addressables-build-size` |

Fora desta tabela, a linha mais cara costuma ter o nome de um script seu, dentro de `Update.ScriptRunBehaviourUpdate`. O conserto é no script.

## Conferir no aparelho

- Grave 30 s no menu, parado: a mediana é 33,3 ms com o limite padrão, e 16,7 com o alvo em 60. Se não mudou, outro script escreve em `targetFrameRate` depois do seu: o começo do CSV mostra o valor que valia.
- Mate o jogo no meio da gravação, com `adb shell am force-stop com.empresa.jogo`: o CSV está lá, sem os 5 s finais, no máximo.
- `python3 scripts/quadros.py tempos.csv --alvo 60` mostra o mesmo p50 e o mesmo p99 que o log do jogo.
- No Profiler, em *Hierarchy*, a linha do `GravadorDeQuadros` mostra 0 B em *GC Alloc* enquanto ele grava. O lixo sai ao abrir o arquivo e no fim, no relatório.
- Rode `TesteDasMetades` duas vezes: o mesmo corte fica em primeiro. Se a cena normal variou mais de 10% entre o começo e o fim, o próprio placar manda esfriar e repetir.

## Só na Unity

- **Aparelho folgado engana.** Quando sobra tempo, ele baixa a velocidade para poupar bateria, e o mesmo trabalho leva mais milissegundos. Compare medidas de quando o jogo passa do orçamento.
- **`gpu_ms` maior que o quadro no iPhone** é conhecido: a medida conta os buracos entre as fases da GPU. Se o relatório culpar a GPU, confirme com a metade da resolução.
- **`gpu_ms` vazio:** se o CSV começa com `FrameTimingManager ligado`, o aparelho é que não informou, e o relatório avisa. Fica o teste das metades, que passa a usar a média do tempo de quadro.
- **`OnApplicationQuit` não salva nada no celular:** o iOS suspende o jogo em vez de fechar, e o Android pode matar sem avisar. Vale para o save do jogo também.
- **Vírgula no CSV.** `ToString("F2")` escreve "16,67" em um telefone em português, e `quadros.py` leria 16 em todas as linhas. O mesmo vale para o nome "iPhone14,2". Por isso o gravador força o ponto.
- **`Time.deltaTime` como medida:** pausa zera, câmera lenta divide e `maximumDeltaTime` corta justamente o pico que você procura. O gravador lê o relógio do aparelho.
- **Contador de FPS na tela** com `OnGUI` ou texto refeito a cada quadro gera o lixo que você está caçando.
- **Qualidade diferente por plataforma.** Cada nível de *Quality* pode usar outro URP Asset. Se o ajuste não muda nada no celular, você mexeu no do PC.
- **Lembre de tirar:** o gravador, o `NeverSleep` e o *Frame Timing Stats* saem antes de publicar.

Páginas abertas em 30/12/2026: [targetFrameRate](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/application/targetframerate), [vSyncCount](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/qualitysettings/vsynccount), [FrameTimingManager](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/profile-rendering/frame-timing-manager/manager), [o que cada tempo mede](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/profile-rendering/frame-timing-manager/counter-reference), [Frame Timing Stats na build final](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/profile-rendering/frame-timing-manager/enable), [ProfilerRecorder](https://docs.unity.com/en-us/engine/6000.3/script-reference/unity/profiling/profilerrecorder), [contadores, e quais existem na build final](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/profiler/counters-reference), [janela do Profiler](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/profiler/window), [módulo CPU Usage](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/profiler/visualizing-data/cpu/cpu), [módulo Memory](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/profiler/visualizing-data/memory/memory), [módulo Rendering](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/profile-rendering/profiler-rendering), [marcadores do Profiler](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/profiler/markers), [marcadores da URP](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/in-urp/understand-performance/analyze-your-project), [marcadores de shader](https://docs.unity.com/en-us/engine/6000.3/manual/materials-and-shaders/shaders/shader-troubleshooting/shader-reduce-stalling/shader-prevent-stutter/shader-pso-trace-warming/shader-prewarm), [ajustes de desempenho da URP](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/in-urp/optimize-for-better-performance), [URP Asset](https://docs.unity.com/en-us/engine/6000.3/manual/render-pipelines/universal-render-pipeline/urp-reference/universalrp-asset), [Rendering Debugger](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/in-urp/understand-performance/rendering-debugger/use), [Rendering Debugger na 6.7](https://docs.unity.com/en-us/engine/6000.7/manual/analysis/graphics-performance-profiling/in-urp/understand-performance/rendering-debugger/use), [Managed Code Variant na 6.7](https://docs.unity.com/en-us/engine/6000.7/manual/building-and-publishing/managed-code-variants), [sleepTimeout](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/screen/sleeptimeout), [o que o Rendering Debugger mostra](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/in-urp/understand-performance/rendering-debugger/reference), [FrameTiming](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/frametiming), [OnApplicationQuit](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/monobehaviour/onapplicationquit), [SetRenderingResolution](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/display/setrenderingresolution), [Profiler no Android](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/android/developing/testing-and-debugging/profile-on-an-android-device), [no iOS](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/iphone/ios-developing/ios-testing-and-debugging/ios-profile-device), [medir no aparelho e no editor](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/profiler/profiling-applications/profiling-collect-data-introduction), [módulo Highlights](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/profiler/visualizing-data/highlights), [Frame Debugger](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/profile-rendering/frame-debugger/debug), [no aparelho](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/profile-rendering/frame-debugger/attach), [Batch cause](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/graphics-performance-profiling/profiling/frame-debugger-window-event-information), [GetComponent aloca no editor](https://docs.unity.com/en-us/engine/6000.3/manual/analysis/performance-memory/managed-memory/track-garbage-collection), [OnDemandRendering](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/rendering/ondemandrendering), [Player do Android](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/android/getting-started/class-player-settings), [Player do iOS](https://docs.unity.com/en-us/engine/6000.3/manual/platform-specific/iphone/getting-started/class-player-settings-ios), [persistentDataPath](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/application/persistentdatapath), [adb](https://developer.android.com/tools/adb), [logcat](https://developer.android.com/tools/logcat), [por que o Android fechou o jogo](https://developer.android.com/reference/android/app/ApplicationExitInfo), [o comando exit-info](https://raw.githubusercontent.com/aosp-mirror/platform_frameworks_base/android14-release/services/core/java/com/android/server/am/ActivityManagerService.java), [relatório Jetsam](https://developer.apple.com/documentation/xcode/identifying-high-memory-use-with-jetsam-event-reports) e [devicectl](https://developer.apple.com/documentation/xcode/interacting-with-devices-using-the-command-line).
