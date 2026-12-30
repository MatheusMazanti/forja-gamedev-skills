// trecho: arquivo
using System;
using System.Globalization;
using System.IO;
using System.Security.Cryptography;
using System.Text;

public enum EstadoDoSave { Pronto, NaoExiste, Corrompido, VersaoNova }

public readonly struct SaveLido
{
    public readonly EstadoDoSave Estado;
    public readonly int Versao;
    public readonly string Json; // null quando o estado não é Pronto
    public SaveLido(EstadoDoSave estado, int versao = 0, string json = null) { Estado = estado; Versao = versao; Json = json; }
}

/// Um save em disco: "soma versão json", em uma linha. Este formato nunca muda, porque é por ele que uma versão antiga reconhece um save do futuro.
/// Não usa nada da Unity, então pode rodar fora da thread principal.
public class ArquivoDeSave
{
    readonly string caminho, copia, temporario;
    readonly int versaoDoJogo;
    readonly object trava = new object();
    long ultimaOrdem = long.MinValue;

    public ArquivoDeSave(string caminho, int versaoDoJogo)
    {
        this.caminho = Path.GetFullPath(caminho);
        copia = this.caminho + ".bak"; temporario = this.caminho + ".tmp";
        this.versaoDoJogo = versaoDoJogo;
    }

    /// Lança exceção quando não gravou, e nesse caso o save anterior está inteiro. "ordem" cresce a cada foto do estado: a foto velha que chega atrasada é ignorada.
    public void Gravar(string json, long ordem)
    {
        lock (trava)
        {
            if (ordem < ultimaOrdem) return;
            // Quem voltou para uma versão antiga do jogo perderia o progresso em dois autosaves: o primeiro empurra o save novo para a cópia, e o segundo apaga a cópia.
            if (Ler().Estado == EstadoDoSave.VersaoNova) throw new InvalidOperationException("O save é de uma versão mais nova do jogo.");
            Directory.CreateDirectory(Path.GetDirectoryName(caminho));
            string corpo = versaoDoJogo + " " + json;
            Escrever(temporario, Encoding.UTF8.GetBytes(Soma(corpo) + " " + corpo));
            if (LerUm(temporario).Json != json) throw new IOException("O arquivo temporário não confere com o que foi gravado.");
            if (!File.Exists(caminho)) File.Move(temporario, caminho);
            else File.Replace(temporario, caminho, LerUm(caminho).Estado == EstadoDoSave.Pronto ? copia : null); // a cópia recebe o último que funcionava, e nunca um corrompido
            ultimaOrdem = ordem;
        }
    }

    /// Apaga o save e a cópia. Só com o principal apagado, Ler() abre a cópia, e a partida perdida volta. A foto que ainda estava a caminho do disco é ignorada pela "ordem".
    public void Apagar(long ordem)
    {
        lock (trava)
        {
            if (Ler().Estado == EstadoDoSave.VersaoNova) throw new InvalidOperationException("Este save é de uma versão mais nova do jogo, e não foi apagado.");
            ultimaOrdem = ordem;
            foreach (string parte in new[] { temporario, copia, caminho }) Remover(parte); // o principal por último: se o jogo morre no meio, sobra o save de agora, e não o antigo
        }
    }

    public SaveLido Ler()
    {
        lock (trava)
        {
            SaveLido principal = LerUm(caminho), reserva = LerUm(copia);
            // Vem antes da cópia boa: abrir a cópia antiga em silêncio faria o jogador achar que perdeu horas.
            if (principal.Estado == EstadoDoSave.VersaoNova) return principal;
            if (reserva.Estado == EstadoDoSave.VersaoNova) return reserva;
            if (principal.Estado == EstadoDoSave.Pronto) return principal;
            if (reserva.Estado == EstadoDoSave.Pronto) return reserva;
            bool nenhum = principal.Estado == EstadoDoSave.NaoExiste && reserva.Estado == EstadoDoSave.NaoExiste;
            return new SaveLido(nenhum ? EstadoDoSave.NaoExiste : EstadoDoSave.Corrompido);
        }
    }

    protected virtual void Escrever(string destino, byte[] bytes)
    {
        using (var f = new FileStream(destino, FileMode.Create, FileAccess.Write, FileShare.None))
        {
            f.Write(bytes, 0, bytes.Length);
            f.Flush(true); // true leva ao disco antes da troca; sem isso, uma queda de energia deixa um arquivo vazio com o nome certo
        }
    }

    protected virtual void Remover(string arquivo) { if (File.Exists(arquivo)) File.Delete(arquivo); }

    SaveLido LerUm(string arquivo)
    {
        if (!File.Exists(arquivo)) return new SaveLido(EstadoDoSave.NaoExiste);
        var ruim = new SaveLido(EstadoDoSave.Corrompido);
        string texto = File.ReadAllText(arquivo);
        int espaco = texto.IndexOf(' ');
        if (espaco < 0) return ruim;
        string corpo = texto.Substring(espaco + 1);
        if (texto.Substring(0, espaco) != Soma(corpo)) return ruim;
        espaco = corpo.IndexOf(' ');
        if (espaco < 0 || !int.TryParse(corpo.Substring(0, espaco), NumberStyles.None, CultureInfo.InvariantCulture, out int versao)) return ruim;
        return versao > versaoDoJogo ? new SaveLido(EstadoDoSave.VersaoNova, versao) : new SaveLido(EstadoDoSave.Pronto, versao, corpo.Substring(espaco + 1));
    }

    static string Soma(string texto)
    {
        using (var sha = SHA256.Create()) return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(texto))).Replace("-", "");
    }
}
// fim: arquivo
