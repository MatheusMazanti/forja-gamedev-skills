// trecho: peso
using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;

/// A conta do relatório: soma por arquivo, separa por categoria e compara dois builds.
public static class Peso
{
    /// Junta os pedaços com o mesmo nome (textura e Sprite do mesmo PNG, por exemplo), maior primeiro.
    public static List<(string nome, long bytes)> Somar(IEnumerable<(string nome, long bytes)> pedacos)
    {
        var soma = new Dictionary<string, long>();
        foreach (var (nome, bytes) in pedacos) { soma.TryGetValue(nome, out long antes); soma[nome] = antes + bytes; }
        return soma.Select(p => (p.Key, p.Value)).OrderByDescending(p => p.Value).ThenBy(p => p.Key, StringComparer.Ordinal).ToList();
    }

    /// tipo: o nome do tipo da Unity, como vem no relatório do build.
    public static string Categoria(string tipo) => tipo switch
    {
        "Texture2D" or "Texture2DArray" or "Texture3D" or "Cubemap" or "Sprite" or "SpriteAtlas" => "Texturas",
        "AudioClip" => "Áudio",
        "Mesh" => "Malhas",
        "AnimationClip" or "AnimatorController" or "Avatar" => "Animação",
        "Shader" or "ComputeShader" => "Shaders",
        "Font" => "Fontes",
        _ => "Outros",
    };

    /// Por que o último build não serve de medida, ou null se serve. Gravar um relatório vazio faria tudo "sumir" na próxima comparação.
    public static string Recusa(string tipo, bool deuCerto, int pecas) =>
        tipo != "Player" ? $"o último build foi de {tipo}, e não do Player: faça o do Player de novo"
        : !deuCerto ? "o último build do Player falhou ou foi cancelado"
        : pecas == 0 ? "o último build aproveitou o conteúdo do anterior e não o lista: faça um Clean build"
        : null;

    /// O que mudou de um build para o outro, maior mudança primeiro. Negativo é o que emagreceu.
    public static List<(string nome, long mudou)> Comparar(IEnumerable<(string nome, long bytes)> antes, IEnumerable<(string nome, long bytes)> depois) =>
        Somar(antes.Select(a => (a.nome, -a.bytes)).Concat(depois)).Where(p => p.bytes != 0).OrderByDescending(p => Math.Abs(p.bytes)).ToList();

    public static string Mega(long bytes) => (bytes / 1048576.0).ToString("0.00", CultureInfo.InvariantCulture) + " MB";

    public static string Gravar(IEnumerable<(string nome, long bytes)> itens) => string.Join("\n", itens.Select(i => $"{i.bytes}\t{i.nome}"));
    public static List<(string nome, long bytes)> Ler(string texto) =>
        texto.Split('\n').Select(l => l.TrimEnd('\r').Split('\t')).Where(c => c.Length == 2).Select(c => (c[1], long.Parse(c[0], CultureInfo.InvariantCulture))).ToList();
}
// fim: peso
