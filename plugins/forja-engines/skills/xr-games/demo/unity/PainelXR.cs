// trecho: painel
using UnityEngine;

/// Canvas em World Space que abre na frente de quem joga e fica parado no mundo. Ligue o objeto para abrir.
public sealed class PainelXR : MonoBehaviour
{
    [SerializeField] Transform cabeca;               // a Main Camera do XR Origin
    [SerializeField] float larguraDoCanvas = 1000f;  // o Width do RectTransform
    [SerializeField] float graus = 40f;              // quanto o painel ocupa da vista
    [SerializeField] float distancia = 1.5f, abaixo = 10f; // m, e graus abaixo dos olhos

    void OnEnable() => Abrir();

    /// Chame também quando a pessoa recentrar.
    public void Abrir()
    {
        Vector3 lugar = MedidaXR.NaFrente(cabeca.position, cabeca.forward, distancia, abaixo);
        transform.SetPositionAndRotation(lugar, Quaternion.LookRotation(lugar - cabeca.position)); // a frente do Canvas aponta para longe de quem lê
        transform.localScale = Vector3.one * (MedidaXR.EmMetros(graus, distancia) / larguraDoCanvas);
    }
}
// fim: painel
