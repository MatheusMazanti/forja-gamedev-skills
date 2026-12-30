// trecho: olhar-na-cinemachine
using Unity.Cinemachine;
using UnityEngine;
using UnityEngine.InputSystem;

// Na CinemachineCamera com Orbital Follow, no lugar do Cinemachine Input Axis Controller:
// ele tem um ganho só para a ação inteira, e mouse e analógico pedem contas diferentes.
[RequireComponent(typeof(CinemachineOrbitalFollow))]
public sealed class OlharNaCinemachine : MonoBehaviour
{
    public InputActionReference olhar;
    [SerializeField] Olhar opcoes = new Olhar();
    CinemachineOrbitalFollow orbita;

    void Awake() => orbita = GetComponent<CinemachineOrbitalFollow>();
    void Start() => olhar.action.Enable();

    void Update()
    {
        if (Time.deltaTime == 0f) return; // com o jogo pausado, o mouse não pode girar a câmera
        bool mouse = olhar.action.activeControl?.device is Pointer;
        Vector2 graus = opcoes.Graus(olhar.action.ReadValue<Vector2>(), mouse, Time.deltaTime);
        orbita.HorizontalAxis.Value = orbita.HorizontalAxis.ClampValue(orbita.HorizontalAxis.Value + graus.x);
        orbita.VerticalAxis.Value = orbita.VerticalAxis.ClampValue(orbita.VerticalAxis.Value + graus.y);
    }
}
// fim: olhar-na-cinemachine
