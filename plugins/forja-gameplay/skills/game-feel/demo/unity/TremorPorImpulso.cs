// trecho: impulso
using Unity.Cinemachine;
using UnityEngine;

// Com Cinemachine, no lugar de CameraQueTreme. A CinemachineCamera precisa da extensão Cinemachine Impulse Listener.
[RequireComponent(typeof(CinemachineImpulseSource))]
public sealed class TremorPorImpulso : MonoBehaviour
{
    [SerializeField] float maximo = 0.35f;            // unidades, com trauma 1
    [SerializeField, Range(0f, 1f)] float forca = 1f;
    CinemachineImpulseSource fonte;

    /// Opção do menu, de 0 a 1.
    public float Forca { get => forca; set => forca = Mathf.Clamp01(value); }

    void Awake() => fonte = GetComponent<CinemachineImpulseSource>();

    // No Start, e não no Awake: no editor, o pacote recria o gerente depois dos Awake da primeira cena, e o ajuste se perde.
    void Start() => CinemachineImpulseManager.Instance.IgnoreTimeScale = true;

    /// direcao: para onde o golpe empurra.
    public void Bater(float trauma, Vector3 direcao) =>
        fonte.GenerateImpulseWithVelocity(direcao.normalized * (maximo * trauma * trauma * forca)); // o tamanho deste vetor é o deslocamento da câmera
}
// fim: impulso
