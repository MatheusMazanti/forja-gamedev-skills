// trecho: olhar
using System;
using UnityEngine;

/// O que o mouse ou o analógico pedem, em graus de giro (x) e de inclinação (y).
[Serializable]
public sealed class Olhar
{
    public float grausPorPixel = 0.1f;   // mouse
    public float grausPorSegundo = 180f; // analógico no fim do curso
    public float sensibilidade = 1f;     // opção do menu
    public bool inverterX, inverterY;    // opções do menu

    /// O mouse já entrega o quanto andou neste quadro. O analógico entrega velocidade, e só ele usa o dt.
    public Vector2 Graus(Vector2 valor, bool mouse, float dt)
    {
        Vector2 g = valor * ((mouse ? grausPorPixel : grausPorSegundo * dt) * sensibilidade);
        return new Vector2(inverterX ? -g.x : g.x, inverterY ? g.y : -g.y); // para cima, a inclinação diminui
    }
}
// fim: olhar
