// trecho: grupo
using UnityEngine;

/// No objeto pai dos inimigos que lutam juntos. Quem está dentro dele divide a vez de atacar.
public sealed class GrupoDeInimigos : MonoBehaviour
{
    [SerializeField] int maximo = 2; // quantos atacam ao mesmo tempo
    VezDeAtacar vez;
    public VezDeAtacar Vez => vez ??= new VezDeAtacar(maximo); // criada no primeiro uso: o OnEnable do filho pode rodar antes do Awake do pai
}
// fim: grupo
