// trecho: tremor
using System;

/// Tremor por trauma: cada golpe soma, e o deslocamento usa o quadrado, então batida pequena quase não treme.
[Serializable]
public sealed class Tremor
{
    public float decai = 1.6f;   // trauma por segundo
    public float maximo = 0.35f; // unidades, com trauma 1
    public float giro = 2.3f;    // graus, com trauma 1
    [NonSerialized] public float forca = 1f; // opção do menu: 0 desliga, 1 é o normal

    float trauma, t;

    public void Bater(float quanto) => trauma = Math.Min(1f, trauma + quanto);

    /// Com o tempo real, e não o da pausa do golpe.
    public (float x, float y, float giro) Passo(float dtReal)
    {
        t += dtReal;
        trauma = Math.Max(0f, trauma - decai * dtReal);
        float s = trauma * trauma * forca;
        return (maximo * s * Onda(1f), maximo * s * Onda(1.31f), giro * s * Onda(0.77f));
    }

    // Contínuo: Random.insideUnitCircle a cada quadro parece defeito, e muda com o FPS.
    float Onda(float k) => (float)(Math.Sin(t * 37f * k) + Math.Sin(t * 61f * k + k)) * 0.5f;
}
// fim: tremor
