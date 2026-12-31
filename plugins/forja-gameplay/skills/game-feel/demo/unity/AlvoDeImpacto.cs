// trecho: alvo
using UnityEngine;

public sealed class AlvoDeImpacto : MonoBehaviour
{
    [SerializeField] Transform visual; // só o desenho, com o pivô no pé: escalar o colisor muda o jogo
    [SerializeField] Mola mola = new Mola();
    Vector3 escala;

    public void Achatar(float chute) => mola.Chutar(chute);

    void Awake() => escala = visual.localScale;

    void LateUpdate()
    {
        var (y, lados) = mola.Passo(Relogio.DtReal);
        visual.localScale = Vector3.Scale(escala, new Vector3(lados, y, lados));
    }
}
// fim: alvo
