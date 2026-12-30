# Localization na Unity

**Prova:** compila e a lógica foi testada; não rodou no editor (não executado aqui; confirme na sua versão). Escrito para a Unity 6.3 LTS (6000.3) e a 6.7, com o pacote `com.unity.localization` 1.5 e a UI Toolkit.

O pacote já tem tabelas, plural do CLDR, reserva, pseudolocalização e troca com o jogo aberto. Esta referência diz como ligar e traz o que falta: uma conferência que olha variável e plural em todas as tabelas. A conta dela foi testada em [demo/unity/IdiomaTestes.cs](../demo/unity/IdiomaTestes.cs).

## Ligar no projeto

1. *Package Manager*: *Localization*. Depois, *Edit → Project Settings → Localization → Create*.
2. *Add Locale*: um por idioma. Em *Project Locale*, o de origem.
3. *Window → Asset Management → Localization Tables → New Table Collection*, do tipo *String Table*. Uma por assunto (`Menu`, `Loja`, `Missoes`), para o tradutor e a memória.
4. *Locale Selectors*, nesta ordem: *Command Line*, *Player Pref*, *System*, *Specific* (a reserva). O segundo guarda a escolha do jogador sozinho.
5. Em cada *Locale*, no *Metadata*, *Fallback Locale*, e ligue *Use Fallback* em *String Database*. Sem isso, a chave que falta aparece como mensagem de erro na tela.
6. *Preload Behavior* em *Preload Selected Locale And Fallbacks*, para a primeira tela não piscar vazia.

O funcionamento dos seletores e das opções está na [documentação do pacote](https://docs.unity3d.com/Packages/com.unity.localization@1.5/manual/LocalizationSettings.html), aberta em 30/12/2026.

## Frases

Marque a entrada como *Smart*. Variável com nome, plural com as formas separadas por `|`, na ordem do CLDR:

```text
pt-BR   {quem} achou {item}
pt-BR   {n:plural:Nenhuma moeda|{:N0} moeda|{:N0} moedas}
ru      {n:plural:{:N0} монета|{:N0} монеты|{:N0} монет}
ar      {n:plural:zero|one|two|few|many|other}
ja      コイン{n:plural:{:N0}枚}
gênero  {genero:choose(f|m):Ela está pronta|Ele está pronto|Tudo pronto}
```

`{}` repete a variável de fora, e `:N0` põe o separador de milhar do idioma. Em idioma de duas formas, uma terceira na frente vale para zero: está no código da [SmartFormat](https://github.com/axuno/SmartFormat/blob/main/src/SmartFormat/Utilities/PluralRules.cs), a biblioteca de onde o pacote saiu, aberto em 30/12/2026; confirme no editor com a prévia da tabela.

## ConferirFrase.cs, a lógica

```csharp demo/unity/ConferirFrase.cs#frase
using System;
using System.Collections.Generic;
using System.Linq;

/// Compara uma Smart String com a tradução dela: variável trocada e plural com o número errado de formas. Não usa nada da Unity.
public static class ConferirFrase
{
    // Formas que um número inteiro usa em cada idioma (CLDR 48). O pacote escolhe a forma pela posição, separada por "|".
    static readonly Dictionary<string, int> Formas = new Dictionary<string, int>
    {
        ["ja"] = 1, ["ko"] = 1, ["zh"] = 1, ["th"] = 1, ["vi"] = 1, ["id"] = 1,
        ["pt"] = 2, ["en"] = 2, ["es"] = 2, ["fr"] = 2, ["it"] = 2, ["de"] = 2, ["nl"] = 2, ["sv"] = 2, ["tr"] = 2,
        ["ru"] = 3, ["uk"] = 3, ["pl"] = 3, ["ar"] = 6,
    };

    public static bool DaDireita(string codigo) => new[] { "ar", "he", "fa", "ur" }.Contains(Lingua(codigo));
    static string Lingua(string codigo) => codigo.Split('-', '_')[0].ToLowerInvariant();

    public static List<string> Problemas(string origem, string traducao, string codigo)
    {
        var saida = new List<string>();
        var pedidas = new SortedSet<string>(); var tem = new SortedSet<string>(); var plurais = new List<int>();
        Ler(origem, pedidas, new List<int>());
        Ler(traducao, tem, plurais);
        foreach (var v in pedidas.Except(tem)) saida.Add($"falta a variável {{{v}}}");
        foreach (var v in tem.Except(pedidas)) saida.Add($"a origem não tem a variável {{{v}}}");
        if (Formas.TryGetValue(Lingua(codigo), out int certas))
            foreach (int n in plurais)
                if (n != certas && !(certas == 2 && n == 3))                  // em idioma de duas formas, a terceira é a do zero, na frente
                    saida.Add($"plural com {n} forma(s): {Lingua(codigo)} usa {certas}");
        return saida;
    }

    /// Anota as variáveis de fora e de dentro de cada {nome:formato:...}, e quantas alternativas tem cada plural.
    static void Ler(string texto, SortedSet<string> variaveis, List<int> plurais)
    {
        int fundo = 0, comeco = 0;
        for (int i = 0; i < texto.Length; i++)
        {
            if (texto[i] == '{' && fundo++ == 0) comeco = i + 1;
            if (texto[i] != '}' || fundo == 0 || --fundo > 0) continue;
            string dentro = texto.Substring(comeco, i - comeco);
            string[] partes = dentro.Split(new[] { ':' }, 3);
            if (partes[0].Trim() != "") variaveis.Add(partes[0].Trim());     // {} dentro do plural repete a variável de fora
            string resto = partes.Length > 1 ? dentro.Substring(partes[0].Length + 1) : "";
            string formato = partes.Length == 3 ? partes[1].Split('(')[0] : "";
            if (formato == "plural" || formato == "p") plurais.Add(Alternativas(partes[2]));
            Ler(resto, variaveis, plurais);
        }
    }

    static int Alternativas(string s)
    {
        int fundo = 0, n = 1;
        foreach (char c in s)
        {
            if (c == '{') fundo++;
            else if (c == '}') fundo--;
            else if (c == '|' && fundo == 0) n++;
        }
        return n;
    }
}
```

## ConferirTabelas.cs, no menu e no CI

Em uma pasta `Editor`, ou em um *asmdef* só do editor que cite `Unity.Localization` e `Unity.Localization.Editor`.

```csharp demo/unity/ConferirTabelas.cs#tabelas
using System.Collections.Generic;
using System.Linq;
using UnityEditor;
using UnityEditor.Localization;
using UnityEngine;

/// Fica em uma pasta Editor. Passa todas as String Tables por ConferirFrase, no menu ou no CI (-executeMethod ConferirTabelas.NoCI).
public static class ConferirTabelas
{
    const string Origem = "pt-BR";

    [MenuItem("Ferramentas/Conferir traduções")]
    static void NoMenu()
    {
        var problemas = Tudo();
        foreach (var p in problemas) Debug.LogError(p);
        Debug.Log($"{problemas.Count} problema(s) de tradução");
    }

    public static void NoCI()
    {
        var problemas = Tudo();
        foreach (var p in problemas) Debug.LogError(p);
        EditorApplication.Exit(problemas.Count == 0 ? 0 : 1);
    }

    static List<string> Tudo()
    {
        var saida = new List<string>();
        foreach (var colecao in LocalizationEditorSettings.GetStringTableCollections())
        {
            var daOrigem = colecao.StringTables.FirstOrDefault(t => t.LocaleIdentifier.Code == Origem);
            if (daOrigem == null) { saida.Add($"{colecao.name}: sem a tabela de {Origem}"); continue; }
            foreach (var chave in colecao.SharedData.Entries)
                foreach (var tabela in colecao.StringTables)
                {
                    string onde = $"{colecao.name}/{chave.Key} [{tabela.LocaleIdentifier.Code}]", texto = tabela.GetEntry(chave.Id)?.Value;
                    if (string.IsNullOrEmpty(texto)) { saida.Add($"{onde}: sem texto"); continue; }
                    saida.AddRange(ConferirFrase.Problemas(daOrigem.GetEntry(chave.Id)?.Value ?? "", texto, tabela.LocaleIdentifier.Code).Select(p => $"{onde}: {p}"));
                }
        }
        return saida;
    }
}
```

Largura e letra da fonte ficam com o script: na janela das tabelas, *⋮ → Export → CSV*, e então `python3 scripts/traducao.py conferir Loja.csv --origem pt-BR --fonte ja=NotoSansJP.ttf`. Ele lê as colunas `Portuguese (Brazil)(pt-BR)` e entende `{n:plural:…}`.

## Menu de idioma

Um `VisualElement` chamado `idiomas` recebe um botão por idioma:

```csharp demo/unity/MenuDeIdioma.cs#menu
using System.Collections;
using UnityEngine;
using UnityEngine.Localization;
using UnityEngine.Localization.Settings;
using UnityEngine.UIElements;

/// Um botão por idioma, com o nome na própria língua, e a tela virada quando o idioma é da direita para a esquerda.
[RequireComponent(typeof(UIDocument))]
public sealed class MenuDeIdioma : MonoBehaviour
{
    VisualElement raiz;

    IEnumerator Start()
    {
        yield return LocalizationSettings.InitializationOperation;            // antes disto a lista de idiomas está vazia
        raiz = GetComponent<UIDocument>().rootVisualElement;
        var lista = raiz.Q("idiomas");
        foreach (var idioma in LocalizationSettings.AvailableLocales.Locales)
            lista.Add(new Button(() => LocalizationSettings.SelectedLocale = idioma) { text = idioma.Identifier.CultureInfo?.NativeName ?? idioma.LocaleName });
        LocalizationSettings.SelectedLocaleChanged += Virar;
        Virar(LocalizationSettings.SelectedLocale);
    }

    void OnDestroy() => LocalizationSettings.SelectedLocaleChanged -= Virar;

    void Virar(Locale idioma)
    {
        bool direita = ConferirFrase.DaDireita(idioma.Identifier.Code);
        raiz.languageDirection = direita ? LanguageDirection.RTL : LanguageDirection.LTR; // só o texto. As caixas não se espelham sozinhas
        raiz.EnableInClassList("rtl", direita);                               // no USS: .rtl .linha { flex-direction: row-reverse; }
    }
}
```

## Texto que muda

```csharp demo/unity/Contador.cs#contador
using UnityEngine;
using UnityEngine.Localization;
using UnityEngine.Localization.SmartFormat.PersistentVariables;
using UnityEngine.UIElements;

/// "12 moedas" no HUD: a frase vem da String Table, e se refaz quando o número ou o idioma muda.
[RequireComponent(typeof(UIDocument))]
public sealed class Contador : MonoBehaviour
{
    [SerializeField] LocalizedString frase;                                   // no Inspector: tabela e chave. Na tabela, em Smart: {n:plural:Nenhuma moeda|{:N0} moeda|{:N0} moedas}
    readonly IntVariable n = new IntVariable();
    Label rotulo;

    void OnEnable()
    {
        rotulo = GetComponent<UIDocument>().rootVisualElement.Q<Label>("moedas");
        if (!frase.ContainsKey("n")) frase.Add("n", n);
        frase.StringChanged += Escrever;                                      // chama já com o texto pronto, e de novo a cada mudança
    }

    void OnDisable() => frase.StringChanged -= Escrever;
    void Escrever(string texto) => rotulo.text = texto;
    public void Mostrar(int moedas) => n.Value = moedas;
}
```

Texto fixo não precisa de código: no *UI Builder*, botão direito em *Text*, *Add binding*, `LocalizedString`. Em uGUI, o componente *Localize String Event* no `TMP_Text`.

## Fonte e direção

- **Reserva:** no *Font Asset* principal, *Fallback Font Assets*, um por escrita, com *Atlas Population Mode* em *Dynamic*. O gerador de texto avançado não aceita *Static* como reserva.
- **Árabe e hebraico:** ligue *Project Settings → UI Toolkit → Enable Advanced Text Generator* e ponha `:root { -unity-text-generator: advanced; }` no USS. Sem isso, `languageDirection` só inverte a ordem, e as letras árabes saem separadas ([direção do texto](https://docs.unity.com/en-us/engine/6000.3/manual/uitoolkits/uielements/uie-work-with-text/language-direction), aberta em 30/12/2026).
- **As caixas não se espelham.** Escreva `.rtl .linha { flex-direction: row-reverse; }` para cada fileira. Em uGUI, na 6.3, o suporte à direita para a esquerda não existe: é um motivo para fazer os menus em UI Toolkit.
- **Imagem e voz por idioma:** *Asset Table*, com `LocalizedSprite` e `LocalizedAudioClip`.

## Conferir no editor

- *Assets → Create → Localization → Pseudo-Locale*, com *Expander* em 40%. Escolha-o no menu de idioma do *Game View*. O método *Preserve Tags* poupa a marcação.
- *Ferramentas → Conferir traduções*: 0 problema. Estrague uma variável e rode de novo: precisa acusar.
- Troque de idioma com a loja aberta: contador, botão e dica mudam.

## Só na Unity

- **Web:** `WaitForCompletion` não funciona no WebGL. Não ligue *Initialize Synchronously* e espere `InitializationOperation`, como no menu.
- **`GetLocalizedString()` devolve o texto daquele momento.** Quem usa isso não acompanha a troca. Use `StringChanged`.
- **`StringChanged` sem `-=`** no `OnDisable` mantém viva a tela fechada, e ela se refaz a cada troca.
- **As tabelas são *Addressables*.** Mudou texto e o jogo exportado mostra o antigo? Refaça o conteúdo dos *Addressables* na build.
- **`{preco:C}` usa a moeda do idioma,** e não a da loja. O preço vem pronto da loja: mostre o texto que ela manda.
- **Número em `string.Format` e `ToString()`** segue o sistema, e não o idioma escolhido no jogo. Passe a cultura: `LocalizationSettings.SelectedLocale.Formatter`.
