// trecho: estado
using System;

public enum Mix { Normal, Menu, Aviso }

/// Qual mix vale agora. O menu manda no aviso, e cada um termina sem desfazer o outro.
public sealed class EstadoDoMix
{
    public bool menu;
    double fimDoAviso = double.NegativeInfinity;

    public void Avisar(double agora, double segundos) => fimDoAviso = Math.Max(fimDoAviso, agora + segundos);
    public Mix Em(double agora) => menu ? Mix.Menu : agora < fimDoAviso ? Mix.Aviso : Mix.Normal;
}
// fim: estado
