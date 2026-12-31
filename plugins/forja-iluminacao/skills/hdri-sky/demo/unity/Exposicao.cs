// trecho: exposicao
using UnityEngine;

/// Quanto o céu ilumina, e a partir disso a força do sol e a exposição. Os pixels vêm de Texture2D.GetPixels, em luz linear.
public static class Exposicao
{
    /// Teto de brilho que mantém a cor. O sol já é a luz direcional: sem teto, ele entra de novo pela luz ambiente, que nenhuma sombra bloqueia.
    public static void Limitar(Color[] px, float maximo)
    {
        for (int n = 0; n < px.Length; n++)
        {
            Color c = px[n];
            float k = maximo / Mathf.Max(maximo, Mathf.Max(c.r, Mathf.Max(c.g, c.b)));
            px[n] = new Color(c.r * k, c.g * k, c.b * k, c.a);
        }
    }

    /// Luz que o céu manda para um chão branco e aberto. Um céu inteiro de brilho 1 dá 1.
    public static float LuzDoCeu(Color[] px, int largura, int altura)
    {
        float soma = 0f;
        for (int y = altura / 2; y < altura; y++) // a metade de cima
        {
            float lat = ((y + 0.5f) / altura - 0.5f) * Mathf.PI, linha = 0f;
            for (int x = 0; x < largura; x++) linha += SolDoCeu.Luminancia(px[y * largura + x]);
            soma += linha * Mathf.Sin(lat) * Mathf.Cos(lat);
        }
        return soma * 2f * Mathf.PI / (largura * altura);
    }

    /// Light.intensity para a sombra ficar com esta fração da luz que há ao sol, em uma superfície virada para ele.
    public static float DoSol(float luzDoCeu, float luzNaSombra, Color corDoSol)
    {
        var linear = new Color(Mathf.Pow(corDoSol.r, 2.2f), Mathf.Pow(corDoSol.g, 2.2f), Mathf.Pow(corDoSol.b, 2.2f)); // a luz laranja ilumina menos que a branca
        return luzDoCeu * (1f / luzNaSombra - 1f) / SolDoCeu.Luminancia(linear);
    }

    /// Post Exposure, em EV, para um branco ao sol chegar a 1 antes da curva. Um cinza de 18% ao sol chega a 0,18, que são 46% na tela.
    public static float EmEV(float luzDoCeu, float luzNaSombra) => Mathf.Log(luzNaSombra / luzDoCeu) / Mathf.Log(2f);
}
// fim: exposicao
