// trecho: pilha
using System;
using System.Collections.Generic;

/// Pilha de telas. Pausa, foco e trava do jogo saem daqui, e não de cada tela. T é a tela; o foco é o que você guardar.
public sealed class Pilha<T> where T : class
{
    public sealed class Camada { public T Tela; public object Foco; public bool Sobre, Fixa, SemPausa; public float Espera; public Action AoCancelar; }

    readonly List<Camada> camadas = new List<Camada>();
    public event Action Mudou;
    public bool Livre { get; private set; } = true;                          // o jogo só lê a entrada com isto em true
    public Camada Topo => camadas.Count > 0 ? camadas[camadas.Count - 1] : null;
    public bool Pausado => camadas.Exists(c => !c.SemPausa);                  // nenhuma tela mexe na pausa sozinha

    /// A tela que abriu sozinha, como a de fim, ainda não aceita botão: senão o último pulo aperta "De novo".
    public bool Esperando => Topo != null && Topo.Espera > 0f;

    /// A tela aparece se está no topo, ou se tudo o que está em cima dela é janela.
    public bool Visivel(T tela)
    {
        for (int i = camadas.Count - 1; i >= 0; i--)
        {
            if (camadas[i].Tela == tela) return true;
            if (!camadas[i].Sobre) return false;
        }
        return false;
    }

    public void Abrir(T tela, object focoDeAgora = null, bool sobre = false, bool fixa = false, bool semPausa = false, Action aoCancelar = null, float espera = 0f)
    {
        if (Topo != null) Topo.Foco = focoDeAgora;                            // de onde a pessoa saiu
        camadas.Add(new Camada { Tela = tela, Sobre = sobre, Fixa = fixa, SemPausa = semPausa, Espera = espera, AoCancelar = aoCancelar });
        Livre = false;
        Mudou?.Invoke();
    }

    public void Voltar(bool confirmou = false)
    {
        if (Topo == null || Topo.Fixa) return;
        var saiu = Topo;
        camadas.RemoveAt(camadas.Count - 1);
        Mudou?.Invoke();
        if (!confirmou) saiu.AoCancelar?.Invoke();
    }

    /// "Jogar" no título (fecha até a tela fixa), "Continuar" na pausa e troca de cena. Pergunta aberta conta como cancelada.
    public void FecharTudo()
    {
        var fechadas = camadas.ToArray();
        camadas.Clear();
        Mudou?.Invoke();
        foreach (var c in fechadas) c.AoCancelar?.Invoke();
    }

    /// A cada quadro, com o tempo real. Devolve true no quadro em que a espera acaba.
    public bool Passou(float dt)
    {
        if (!Esperando) return false;
        Topo.Espera -= dt;
        return !Esperando;
    }

    /// A cada quadro. Devolve true no quadro em que o jogo volta: o B que fechou o menu precisa ser solto antes.
    public bool Quadro(bool botaoApertado)
    {
        if (Livre || camadas.Count > 0 || botaoApertado) return false;
        return Livre = true;
    }
}
// fim: pilha
