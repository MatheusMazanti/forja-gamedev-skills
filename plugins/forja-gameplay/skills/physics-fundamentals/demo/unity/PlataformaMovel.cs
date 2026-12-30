// trecho: plataforma
using UnityEngine;

/// Rigidbody com Is Kinematic e Interpolate. Leva os corpos com atrito. O CharacterController não vai junto: some Deslocamento ao Move() dele.
[RequireComponent(typeof(Rigidbody))]
public sealed class PlataformaMovel : MonoBehaviour
{
    [SerializeField] Vector3 ate = new Vector3(4f, 0f, 0f);
    [SerializeField] float ida = 2f;
    public Vector3 Deslocamento { get; private set; } // m, neste passo
    Rigidbody corpo;
    Vector3 de;
    float t;

    void Awake() { corpo = GetComponent<Rigidbody>(); de = corpo.position; }

    void FixedUpdate()
    {
        t += Time.fixedDeltaTime;
        Vector3 alvo = de + ate * (0.5f - 0.5f * Mathf.Cos(Mathf.PI * t / ida)); // sai do tempo, e não de somas: não escorrega com as horas
        Deslocamento = alvo - corpo.position;
        corpo.MovePosition(alvo); // transform.position teleporta: a caixa em cima fica no lugar
    }
}
// fim: plataforma
