// trecho: cena
using System.Collections.Generic;

// Os mesmos nomes do JSON, para o leitor preencher sozinho. JsonUtility não serve: ele não lê dicionário.
public sealed class Cena { public string id, inicio; public Dictionary<string, No> nos; }

/// O que uma fala ou uma opção pode mudar no mundo.
public class Efeito { public string marca, evento, vai; public Dictionary<string, int> soma; }
public sealed class No : Efeito { public string quem, texto; public bool desvio; public Opcao[] opcoes; }
public sealed class Opcao : Efeito { public string id, texto, se; }

public sealed class DefMissao
{
    public string id, titulo, se, falha;
    public bool repete;
    public Etapa[] etapas;
    public Premio premio = new Premio();
}
public sealed class Etapa { public string id, texto; public Objetivo[] objetivos; }
public sealed class Objetivo { public string id, texto, conta; public int n = 1; public bool antes; }
public sealed class Premio { public Dictionary<string, int> leva = new Dictionary<string, int>(), da = new Dictionary<string, int>(); public int moedas; }

/// Vai para o save.
public sealed class Feita
{
    public int ordem, vezes, falhas;
    public string estado, etapa;
    public bool avisada;
    public Dictionary<string, int> marco = new Dictionary<string, int>(); // o contador no momento em que a etapa começou
}
// fim: cena
