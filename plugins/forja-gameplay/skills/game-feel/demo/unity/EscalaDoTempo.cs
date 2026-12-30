// trecho: escala
using System;

/// Um dono só para a escala do tempo: pausa do golpe, câmera lenta e menu. Devolve o valor para Time.timeScale.
[Serializable]
public sealed class EscalaDoTempo
{
    public float noGolpe = 0.05f; // o jogo anda a 5% do tempo: quase para, e ainda se mexe
    public float limite = 0.2f;   // s: nenhuma pausa passa disto
    [NonSerialized] public float cameraLenta = 1f;
    [NonSerialized] public bool menu;

    float resta;
    int quadroDoGolpe = -1;

    /// Golpes seguidos usam o maior prazo, e não a soma. quadro: Time.frameCount.
    public void Golpear(float segundos, int quadro)
    {
        resta = Math.Max(resta, Math.Min(segundos, limite));
        quadroDoGolpe = quadro;
    }

    /// Uma vez por quadro, com o tempo real.
    public float Passo(float dtReal, int quadro)
    {
        if (menu) return 0f; // a pausa do golpe espera o menu fechar
        if (quadro != quadroDoGolpe) resta = Math.Max(0f, resta - dtReal); // o quadro do golpe já tinha andado antes dele
        return resta > 0f ? cameraLenta * noGolpe : cameraLenta;
    }
}
// fim: escala
