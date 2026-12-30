// trecho: dois-jogadores
using UnityEngine;
using UnityEngine.InputSystem;

// Ao lado do PlayerInputManager. O prefab tem PlayerInput e EntradaDoJogador no mesmo objeto.
[RequireComponent(typeof(PlayerInputManager))]
public sealed class DoisJogadores : MonoBehaviour
{
    [SerializeField] Transform[] nascimento; // um por jogador
    PlayerInputManager gerente;

    void Awake()
    {
        gerente = GetComponent<PlayerInputManager>();
        gerente.notificationBehavior = PlayerNotifications.InvokeCSharpEvents; // com o padrão, Send Messages, os eventos abaixo não disparam
    }

    void OnEnable() => gerente.onPlayerJoined += Entrou;
    void OnDisable() => gerente.onPlayerJoined -= Entrou;

    void Entrou(PlayerInput jogador)
    {
        Remapeador.Carregar(jogador.actions, jogador.playerIndex); // cada um com o seu arquivo e a sua cópia das ações
        jogador.transform.position = nascimento[jogador.playerIndex].position;
        if (gerente.playerCount >= nascimento.Length) gerente.DisableJoining();
    }
}
// fim: dois-jogadores
