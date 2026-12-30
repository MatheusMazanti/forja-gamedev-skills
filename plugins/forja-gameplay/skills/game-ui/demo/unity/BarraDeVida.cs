// trecho: barra
using UnityEngine;
using UnityEngine.UI;

/// uGUI no mundo: um Canvas em World Space em cima do inimigo, com uma Image do tipo Filled.
public sealed class BarraDeVida : MonoBehaviour
{
    [SerializeField] Canvas canvas;
    [SerializeField] Image cheia;
    [SerializeField] float alturaDoCanvas = 20f, fracaoDaTela = 0.012f, some = 40f; // unidades do RectTransform; 1,2% da altura da tela; metros
    Camera olho;

    void Awake() => olho = Camera.main;
    public void Mostrar(float vida, float maxima) => cheia.fillAmount = vida / maxima; // chame quando a vida mudar, e não todo quadro

    void LateUpdate()                                                         // depois da câmera, senão a barra treme
    {
        float d = Vector3.Distance(olho.transform.position, transform.position);
        canvas.enabled = d < some && cheia.fillAmount < 1f && cheia.fillAmount > 0f; // desligar o Canvas é barato; desligar o objeto refaz a malha
        if (!canvas.enabled) return;
        transform.rotation = olho.transform.rotation;                         // paralela à tela. LookAt inclina a barra no canto da imagem
        transform.localScale = Vector3.one * Escala.NoMundo(d, olho.fieldOfView, alturaDoCanvas, fracaoDaTela);
    }
}
// fim: barra
