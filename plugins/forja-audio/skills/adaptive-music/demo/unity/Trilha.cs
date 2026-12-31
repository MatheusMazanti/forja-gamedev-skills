// trecho: trilha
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
// fim: trilha
