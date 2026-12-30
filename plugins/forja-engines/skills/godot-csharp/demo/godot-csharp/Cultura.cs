// trecho: cultura
using System.Globalization;
using Godot;

/// <summary>Primeiro autoload do projeto: número em texto usa ponto em qualquer idioma do sistema.</summary>
public partial class Cultura : Node
{
    public Cultura()
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        CultureInfo.DefaultThreadCurrentCulture = CultureInfo.InvariantCulture; // as outras threads
    }
}
// fim: cultura
