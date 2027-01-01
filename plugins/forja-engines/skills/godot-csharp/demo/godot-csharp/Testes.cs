// Rode com: dotnet build Jogo.csproj && godot --headless --fixed-fps 60 --path . --script res://Testes.cs
// trecho: testes
using System;
using System.Threading.Tasks;
using Godot;

public partial class Testes : SceneTree
{
    private readonly Vigia _vigia = new();
    private int _falhas;

    public override void _Initialize()
    {
        OS.AddLogger(_vigia);
        _ = Rodar();
    }

    private async Task Rodar()
    {
        try { await Casos(); }
        catch (Exception e) { Confere(e.ToString(), false); } // sem o catch, a Task engole o erro e o teste nunca acaba
        Confere($"a engine imprimiu {_vigia.Erros} erro(s)", _vigia.Erros == 0);
        GD.Print(_falhas == 0 ? "OK" : $"{_falhas} falha(s)");
        Quit(_falhas == 0 ? 0 : 1);
    }

    private void Confere(string oQue, bool ok)
    {
        if (ok) return;
        _falhas++;
        GD.Print("FALHOU: ", oQue);
    }

    private async Task Quadros(int quantos)
    {
        for (int i = 0; i < quantos; i++) await ToSignal(this, SignalName.PhysicsFrame);
    }
    // fim: testes

    private async Task Casos()
    {
        await Quadros(1);
        // O sistema em português escreve 1,5 e lê "1.5" como 15. Rode com LC_ALL=pt_BR.UTF-8 para provar.
        Confere("número em texto não usou ponto", $"{1.5f}" == "1.5" && float.Parse("1.5") == 1.5f);
        Confere("a outra thread não usou ponto", await Task.Run(() => $"{1.5f}") == "1.5");

        var nave = new Nave { Name = "Nave" };
        var chama = new Node2D { Name = "Chama" };
        nave.AddChild(chama);
        Root.AddChild(nave);
        var placar = new Placar { Nave = nave };
        Root.AddChild(placar);

        nave.Velocity = new Vector2(50f, 0f); // empurrão de lado, que a nave tem de ignorar
        Input.ActionPress("acelerar");
        await Quadros(60);
        Confere($"1 s acelerando levou a nave a {nave.Position}", nave.Position.DistanceTo(new Vector2(0f, -203f)) < 10f); // soma de 60 passos de velocidade crescente
        Confere($"1 s acelerando deu velocidade {nave.Velocity.Y}", Mathf.IsEqualApprox(nave.Velocity.Y, -400f, 10f));
        Confere($"o placar mostra {placar.Mostrado}", Mathf.IsEqualApprox(placar.Mostrado, 1f, 0.05f));
        Confere("a chama não acendeu", chama.Visible);
        await Quadros(120);
        Confere("a chama não apagou sem combustível", !chama.Visible);
        Confere($"acelerou sem combustível: {nave.Velocity.Y}", Mathf.IsEqualApprox(nave.Velocity.Y, -800f, 15f));

        // Placar liberado não pode continuar recebendo o sinal: ele acusaria ObjectDisposedException ou escreveria no vazio.
        placar.Free();
        nave.Abastecer();
        Confere($"o placar liberado ainda recebeu {placar.Mostrado}", placar.Mostrado == 0f);

        // Lixo por quadro com a nave acelerando. EmitSignal com argumento aloca 64 bytes; o resto, nada.
        var medidor = new MedidorDeLixo();
        Root.AddChild(medidor);
        nave.Abastecer();
        await ToSignal(CreateTimer(0.2), SceneTreeTimer.SignalName.Timeout); // aquece
        medidor.Zerar();
        await ToSignal(CreateTimer(1.0), SceneTreeTimer.SignalName.Timeout); // um await só, para o teste não sujar a conta
        Confere($"a nave aloca {medidor.Media:F0} bytes por quadro, com pior quadro de {medidor.Pior}", medidor.Media is > 30 and <= 80);
        Confere($"o pior quadro ({medidor.Pior}) ficou abaixo da média", medidor.Pior >= medidor.Media);
        GC.Collect();
        Confere($"o medidor não viu a coleta: {medidor.Coletas} em {medidor.Pausa}", medidor.Coletas > 0 && medidor.Pausa > TimeSpan.Zero);
        medidor.Zerar();
        Confere("Zerar não zerou o medidor", medidor.Pior == 0 && medidor.Media == 0 && medidor.Coletas == 0 && medidor.Pausa == TimeSpan.Zero);
        medidor.Free();
        Input.ActionRelease("acelerar");

        // As duas linguagens juntas.
        var alvo = (Node)GD.Load<GDScript>("res://alvo.gd").New().AsGodotObject();
        Root.AddChild(alvo);
        int pontos = 0;
        // trecho: chamar-gdscript
        alvo.Connect("caiu", Callable.From<int>(p => pontos += p)); // sinal de GDScript só se liga por nome
        int vida = alvo.Call("levar_dano", 3).AsInt32();            // snake_case, como está no .gd
        // fim: chamar-gdscript
        Confere($"o alvo em GDScript ficou com vida {vida} e deu {pontos} pontos", vida == 0 && pontos == 10);

        var piloto = (Node)GD.Load<GDScript>("res://piloto.gd").New().AsGodotObject();
        Root.AddChild(piloto);
        piloto.Call("assumir", nave);
        Confere("o GDScript não mexeu na nave em C#", nave.Aceleracao == 100f && Mathf.IsEqualApprox((float)piloto.Get("resta").AsDouble(), 2f));

        // Pausa e nó que morre no meio do await.
        var bomba = new Bomba();
        Root.AddChild(bomba);
        Paused = true;
        _ = bomba.PelaEngine();
        await ToSignal(CreateTimer(0.3), SceneTreeTimer.SignalName.Timeout);
        Confere("a bomba explodiu com o jogo pausado", Bomba.Explosoes == 0);
        await bomba.PeloDotNet();
        Confere($"o relógio do .NET deu {Bomba.Explosoes} explosão(ões) na pausa, em vez de 1", Bomba.Explosoes == 1);
        Bomba.Explosoes = 0;
        Paused = false;
        await ToSignal(CreateTimer(0.3), SceneTreeTimer.SignalName.Timeout);
        Confere("a bomba não explodiu depois da pausa", Bomba.Explosoes == 1);
        Bomba.Explosoes = 0;
        _ = bomba.PelaEngine();
        Task relogio = bomba.PeloDotNet();
        bomba.Free();
        await ToSignal(CreateTimer(0.3), SceneTreeTimer.SignalName.Timeout);
        await relogio; // a própria espera: com outro Task.Delay, uma máquina engasgada solta os dois juntos, em qualquer ordem
        Confere($"a bomba liberada explodiu {Bomba.Explosoes} vez(es)", Bomba.Explosoes == 0);

        // Um vigia cego aprovaria tudo: ele precisa ver a exceção de dentro de uma chamada da engine, e deixar o aviso passar.
        var olho = new Vigia();
        OS.RemoveLogger(_vigia);
        OS.AddLogger(olho);
        Callable.From(() => { throw new InvalidOperationException("de propósito"); }).CallDeferred();
        GD.PushWarning("de propósito");
        await Quadros(2);
        OS.RemoveLogger(olho);
        OS.AddLogger(_vigia);
        Confere($"o vigia contou {olho.Erros} erro(s) em vez de 1", olho.Erros == 1);
    }
}
