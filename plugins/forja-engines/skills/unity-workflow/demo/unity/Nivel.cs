// trecho: nivel
using UnityEngine;

[CreateAssetMenu(menuName = "Jogo/Nível")]
public sealed class Nivel : ScriptableObject
{
    public TextAsset planta;                    // um .txt em Assets/, que se edita como texto
    [Min(0.1f)] public float celula = 2f;       // metros por letra
    public GameObject parede, moeda, jogador;
    public GameObject[] fixos = { };            // câmera, luz, HUD: tudo o que todo nível tem. Vazio, a cena nasce com a câmera e a luz da Unity

    public GameObject Prefab(char tipo) => tipo == PlantaDoNivel.Parede ? parede : tipo == PlantaDoNivel.Moeda ? moeda : jogador;
}
// fim: nivel
