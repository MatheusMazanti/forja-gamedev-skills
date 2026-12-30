// trecho: conforto
using System.Collections;
using System.Collections.Generic;
using Unity.XR.CoreUtils;
using UnityEngine;
using UnityEngine.XR;
using UnityEngine.XR.Interaction.Toolkit.Locomotion.Comfort;
using UnityEngine.XR.Interaction.Toolkit.Locomotion.Movement;
using UnityEngine.XR.Interaction.Toolkit.Locomotion.Turning;

/// As opções de conforto do menu, com o mais confortável como padrão. Fica no XR Origin.
public sealed class ConfortoXR : MonoBehaviour
{
    [SerializeField] XROrigin origem;
    [SerializeField] SnapTurnProvider giroEmPassos;
    [SerializeField] ContinuousTurnProvider giroContinuo;
    [SerializeField] ContinuousMoveProvider andar;       // o teleporte fica sempre ligado
    [SerializeField] TunnelingVignetteController vinheta;
    [SerializeField] float alturaDoJogo = 1.65f;         // m dos olhos

    /// O passo da física segue o aparelho. A 50 Hz, que é o padrão, o que a mão empurra treme em um aparelho de 72 ou 90.
    IEnumerator Start()
    {
        var telas = new List<XRDisplaySubsystem>();
        float limite = Time.realtimeSinceStartup + 5f, hz = 0f; // o aparelho liga alguns quadros depois da cena
        while (hz <= 0f && Time.realtimeSinceStartup < limite)
        {
            yield return null;
            SubsystemManager.GetSubsystems(telas);
            if (telas.Count > 0 && telas[0].running) telas[0].TryGetDisplayRefreshRate(out hz);
        }
        if (hz > 0f) Time.fixedDeltaTime = 1f / hz;
        else Debug.LogWarning("Nenhum headset em 5 s: o jogo segue na tela comum.");
    }

    public void Aplicar(bool girarContinuo, bool andarContinuo, bool comVinheta, float grausPorPasso)
    {
        giroEmPassos.enabled = !girarContinuo;
        giroContinuo.enabled = girarContinuo;
        giroEmPassos.turnAmount = grausPorPasso;
        andar.enabled = andarContinuo;
        vinheta.gameObject.SetActive(comVinheta);
    }

    /// Chame com a pessoa olhando para a frente. Sentado, os olhos sobem até a altura do jogo; em pé, valem os dela.
    public void Sentar(bool sentado)
    {
        float olhos = origem.CameraInOriginSpaceHeight - origem.CameraFloorOffsetObject.transform.localPosition.y;
        origem.CameraFloorOffsetObject.transform.localPosition = Vector3.up * (sentado ? MedidaXR.SubirSentado(olhos, alturaDoJogo) : 0f);
    }
}
// fim: conforto
