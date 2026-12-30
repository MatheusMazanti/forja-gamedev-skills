// trecho: relogio
using UnityEngine;

// Um por cena. É o único script do projeto que escreve em Time.timeScale.
[DefaultExecutionOrder(-1000)]
public sealed class Relogio : MonoBehaviour
{
    public static Relogio Atual { get; private set; }

    /// Tempo real do quadro. Sem o limite, voltar de um quadro travado apagaria o tremor e a pausa de uma vez.
    public static float DtReal => Mathf.Min(Time.unscaledDeltaTime, 0.1f);

    [SerializeField] EscalaDoTempo escala = new EscalaDoTempo();

    public bool Menu { get => escala.menu; set { escala.menu = value; Aplicar(0f); } }
    public float CameraLenta { get => escala.cameraLenta; set { escala.cameraLenta = value; Aplicar(0f); } }

    public void Segurar(float segundos)
    {
        escala.Golpear(segundos, Time.frameCount);
        Aplicar(0f); // já neste quadro: a mudança só vale a partir do próximo
    }

    void Awake() => Atual = this;
    void Update() => Aplicar(DtReal);
    void OnDisable() => Time.timeScale = 1f; // senão a próxima cena começa em câmera lenta
    void Aplicar(float dtReal) => Time.timeScale = escala.Passo(dtReal, Time.frameCount);
}
// fim: relogio
