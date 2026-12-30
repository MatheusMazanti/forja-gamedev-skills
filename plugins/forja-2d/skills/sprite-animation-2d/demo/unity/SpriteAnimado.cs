// trecho: componente
using System;
using System.Collections.Generic;
using UnityEngine;

/// Vai em um filho do personagem, com o SpriteRenderer. A origem deste filho é o pé.
[RequireComponent(typeof(SpriteRenderer))]
public sealed class SpriteAnimado : MonoBehaviour
{
    [Serializable] public sealed class ClipeComSprites : Clipe { public Sprite[] quadros; }

    [SerializeField] ClipeComSprites[] clipes;
    [SerializeField] string inicial = "parado";

    public event Action<string> Evento; // o nome escrito no clipe, ou "fim:golpe" quando a ação acaba ou é cortada

    readonly List<string> avisos = new List<string>();
    AnimadorDeQuadros animador;
    SpriteRenderer desenho;

    void Awake()
    {
        desenho = GetComponent<SpriteRenderer>();
        foreach (ClipeComSprites c in clipes)
            if (c.quadros.Length != c.ms.Length) Debug.LogError($"{c.nome}: {c.quadros.Length} sprites para {c.ms.Length} durações", this);
        animador = new AnimadorDeQuadros(clipes, inicial);
    }

    public void Base(string nome, float ritmo = 1f) => animador.Base(nome, ritmo);
    public bool Agir(string nome) => animador.Agir(nome);

    /// Vira e achata em torno do pé, que é o pivô dos sprites. Colisor filho deste objeto vira junto.
    public void Postura(bool esquerda, float largura = 1f, float altura = 1f) => transform.localScale = new Vector3(esquerda ? -largura : largura, altura, 1f);

    void FixedUpdate() // no passo da física: o golpe acerta no mesmo passo em qualquer máquina
    {
        animador.Avancar(Time.fixedDeltaTime, avisos);
        foreach (string e in avisos) Evento?.Invoke(e);
    }

    void LateUpdate() => desenho.sprite = ((ClipeComSprites)animador.Atual).quadros[animador.Quadro];
}
// fim: componente
