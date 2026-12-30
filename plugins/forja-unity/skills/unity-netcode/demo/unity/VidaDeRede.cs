// trecho: vida
using Unity.Netcode;
using UnityEngine;

/// No prefab do jogador. O servidor fere, mata e faz renascer. Todos leem a vida, inclusive quem entra depois.
[RequireComponent(typeof(JogadorDeRede))]
public sealed class VidaDeRede : NetworkBehaviour
{
    [SerializeField] GameObject malha;              // filho do Visual: some enquanto o jogador está morto

    readonly NetworkVariable<int> pontos = new NetworkVariable<int>(VidaNoServidor.Cheia);
    VidaNoServidor vida;                            // só existe no servidor
    JogadorDeRede jogador;

    public int Pontos => pontos.Value;              // para o HUD

    public override void OnNetworkSpawn()
    {
        jogador = GetComponent<JogadorDeRede>();
        pontos.OnValueChanged += Mudou;
        Mudou(0, pontos.Value);
        if (!IsServer) return;
        vida = new VidaNoServidor(Time.timeAsDouble);
        jogador.Nasceu += Encher;
    }

    public override void OnNetworkDespawn()
    {
        pontos.OnValueChanged -= Mudou;
        jogador.Nasceu -= Encher;
        vida = null;
    }

    void Mudou(int antes, int agora) => malha.SetActive(agora > 0);

    /// Chame no servidor, do projétil, da armadilha ou do inimigo. O dano vem da tabela deles, e nunca de quem atirou.
    public void Ferir(int dano)
    {
        if (vida == null || jogador.Parado) return; // morto, ou esperando a fase abrir: não apanha
        if (vida.Ferir(dano, Time.timeAsDouble)) jogador.Prender(true);
        pontos.Value = vida.Atual;
    }

    void FixedUpdate()
    {
        if (vida != null && vida.HoraDeRenascer(Time.timeAsDouble)) jogador.Nascer();
    }

    void Encher()                                   // nasceu de novo, ou começou outra fase
    {
        vida.Encher(Time.timeAsDouble);
        pontos.Value = vida.Atual;
    }
}
// fim: vida
