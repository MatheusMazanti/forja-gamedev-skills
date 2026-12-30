// trecho: item
using System.Collections.Generic;
using UnityEngine;

/// A definição: um asset só para todas as espadas do jogo. Só leitura durante a partida.
[CreateAssetMenu(menuName = "Jogo/Item", fileName = "Item")]
public sealed class Item : ScriptableObject, IItem
{
    [Tooltip("Vai para o save. Não mude depois de publicar o jogo.")]
    [SerializeField] string id;
    [SerializeField] string chaveDoNome;
    [SerializeField] Sprite icone;
    [SerializeField, Range(1, 999)] int pilhaMaxima = 1;
    [SerializeField, Min(0)] int peso, preco;
    [SerializeField] string encaixe;
    [SerializeField] bool unico;
    [SerializeField, Min(1)] int durabilidade = 1;
    [SerializeField] List<Valor> atributos = new List<Valor>(), uso = new List<Valor>();
    [SerializeField] List<Faixa> sorteio = new List<Faixa>();
    [SerializeField] Item sobra;

    public string Id => id;
    public string ChaveDoNome => chaveDoNome;
    public Sprite Icone => icone;
    public int PilhaMaxima => pilhaMaxima;
    public int Peso => peso;
    public int Preco => preco;
    public string Encaixe => encaixe;
    public bool Unico => unico;
    public int Durabilidade => durabilidade;
    public IReadOnlyList<Valor> Atributos => atributos;
    public IReadOnlyList<Faixa> Sorteio => sorteio;
    public IReadOnlyList<Valor> Uso => uso;
    public string Sobra => sobra ? sobra.id : null;

    void OnValidate() { if (unico || !string.IsNullOrEmpty(encaixe)) pilhaMaxima = 1; }
}
// fim: item
