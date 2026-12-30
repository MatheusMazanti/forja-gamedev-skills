// trecho: orbita
using System;
using UnityEngine;

/// Terceira pessoa: o jogador gira a câmera em volta de um ponto que segue o personagem com mola.
[Serializable]
public sealed class Orbita
{
    public float distancia = 4f;               // m
    public float altura = 1.5f;                // m, do pé do personagem até o ponto que fica no centro da tela
    public float tempo = 0.15f;                // s da mola na horizontal: a 6 m/s, a câmera fica 0,9 m para trás
    public float olharMin = -30f, olharMax = 70f; // graus: negativo olha para cima
    public AlturaDePouso vertical = new AlturaDePouso();

    public float Giro { get; private set; }
    public float Inclinacao { get; private set; }
    public Vector3 Centro { get; private set; }
    public Quaternion Rotacao => Quaternion.Euler(Inclinacao, Giro, 0f);
    public Vector3 Posicao => Centro - Rotacao * Vector3.forward * distancia; // sem parede no caminho
    float vx, vz;

    /// Ao começar e ao teleportar.
    public void Iniciar(Vector3 pe, float giro, float inclinacao = 15f)
    {
        Giro = giro; Inclinacao = inclinacao; vx = vz = 0f;
        vertical.Iniciar(pe.y);
        Centro = pe + Vector3.up * altura;
    }

    public void Girar(Vector2 graus)
    {
        Giro = Mathf.Repeat(Giro + graus.x, 360f);
        Inclinacao = Mathf.Clamp(Inclinacao + graus.y, olharMin, olharMax);
    }

    public void Passo(Vector3 pe, bool noChao, float dt) => Centro = new Vector3(
        Mathf.SmoothDamp(Centro.x, pe.x, ref vx, tempo, Mathf.Infinity, dt),
        vertical.Passo(pe.y, noChao, dt) + altura,
        Mathf.SmoothDamp(Centro.z, pe.z, ref vz, tempo, Mathf.Infinity, dt));
}
// fim: orbita
