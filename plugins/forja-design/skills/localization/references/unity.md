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
fr      {n:choose(0):Aucune pièce|{n:plural:{:N0} pièce|{:N0} pièces}}
ru      {n:plural:{:N0} монета|{:N0} монеты|{:N0} монет}
ar      {n:plural:zero|one|two|few|many|other}
ja      コイン{n:N0}枚
gênero  {genero:choose(f|m):Ela está pronta|Ele está pronto|Tudo pronto}
```

`{}` repete a variável de fora, e `:N0` põe o separador de milhar do idioma. Quem escolhe a forma é o pacote, pela posição, e a regra dele não é igual à do CLDR em todo idioma. Lido no [PluralRules.cs do pacote 1.5.14](https://github.com/needle-mirror/com.unity.localization/blob/1.5.14/Runtime/Smart%20Format/Utilities/PluralRules.cs), aberto em 30/12/2026:

- **Português, inglês, espanhol, alemão, italiano** e quase todos os de duas formas: uma terceira, na frente, vale para zero.
- **Francês, hindi e filipino** usam a primeira forma para 0 e para 1, sejam quantas forem. A de zero na frente diria "nenhuma" a quem tem 1: use `choose(0)`, como no exemplo.
- **Japonês, coreano, chinês, húngaro e persa** não contam. `plural` com uma alternativa só dá erro (no [formatador](https://github.com/needle-mirror/com.unity.localization/blob/1.5.14/Runtime/Smart%20Format/Extensions/PluralLocalizationFormatter.cs), aberto no mesmo dia): escreva a frase sem ele.
- **Hebraico** tem duas formas, e não as três do CLDR.

## ConferirFrase.cs, a lógica

```csharp demo/unity/ConferirFrase.cs#frase
using System;
using System.Collections.Generic;
using System.Linq;

/// Compara uma Smart String com a tradução dela: variável trocada e plural com o número errado de formas. Não usa nada da Unity.
public static class ConferirFrase
{
    // Quantas formas o pacote conta em cada idioma: PluralRules.cs do com.unity.localization 1.5.14. Ele escolhe pela posição, separada por "|".
    static readonly Dictionary<string, int> Formas = new Dictionary<string, int>
    {
        ["ja"] = 1, ["ko"] = 1, ["zh"] = 1, ["th"] = 1, ["vi"] = 1, ["id"] = 1, ["ms"] = 1, ["hu"] = 1, ["fa"] = 1,
        ["pt"] = 2, ["en"] = 2, ["es"] = 2, ["it"] = 2, ["de"] = 2, ["nl"] = 2, ["sv"] = 2, ["da"] = 2, ["nb"] = 2, ["fi"] = 2, ["tr"] = 2, ["el"] = 2, ["he"] = 2,
        ["fr"] = 2, ["hi"] = 2, ["fil"] = 2,
        ["ru"] = 3, ["uk"] = 3, ["pl"] = 3, ["cs"] = 3, ["ar"] = 6,
    };
    static readonly string[] SemFormaDeZero = { "fr", "hi", "fil" };         // 0 e 1 usam a primeira. Nos outros de duas, uma terceira na frente vale para zero

    public static bool DaDireita(string codigo) => new[] { "ar", "he", "fa", "ur" }.Contains(Lingua(codigo));
    static string Lingua(string codigo) => codigo.Split('-', '_')[0].ToLowerInvariant();

    public static List<string> Problemas(string origem, string traducao, string codigo)
    {
        var saida = new List<string>();
        var pedidas = new SortedSet<string>(); var tem = new SortedSet<string>(); var daOrigem = new List<int>(); var plurais = new List<int>();
        Ler(origem, pedidas, daOrigem);
        Ler(traducao, tem, plurais);
        foreach (var v in pedidas.Except(tem)) saida.Add($"falta a variável {{{v}}}");
        foreach (var v in tem.Except(pedidas)) saida.Add($"a origem não tem a variável {{{v}}}");
        string lingua = Lingua(codigo);
        if (!Formas.TryGetValue(lingua, out int certas)) return saida;
        if (certas > 1 && daOrigem.Count > 0 && plurais.Count == 0) saida.Add("a origem conta, e esta frase não: 1 e 5 saem iguais");
        foreach (int n in plurais)
            if (certas == 1) saida.Add($"o pacote não conta em {lingua}: escreva a frase sem plural"); // com uma alternativa só, ele dá erro
            else if (n != certas && !(certas == 2 && n == 3 && !SemFormaDeZero.Contains(lingua)))
                saida.Add($"plural com {n} forma(s): {lingua} usa {certas}");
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
using UnityEngine.Localization.Pseudo;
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
            if (!(idioma is PseudoLocale))                                    // o de teste entra na lista, com o nome do idioma de origem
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

- *Assets → Create → Localization → Pseudo-Locale*, com *Expander* em 40%. Escolha-o no menu de idioma do *Game View*. O método *Preserve Tags* poupa a marcação. `MenuDeIdioma` não o mostra, mas apague o asset antes de publicar: ele entra na lista de idiomas do jogo.
- *Ferramentas → Conferir traduções*: 0 problema. Estrague uma variável e rode de novo: precisa acusar.
- Troque de idioma com a loja aberta: contador, botão e dica mudam.

## Só na Unity

- **Web:** `WaitForCompletion` não funciona no WebGL. Não ligue *Initialize Synchronously* e espere `InitializationOperation`, como no menu.
- **`GetLocalizedString()` devolve o texto daquele momento.** Quem usa isso não acompanha a troca. Use `StringChanged`.
- **`StringChanged` sem `-=`** no `OnDisable` mantém viva a tela fechada, e ela se refaz a cada troca.
- **As tabelas são *Addressables*.** Mudou texto e o jogo exportado mostra o antigo? Refaça o conteúdo dos *Addressables* na build.
- **`{preco:C}` usa a moeda do idioma,** e não a da loja. O preço vem pronto da loja: mostre o texto que ela manda.
- **Número em `string.Format` e `ToString()`** segue o sistema, e não o idioma escolhido no jogo. Passe a cultura: `LocalizationSettings.SelectedLocale.Formatter`.
