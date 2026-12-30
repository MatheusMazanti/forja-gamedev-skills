// trecho: perna-ik
using UnityEngine;

// Para rig Generic ou sem clipe nenhum (robô, aranha): um por perna. Roda depois do Animator, no LateUpdate.
public sealed class PernaIK : MonoBehaviour
{
    [SerializeField] Transform coxa, canela, pe;  // cada um filho do anterior
    [SerializeField] Transform alvo, dica;        // onde o pé vai, e um ponto na frente do joelho
    [SerializeField] bool semClipe = true;        // nenhum clipe mexe nestes ossos

    Quaternion repousoCoxa, repousoCanela;

    void Awake() { repousoCoxa = coxa.localRotation; repousoCanela = canela.localRotation; }

    void LateUpdate()
    {
        if (semClipe) { coxa.localRotation = repousoCoxa; canela.localRotation = repousoCanela; } // senão a perna torce um pouco a cada quadro
        Dobrar(coxa, canela, pe, alvo.position, dica.position);
    }

    public static void Dobrar(Transform coxa, Transform canela, Transform pe, Vector3 alvo, Vector3 dica)
    {
        Quaternion sola = pe.rotation; // girar a perna não pode girar o pé
        var (joelho, ponta) = DoisOssos.Resolver(coxa.position, alvo, dica, Vector3.Distance(coxa.position, canela.position), Vector3.Distance(canela.position, pe.position));
        coxa.rotation = Quaternion.FromToRotation(canela.position - coxa.position, joelho - coxa.position) * coxa.rotation;
        canela.rotation = Quaternion.FromToRotation(pe.position - canela.position, ponta - canela.position) * canela.rotation; // já leu a canela depois do giro da coxa
        pe.rotation = sola;
    }
}
// fim: perna-ik
