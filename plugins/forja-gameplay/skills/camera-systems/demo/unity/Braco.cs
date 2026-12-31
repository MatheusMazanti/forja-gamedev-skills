// trecho: braco
using System;
using UnityEngine;

/// Distância da câmera quando uma parede entra no caminho: encurta na hora, volta devagar.
[Serializable]
public sealed class Braco
{
    public float raio = 0.25f;        // m da esfera: passa do canto do plano de corte próximo, com Near em 0,1
    public float tempoDeVolta = 0.4f; // s
    float encurtado, v;

    public void Iniciar() => encurtado = v = 0f;

    /// desejada: sem parede. livre: até onde a esfera andou sem bater, ou infinito.
    public float Passo(float desejada, float livre, float dt)
    {
        float falta = Mathf.Max(0f, desejada - livre);
        if (falta >= encurtado) { encurtado = falta; v = 0f; } // na hora: um quadro de atraso mostra o lado de dentro da parede
        else encurtado = Mathf.SmoothDamp(encurtado, falta, ref v, tempoDeVolta, Mathf.Infinity, dt);
        return desejada - encurtado;
    }
}
// fim: braco
