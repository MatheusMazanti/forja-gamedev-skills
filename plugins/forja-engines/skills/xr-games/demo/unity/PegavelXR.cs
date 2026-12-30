// trecho: pegavel
using Unity.XR.CoreUtils;
using UnityEngine;
using UnityEngine.XR.Interaction.Toolkit;
using UnityEngine.XR.Interaction.Toolkit.Interactables;

/// XR Grab Interactable que sai da mão com a velocidade certa em qualquer taxa de quadros. Troque o componente e deixe Throw On Detach ligado.
/// Os outros campos de Throw deixam de valer.
public class PegavelXR : XRGrabInteractable
{
    [SerializeField] Transform centro; // filho vazio no centro de massa; sem ele, vale o pivô. Em uma espada, a diferença dobra a velocidade

    readonly ArremessoXR memoria = new ArremessoXR();
    Rigidbody corpo;
    XROrigin origem;

    protected override void Awake()
    {
        base.Awake();
        corpo = GetComponent<Rigidbody>();
        if (centro == null) centro = transform;
    }

    protected override void OnSelectEntered(SelectEnterEventArgs args)
    {
        base.OnSelectEntered(args);
        memoria.Esquecer();
        origem = args.interactorObject.transform.GetComponentInParent<XROrigin>(); // nulo em encaixe de parede (socket)
    }

    public override void ProcessInteractable(XRInteractionUpdateOrder.UpdatePhase updatePhase)
    {
        base.ProcessInteractable(updatePhase);
        if (updatePhase != XRInteractionUpdateOrder.UpdatePhase.Dynamic || !isSelected || origem == null) return;
        // Onde o objeto estaria se fosse soldado na mão. O Rigidbody chega lá um passo de física depois, e com a força limitada.
        Transform mao = interactorsSelecting[0].GetAttachTransform(this), cabo = GetAttachTransform(interactorsSelecting[0]), sala = origem.Origin.transform;
        Quaternion giro = mao.rotation * Quaternion.Inverse(cabo.rotation);
        memoria.Guardar(Time.timeAsDouble, sala.InverseTransformPoint(mao.position + giro * (centro.position - cabo.position)), Quaternion.Inverse(sala.rotation) * giro * transform.rotation);
    }

    protected override void Detach()
    {
        base.Detach();
        if (!throwOnDetach || corpo.isKinematic || origem == null) return;
        memoria.Soltar(out Vector3 v, out Vector3 w);
        Transform sala = origem.Origin.transform;
        Vector3 andando = sala.TryGetComponent(out CharacterController pernas) ? pernas.velocity : Vector3.zero; // quem corre e larga, larga correndo
        corpo.linearVelocity = sala.TransformDirection(v) + andando;
        corpo.angularVelocity = sala.TransformDirection(w);
    }
}
// fim: pegavel
