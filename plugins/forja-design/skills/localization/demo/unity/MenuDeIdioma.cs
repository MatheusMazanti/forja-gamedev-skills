// trecho: menu
using System.Collections;
using UnityEngine;
using UnityEngine.Localization;
using UnityEngine.Localization.Pseudo;
using UnityEngine.Localization.Settings;
using UnityEngine.UIElements;

/// Um botão por idioma, com o nome na própria língua, e a tela virada quando o idioma é da direita para a esquerda.
[RequireComponent(typeof(UIDocument))]
public sealed class MenuDeIdioma : MonoBehaviour
{
    VisualElement raiz;

    IEnumerator Start()
    {
        yield return LocalizationSettings.InitializationOperation;            // antes disto a lista de idiomas está vazia
        raiz = GetComponent<UIDocument>().rootVisualElement;
        var lista = raiz.Q("idiomas");
        foreach (var idioma in LocalizationSettings.AvailableLocales.Locales)
            if (!(idioma is PseudoLocale))                                    // o de teste entra na lista, com o nome do idioma de origem
                lista.Add(new Button(() => LocalizationSettings.SelectedLocale = idioma) { text = idioma.Identifier.CultureInfo?.NativeName ?? idioma.LocaleName });
        LocalizationSettings.SelectedLocaleChanged += Virar;
        Virar(LocalizationSettings.SelectedLocale);
    }

    void OnDestroy() => LocalizationSettings.SelectedLocaleChanged -= Virar;

    void Virar(Locale idioma)
    {
        bool direita = ConferirFrase.DaDireita(idioma.Identifier.Code);
        raiz.languageDirection = direita ? LanguageDirection.RTL : LanguageDirection.LTR; // só o texto. As caixas não se espelham sozinhas
        raiz.EnableInClassList("rtl", direita);                               // no USS: .rtl .linha { flex-direction: row-reverse; }
    }
}
// fim: menu
