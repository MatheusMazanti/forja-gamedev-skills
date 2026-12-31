// trecho: cultura
using System.Globalization;
using Godot;

/// <summary>Primeiro autoload do projeto: número em texto usa ponto em qualquer idioma do sistema.</summary>
public partial class Cultura : Node
{
    // Vale para esta thread e para as que vierem. No construtor, para chegar antes do _Ready de todo mundo.
    public Cultura() => CultureInfo.DefaultThreadCurrentCulture = CultureInfo.InvariantCulture;
}
// fim: cultura
