// trecho: nivel
using UnityEngine;

[CreateAssetMenu(menuName = "Jogo/Nível")]
public sealed class Nivel : ScriptableObject
{
    public TextAsset planta;                    // um .txt em Assets/, que se edita como texto
    [Min(0.1f)] public float celula = 2f;       // metros por letra
    public GameObject parede, moeda, jogador;
    public GameObject[] fixos = { };            // câmera, HUD e o que mais todo nível tem

    public GameObject Prefab(char tipo) => tipo == PlantaDoNivel.Parede ? parede : tipo == PlantaDoNivel.Moeda ? moeda : jogador;
}
// fim: nivel
