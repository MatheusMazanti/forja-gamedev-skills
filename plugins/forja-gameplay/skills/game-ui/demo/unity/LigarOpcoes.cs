// trecho: ligar
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UIElements;

/// Liga as opções aos controles da tela "opcoes" e a quem aplica cada valor. Um por jogo, no mesmo objeto de Telas.
[RequireComponent(typeof(UIDocument), typeof(AjusteDeTela))]
public sealed class LigarOpcoes : MonoBehaviour
{
    Opcoes opcoes;

    void OnEnable()
    {
        opcoes = new Opcoes(new Dictionary<string, (float, float, float)> { ["volume"] = (0.8f, 0f, 1f), ["interface"] = (1f, 0.8f, 1.5f) }, PlayerPrefs.GetFloat);
        opcoes.Mudou += (chave, v) => { if (chave == "volume") AudioListener.volume = v; else GetComponent<AjusteDeTela>().opcao = v; };
        opcoes.AplicarTudo();
        var raiz = GetComponent<UIDocument>().rootVisualElement;
        foreach (var chave in new[] { "volume", "interface" })
        {
            var controle = raiz.Q<Slider>(chave);
            controle.value = opcoes[chave];                                   // antes de ligar o evento, senão abrir a tela já conta como mudança
            controle.RegisterValueChangedCallback(e => opcoes.Mudar(chave, e.newValue));
        }
    }

    public void Salvar() { if (opcoes.Salvar(PlayerPrefs.SetFloat)) PlayerPrefs.Save(); } // chame ao sair da tela de opções
    void OnApplicationPause(bool parou) { if (parou) Salvar(); }              // no celular, o jogo pode morrer em segundo plano sem outro aviso
    void OnDisable() => Salvar();
}
// fim: ligar
