// trecho: contador
using UnityEngine;
using UnityEngine.Localization;
using UnityEngine.Localization.SmartFormat.PersistentVariables;
using UnityEngine.UIElements;

/// "12 moedas" no HUD: a frase vem da String Table, e se refaz quando o número ou o idioma muda.
[RequireComponent(typeof(UIDocument))]
public sealed class Contador : MonoBehaviour
{
    [SerializeField] LocalizedString frase;                                   // no Inspector: tabela e chave. Na tabela, em Smart: {n:plural:Nenhuma moeda|{:N0} moeda|{:N0} moedas}
    readonly IntVariable n = new IntVariable();
    Label rotulo;

    void OnEnable()
    {
        rotulo = GetComponent<UIDocument>().rootVisualElement.Q<Label>("moedas");
        if (!frase.ContainsKey("n")) frase.Add("n", n);
        frase.StringChanged += Escrever;                                      // chama já com o texto pronto, e de novo a cada mudança
    }

    void OnDisable() => frase.StringChanged -= Escrever;
    void Escrever(string texto) => rotulo.text = texto;
    public void Mostrar(int moedas) => n.Value = moedas;
}
// fim: contador
