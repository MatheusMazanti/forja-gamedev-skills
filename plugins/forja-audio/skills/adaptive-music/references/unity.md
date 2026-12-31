# Adaptive music na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6 (6000.0 ou mais nova), com o áudio que já vem na engine.

| Arquivo | Para quê | Onde vai |
|---|---|---|
| `Compasso.cs`, `Agenda.cs`, `Tensao.cs`, `Calma.cs` | próximo compasso, ordem das trocas, ganho das camadas e volta à calma | classes comuns, testadas |
| `Trilha.cs` | cria os `AudioSource`, agenda e mistura | um objeto da cena |
| `EstadoDoMix.cs`, `MixDaTrilha.cs` | menu abafado e aviso por cima, com snapshots | a conta, testada, e o mesmo objeto |

O teste, em [TrilhaTestes.cs](../demo/unity/TrilhaTestes.cs), imita o relógio do áudio a 30, 60 e 144 FPS. Com compassos de 1 s, o combate pedido em 0,74 s entra em 1,00 s, e a exploração volta no instante em que a vitória acaba. Com 10 combates em 1 minuto, a música troca de trecho duas vezes: na entrada do primeiro e 6 s depois do último. [MixTestes.cs](../demo/unity/MixTestes.cs) confere menu e aviso ao mesmo tempo.

## Importe o áudio para o loop fechar

| No Inspector do clipe | Valor | Por quê |
|---|---|---|
| arquivo de origem | WAV, com um número inteiro de compassos e a cauda já dobrada para o começo (o comando está no `SKILL.md`) | a Unity [converte tudo de novo na importação](https://docs.unity.com/en-us/engine/6000.3/manual/audio/reference/class-audio-clip) (aberta em 30/12/2026), e o silêncio que o MP3 ganha nas pontas entra junto |
| *Load Type* | *Compressed In Memory* | em *Streaming*, cada camada lê o disco por conta própria e começa quando o fluxo abre |
| *Preload Audio Data* | ligado | sem ele, a carga que `Trilha` pede no começo trava o quadro |
| *Compression Format* | *Vorbis* | se ouvir um clique na emenda, teste com *PCM*: se sumir, era a compressão |
| *Sample Rate Setting* | *Preserve*, igual em todas as camadas | taxas diferentes mudam o número de amostras |
| *Force To Mono* | desligado | com ele vem *Normalize*, que muda o volume de cada camada por conta própria |

O `AudioClip` não guarda BPM. Escreva `bpm` e `batidas` em cada trecho do componente. No começo, `Trilha` avisa no console se um loop não fecha em compassos ou se uma camada tem duração diferente das outras.

## As contas

```csharp demo/unity/Compasso.cs#compasso
using System;

/// A grade de compassos de um trecho, no relógio do áudio (AudioSettings.dspTime).
/// Tudo em double: depois de 1 hora, um float já anda em degraus de 0,24 ms.
public readonly struct Compasso
{
    public readonly double inicio, batida, duracao; // segundos

    public Compasso(double inicio, double bpm, int batidas)
    {
        this.inicio = inicio;
        batida = 60.0 / bpm;
        duracao = batida * batidas;
    }

    /// O começo do próximo compasso que ainda dá tempo de agendar.
    public double Proximo(double agora, double margem) => inicio + Math.Max(0, Math.Ceiling((agora + margem - inicio) / duracao)) * duracao;

    /// Quanto um loop passa (ou falta) de um número inteiro de compassos. Mais de 1 ms, e ele sai do lugar a cada volta.
    public double Sobra(double segundos) => segundos - Math.Max(1, Math.Round(segundos / duracao)) * duracao;
}
```

```csharp demo/unity/Agenda.cs#agenda
using System;

/// Decide quando cada trecho entra. Uma troca por vez: o pedido que chega durante a espera fica para o compasso seguinte.
public sealed class Agenda
{
    public int Atual { get; private set; }
    public int Saindo { get; private set; } = -1;
    public int Proximo { get; private set; } = -1;
    public double Troca { get; private set; } // instante em que Proximo entra
    public double Inicio => grade.inicio;     // instante em que Atual entrou

    Compasso grade, gradeNova;
    double batidaDaSaida = 1;

    public Agenda(int primeiro, Compasso grade) { Atual = primeiro; this.grade = grade; }

    /// Livre para marcar outra troca: nada esperando, e o trecho anterior já sumiu.
    public bool Livre => Proximo < 0 && Saindo < 0;

    /// true: agende o trecho com PlayScheduled(Troca). bpm e batidas são os do trecho novo.
    public bool Pedir(int trecho, double bpm, int batidas, double agora, double margem)
    {
        if (trecho == Atual || !Livre) return false;
        Marcar(trecho, bpm, batidas, grade.Proximo(agora, margem));
        return true;
    }

    /// Marca um instante exato. É a volta da vitória, que entra quando ela acaba.
    public void Marcar(int trecho, double bpm, int batidas, double quando)
    {
        Proximo = trecho;
        Troca = quando;
        gradeNova = new Compasso(quando, bpm, batidas); // o trecho começa do início, então a contagem recomeça nele
    }

    /// Chame todo quadro. Devolve o trecho que acabou de sumir e já pode parar, ou -1.
    public int Passo(double agora)
    {
        if (Proximo >= 0 && agora >= Troca)
        {
            (Saindo, Atual, Proximo) = (Atual, Proximo, -1);
            batidaDaSaida = grade.batida;
            grade = gradeNova;
        }
        if (Saindo < 0 || GanhoDaSaida(agora) > 0f) return -1;
        int sumiu = Saindo;
        Saindo = -1;
        return sumiu;
    }

    /// Ganho do trecho que saiu: some em uma batida.
    public float GanhoDaSaida(double agora) => (float)Math.Min(1, Math.Max(0, 1 - (agora - grade.inicio) / batidaDaSaida));
}
```

```csharp demo/unity/Tensao.cs#tensao
using System;

/// O estado do jogo em um número de 0 a 1. Sobe rápido e desce devagar, senão a música vira sirene.
[Serializable]
public sealed class Tensao
{
    public float sobe = 1f, desce = 6f; // s de ponta a ponta
    public float Valor { get; private set; }

    public void Passo(float pedida, float dt)
    {
        pedida = Math.Min(1f, Math.Max(0f, pedida));
        Valor = pedida > Valor ? Math.Min(pedida, Valor + dt / sobe) : Math.Max(pedida, Valor - dt / desce);
    }

    /// Ganho linear de uma camada, para AudioSource.volume: começa a soar em entra e fica cheia em cheia. Com as duas em 0, toca sempre.
    public float Ganho(float entra, float cheia) => cheia <= entra ? (Valor >= entra ? 1f : 0f) : Math.Min(1f, Math.Max(0f, (Valor - entra) / (cheia - entra)));

    /// O AudioMixer pede decibéis, e não o ganho. -80 dB é o fundo dele.
    public static float EmDb(float ganho) => ganho <= 0.0001f ? -80f : 20f * (float)Math.Log10(ganho);
}
```

```csharp demo/unity/Calma.cs#calma
using System;

/// O trecho que a música deve seguir. O perigo vale na hora; a volta ao trecho 0 espera a calma durar, senão a música vira sirene.
[Serializable]
public sealed class Calma
{
    public float espera = 6f; // s seguidos de trecho 0 pedido antes de a música voltar a ele
    public int Trecho { get; private set; }
    float desde;

    /// Uma vez por quadro, com o que o jogo pede agora.
    public void Passo(int pedido, float dt)
    {
        desde = pedido == 0 ? desde + dt : 0f;
        if (pedido != 0 || desde >= espera) Trecho = pedido;
    }

    /// Sem esperar: depois da vitória, a calma já veio.
    public void Voltar(int pedido) => Trecho = pedido;
}
```

## Trilha.cs

```csharp demo/unity/Trilha.cs#trilha
using System;
using System.Collections;
using UnityEngine;
using UnityEngine.Audio;

// A trilha inteira. O jogo só faz duas coisas: escreve TensaoPedida e chama IrPara com o estado atual.
public sealed class Trilha : MonoBehaviour
{
    [Serializable] public sealed class Camada
    {
        public AudioClip clipe;
        public float entra, cheia; // tensão em que começa a soar e em que fica cheia; 0 e 0 toca sempre
        [NonSerialized] public AudioSource fonte;
    }

    [Serializable] public sealed class Trecho
    {
        public string nome;
        public double bpm = 120;   // o AudioClip não guarda o andamento: informe aqui
        public int batidas = 4;    // por compasso
        public bool umaVez;        // vitória e derrota
        public Camada[] camadas;
    }

    [SerializeField] Trecho[] trechos; // o 0 toca primeiro
    [SerializeField] AudioMixerGroup saida;
    [SerializeField] Tensao tensao = new Tensao();
    [SerializeField] Calma calma = new Calma();
    const double Margem = 0.15; // s de antecedência para o áudio preparar o clipe

    public float TensaoPedida { get; set; } // 0 a 1

    Agenda agenda;
    int pedido, deUmaVez = -1;

    /// Pode ser chamada em todo quadro. Vitória e derrota, peça uma vez só: a música volta sozinha.
    public void IrPara(int trecho)
    {
        if (trechos[trecho].umaVez) deUmaVez = trecho; else pedido = trecho;
    }

    IEnumerator Start()
    {
        foreach (Trecho t in trechos) foreach (Camada c in t.camadas)
        {
            c.fonte = gameObject.AddComponent<AudioSource>();
            c.fonte.playOnAwake = false;
            c.fonte.clip = c.clipe;
            c.fonte.loop = !t.umaVez;
            c.fonte.priority = 0; // acima de 32 sons, a Unity cala os de menor prioridade, e a camada muda seria a primeira
            c.fonte.outputAudioMixerGroup = saida;
            c.clipe.LoadAudioData();
        }
        foreach (Trecho t in trechos) foreach (Camada c in t.camadas)
        {
            while (c.clipe.loadState == AudioDataLoadState.Loading) yield return null;
            double sobra = new Compasso(0, t.bpm, t.batidas).Sobra(Duracao(c.clipe));
            if (!t.umaVez && Math.Abs(sobra) > 0.001) Debug.LogWarning($"{c.clipe.name}: o loop não fecha em compassos, sobram {sobra * 1000:F0} ms. Confira o BPM e o arquivo.", c.clipe);
            if (c.clipe.samples != t.camadas[0].clipe.samples) Debug.LogWarning($"{c.clipe.name}: duração diferente da primeira camada de {t.nome}. Elas saem de sincronia no primeiro loop.", c.clipe);
        }
        double inicio = AudioSettings.dspTime + Margem;
        agenda = new Agenda(0, new Compasso(inicio, trechos[0].bpm, trechos[0].batidas));
        Tocar(0, inicio);
    }

    void Update()
    {
        if (agenda == null) return; // ainda carregando
        double agora = AudioSettings.dspTime;

        int sumiu = agenda.Passo(agora);
        if (sumiu >= 0) foreach (Camada c in trechos[sumiu].camadas) c.fonte.Stop();

        Trecho atual = trechos[agenda.Atual];
        calma.Passo(pedido, Time.unscaledDeltaTime);
        int quer = deUmaVez >= 0 ? deUmaVez : calma.Trecho;
        if (atual.umaVez && agenda.Livre) // a vitória já marca a volta, para o instante em que ela acaba
        {
            agenda.Marcar(pedido, trechos[pedido].bpm, trechos[pedido].batidas, agenda.Inicio + Duracao(atual.camadas[0].clipe));
            Tocar(pedido, agenda.Troca);
            calma.Voltar(pedido);
        }
        else if (agenda.Pedir(quer, trechos[quer].bpm, trechos[quer].batidas, agora, Margem))
        {
            Tocar(quer, agenda.Troca);
            deUmaVez = -1;
        }

        tensao.Passo(TensaoPedida, Time.unscaledDeltaTime);
        for (int i = 0; i < trechos.Length; i++)
        {
            float ganho = i == agenda.Atual || i == agenda.Proximo ? 1f : i == agenda.Saindo ? agenda.GanhoDaSaida(agora) : 0f;
            foreach (Camada c in trechos[i].camadas) c.fonte.volume = ganho * tensao.Ganho(c.entra, c.cheia);
        }
    }

    // Todas as camadas no mesmo instante, inclusive as mudas: iniciada na hora de entrar, a camada sai fora do tempo.
    void Tocar(int trecho, double quando) { foreach (Camada c in trechos[trecho].camadas) c.fonte.PlayScheduled(quando); }
    static double Duracao(AudioClip clipe) => (double)clipe.samples / clipe.frequency; // clipe.length é float
}
```

No Inspector, na ordem que o jogo vai usar:

| Trecho | *Uma Vez* | Camadas (*Entra*, *Cheia*) |
|---|---|---|
| 0, exploração | não | base (0, 0), ritmo (0, 0,5), tensão (0,5, 1) |
| 1, combate | não | combate (0, 0) |
| 2, vitória | sim | vitória (0, 0), com pelo menos um compasso |

No jogo, em todo quadro: `trilha.TensaoPedida = tensao;` e `trilha.IrPara(emCombate ? 1 : 0);`. O combate vale na hora, e a exploração, o trecho 0, só depois de *Espera* segundos seguidos de calma. Na vitória, uma vez: `trilha.IrPara(2);`. O pedido feito a menos de 0,15 s do compasso fica para o seguinte.

## Menu e aviso, com AudioMixer

Crie um AudioMixer com os grupos *Musica* e *Avisos*, ligue *Musica* no campo `saida` da `Trilha`, ponha o tocador de avisos no grupo *Avisos* e faça três snapshots:

| Snapshot | O que muda em *Musica* |
|---|---|
| normal | 0 dB, *Lowpass Simple* em 22.000 Hz |
| menu | *Lowpass Simple* em 800 Hz |
| aviso | −6 dB |

```csharp demo/unity/EstadoDoMix.cs#estado
using System;

public enum Mix { Normal, Menu, Aviso }

/// Qual mix vale agora. O menu manda no aviso, e cada um termina sem desfazer o outro.
public sealed class EstadoDoMix
{
    public bool menu;
    double fimDoAviso = double.NegativeInfinity;

    public void Avisar(double agora, double segundos) => fimDoAviso = Math.Max(fimDoAviso, agora + segundos);
    public Mix Em(double agora) => menu ? Mix.Menu : agora < fimDoAviso ? Mix.Aviso : Mix.Normal;
}
```

```csharp demo/unity/MixDaTrilha.cs#mix
using UnityEngine;
using UnityEngine.Audio;

// O estado geral do som: menu abafado e aviso por cima da música. As camadas não passam por aqui.
public sealed class MixDaTrilha : MonoBehaviour
{
    [SerializeField] AudioMixer mixer;
    [SerializeField] AudioMixerSnapshot normal, menu, aviso; // menu: Lowpass na música; aviso: grupo da música em -6 dB
    [SerializeField] AudioSource avisos;                     // outro tocador, em outro grupo
    readonly EstadoDoMix estado = new EstadoDoMix();
    Mix atual;

    void Start() => mixer.updateMode = AudioMixerUpdateMode.UnscaledTime; // senão a transição não anda com Time.timeScale em 0

    public void AbrirMenu(bool aberto) => estado.menu = aberto;

    public void Avisar(AudioClip som)
    {
        avisos.PlayOneShot(som);
        estado.Avisar(Time.unscaledTime, som.length);
    }

    void Update()
    {
        Mix novo = estado.Em(Time.unscaledTime);
        if (novo == atual) return;
        if (novo == Mix.Aviso) aviso.TransitionTo(0.1f);
        else if (novo == Mix.Menu) menu.TransitionTo(0.3f);
        else normal.TransitionTo(atual == Mix.Aviso ? 0.5f : 0.3f);
        atual = novo;
    }
}
```

- **Snapshot para o estado geral, `AudioSource.volume` para as camadas.** O snapshot [mistura em linha reta](https://docs.unity.com/en-us/engine/6000.3/manual/audio/mixer/inspectors) (aberta em 30/12/2026), e o volume dele é em dB. No meio do caminho de −80 a 0, a camada fica em −40 dB, e ninguém a ouve.
- **Parâmetro exposto e snapshot não se somam.** Depois de `mixer.SetFloat("VolumeDaMusica", Tensao.EmDb(opcao))`, o snapshot não mexe mais nele. Para a opção de volume, use um grupo pai de *Musica*.

## Pausa

- **Música abafada:** `Time.timeScale = 0` e `mix.AbrirMenu(true)`. O áudio não segue `timeScale`, e a trilha continua no compasso.
- **Música parada:** `AudioListener.pause = true`. O `dspTime` [congela junto](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/audiolistener/pause) (aberta em 30/12/2026), e tudo que estava agendado continua certo na volta. Nos sons do menu, ligue `ignoreListenerPause`.
- **Nunca `fonte.Pause()` só na música:** o relógio continua, e a grade de compassos se separa do que se ouve.

## Conferir no editor

- Grave a saída, marque o ponto da troca e meça: ela cai em um múltiplo do compasso, contado do início do trecho, com menos de 1 ms de erro.
- Em *Window → Analysis → Profiler → Audio*, com a tensão em 0, todas as camadas do trecho aparecem tocando. Se uma só aparece quando a tensão sobe, ela está fora do tempo.
- Escreva no console `fonte.timeSamples` das camadas do mesmo trecho: os números são iguais.
- Alterne o combate a cada 50 ms por 10 s. A música entra no combate uma vez e volta 6 s depois.
- Toque um aviso e abra o menu no meio dele: a música continua abafada quando o aviso acaba.
- Deixe um loop de 16 s repetir 20 vezes e compare com um metrônomo.

## Só na Unity

- **`Play()` em cada camada,** mesmo na mesma linha de código, não garante o mesmo instante. `PlayScheduled` com o mesmo tempo garante. A documentação pede [100 a 200 ms de antecedência](https://docs.unity.com/en-us/engine/6000.3/script-reference/unityengine/audiosource/playscheduled) (aberta em 30/12/2026).
- **`Time.time` e corrotina para marcar o compasso** erram até um quadro, e o erro varia a cada volta. Use `AudioSettings.dspTime`.
- **`clip.length` é float.** Para somar durações, use `samples / frequency` em `double`.
- **Mais de 32 sons ao mesmo tempo:** a Unity cala os de menor prioridade, e depois os mais baixos. Camada muda é a primeira da fila. Por isso o código usa `priority = 0`.
- **Snapshot que não anda no menu:** o AudioMixer usa o tempo do jogo por padrão. Ponha *Update Mode* em *Unscaled Time*.
- **`SetFloat` do mixer em `Awake` ou `OnEnable`** pode não valer. Chame a partir do `Start`.
- **`LoadScene` corta a música:** a cena nova [destrói os objetos da antiga](https://docs.unity3d.com/6000.3/Documentation/ScriptReference/Object.DontDestroyOnLoad.html) (aberta em 30/12/2026). Ponha `Trilha` e `MixDaTrilha` em um objeto raiz e chame `DontDestroyOnLoad(gameObject)` no `Awake`. Voltar à primeira cena cria outro: guarde o primeiro em um campo `static` e destrua o que chegar depois.
- **Na web,** o AudioMixer só muda volume: o *Lowpass* do menu não funciona. O arquivo vira AAC, que pode dar clique na emenda, e o som só começa depois de um toque da pessoa.
