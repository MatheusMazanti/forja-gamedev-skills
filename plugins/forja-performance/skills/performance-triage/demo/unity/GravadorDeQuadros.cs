// trecho: gravador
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
// fim: gravador
