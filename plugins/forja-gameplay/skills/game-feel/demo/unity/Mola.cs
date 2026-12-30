// trecho: mola
using System;

/// Esmagar e esticar por mola: responde a golpes seguidos e dá o mesmo resultado a 30 e a 144 FPS.
[Serializable]
public sealed class Mola
{
    public float rigidez = 320f, amortece = 16f;
    float x = 1f, v;

    /// Negativo achata, positivo estica.
    public void Chutar(float quanto) => v += quanto;

    /// Devolve a escala em Y e a dos lados, que conserva o volume.
    public (float y, float lados) Passo(float dt)
    {
        int n = Math.Max(1, (int)Math.Ceiling(dt * 240f)); // passos curtos: em um quadro longo, a mola explodiria
        float h = dt / n;
        for (int i = 0; i < n; i++) { v += (-rigidez * (x - 1f) - amortece * v) * h; x += v * h; }
        float y = Math.Min(1.6f, Math.Max(0.5f, x));
        return (y, 1f / (float)Math.Sqrt(y));
    }
}
// fim: mola
