// trecho: camera
using UnityEngine;

// Na câmera, filha do objeto que segue e aponta. O pai fica com a posição; aqui só entra o tremor.
public sealed class CameraQueTreme : MonoBehaviour
{
    [SerializeField] Tremor tremor = new Tremor();
    Vector3 posicao;
    Quaternion rotacao;

    /// Opção do menu, de 0 a 1.
    public float Forca { get => tremor.forca; set => tremor.forca = Mathf.Clamp01(value); }
    public void Bater(float trauma) => tremor.Bater(trauma);

    void Awake() { posicao = transform.localPosition; rotacao = transform.localRotation; }

    void LateUpdate()
    {
        var (x, y, giro) = tremor.Passo(Relogio.DtReal);
        // Atribui, nunca +=: somado sobre si mesmo, o tremor empurra a câmera a cada golpe.
        transform.localPosition = posicao + rotacao * new Vector3(x, y, 0f);
        transform.localRotation = rotacao * Quaternion.Euler(0f, 0f, giro);
    }
}
// fim: camera
