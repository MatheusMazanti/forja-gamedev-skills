// trecho: dados
using System;
using System.Collections.Generic;

/// O que o jogo salva, na versão atual, com os valores de quem começa. Só números, textos e identificadores: nenhum objeto da cena.
[Serializable]
public sealed class DadosDoJogo
{
    public int moedas;
    public List<string> fases = new List<string>();   // identificadores das fases vencidas; o JsonUtility não grava Dictionary
    public List<string> objetos = new List<string>(); // IdEstavel do que já foi aberto ou recolhido
}
// fim: dados
