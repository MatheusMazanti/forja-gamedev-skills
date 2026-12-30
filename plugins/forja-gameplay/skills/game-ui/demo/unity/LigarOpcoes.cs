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
        opcoes = new Opcoes(new Dictionary<string, (float, float, float)> { ["volume"] = (0.8f, 0f, 1f), ["interface"] = (1f, 0.8f, 1.5f), ["tela_cheia"] = (1f, 0f, 1f) }, PlayerPrefs.GetFloat);
        opcoes.Mudou += Aplicar;
        opcoes.AplicarTudo();
        var raiz = GetComponent<UIDocument>().rootVisualElement;
        foreach (var chave in new[] { "volume", "interface" })
        {
            var controle = raiz.Q<Slider>(chave);
            controle.value = opcoes[chave];                                   // antes de ligar o evento, senão abrir a tela já conta como mudança
            controle.RegisterValueChangedCallback(e => opcoes.Mudar(chave, e.newValue));
        }
        var cheia = raiz.Q<Toggle>("tela_cheia");                             // liga e desliga: 1 ou 0
        cheia.value = opcoes["tela_cheia"] > 0.5f;
        cheia.RegisterValueChangedCallback(e => opcoes.Mudar("tela_cheia", e.newValue ? 1f : 0f));
    }

    void Aplicar(string chave, float v)
    {
        if (chave == "volume") AudioListener.volume = v;
        else if (chave == "interface") GetComponent<AjusteDeTela>().opcao = v;
        else Screen.fullScreen = v > 0.5f;
    }

    public void Salvar() { if (opcoes.Salvar(PlayerPrefs.SetFloat)) PlayerPrefs.Save(); } // chame ao sair da tela de opções
    void OnApplicationPause(bool parou) { if (parou) Salvar(); }              // no celular, o jogo pode morrer em segundo plano sem outro aviso
    void OnDisable() => Salvar();
}
// fim: ligar
