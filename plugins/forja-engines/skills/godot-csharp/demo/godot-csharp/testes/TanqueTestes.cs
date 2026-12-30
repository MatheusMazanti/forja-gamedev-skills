// trecho: nunit
using Godot;
using NUnit.Framework;

public class TanqueTestes
{
    [Test]
    public void GastaAteAcabar()
    {
        var t = new Tanque(1f);
        Assert.That(t.Gastar(0.75f), Is.True);
        Assert.That(t.Gastar(0.75f), Is.True, "o último gasto ainda vale");
        Assert.That(t.Resta, Is.Zero, "não fica negativo");
        Assert.That(t.Gastar(0.1f), Is.False, "vazio não gasta");
        t.Encher();
        Assert.That(t.Resta, Is.EqualTo(1f), "não encheu");
    }

    [Test] // Vector2, Mathf e os outros structs funcionam sem a engine. Node, GD.Print e StringName, não.
    public void ContaDeVetorRodaForaDaEngine() => Assert.That(Vector2.Up * 400f * 0.5f, Is.EqualTo(new Vector2(0f, -200f)));
}
// fim: nunit
