// trecho: moeda
using UnityEngine;

public sealed class Moeda : MonoBehaviour
{
    [SerializeField, Min(1)] int valor = 1;
    public int Valor => valor;
}
// fim: moeda
