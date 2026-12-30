// trecho: gatilho
using UnityEngine;
using UnityEngine.Events;

/// Um Collider com Is Trigger. Os eventos aparecem no Inspector.
public sealed class GatilhoDePresenca : MonoBehaviour
{
    [SerializeField] bool umaVez;
    [SerializeField] float folga = 0.2f;
    public UnityEvent<GameObject> entrou, saiu;
    Presenca<GameObject> presenca;

    void Awake()
    {
        presenca = new Presenca<GameObject>(folga, umaVez);
        presenca.Entrou += x => entrou.Invoke(x);
        presenca.Saiu += x => saiu.Invoke(x); // pode vir destruído: confira com if (x) antes de usar
    }
    static GameObject Corpo(Collider c) => c.attachedRigidbody != null ? c.attachedRigidbody.gameObject : c.gameObject; // dois colisores, um corpo só
    void OnTriggerEnter(Collider c) => presenca.Tocar(Corpo(c));
    void OnTriggerExit(Collider c) => presenca.Largar(Corpo(c));
    void FixedUpdate() => presenca.Passo(Time.fixedDeltaTime, x => !x || !x.activeInHierarchy);
}
// fim: gatilho
