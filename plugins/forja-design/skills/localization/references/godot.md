# Localization no Godot

**Prova:** executado no Godot 4.8, em `demo/teste.gd`: cinco idiomas em PO (português, inglês, russo, árabe e japonês), plural, números, datas, idioma inicial, troca com a tela aberta, espelhamento e letra que falta na fonte.

O `TranslationServer` já faz quase tudo: com a chave no campo `text`, o Godot traduz sozinho e refaz na troca. Faltam quatro coisas, que estão em [demo/idiomas.gd](../demo/idiomas.gd): escolher o primeiro idioma sem trocar a escrita, separar milhar, frase para zero e achar letra sem desenho.

## Os arquivos

| | CSV | PO |
|---|---|---|
| Bom para | equipe pequena, planilha | tradutor, Weblate, Crowdin, Poedit |
| Nota e limite | colunas `_nota` e `_max`: o Godot ignora coluna que começa com `_` | linhas `#.` |
| Plural | coluna `?plural`, uma forma por linha (desde o Godot 4.6) | `msgid_plural` e `msgstr[n]` |
| Entra no jogo | depois de importado, um `.translation` por idioma | direto |

```csv
keys,?plural,_max,_nota,pt_BR,en,ru
JOGAR,,12,botão do menu,Jogar,Play,Играть
ACHOU,,,{quem} é o jogador,{quem} achou {item},{quem} found {item},{item}: нашёл {quem}
MOEDAS,MOEDAS,,contador da loja,{n} moeda,{n} coin,{n} монета
,,,,{n} moedas,{n} coins,{n} монеты
,,,,,,{n} монет
```

As formas descem com a chave vazia, na ordem do idioma: russo tem três, árabe tem seis. Salve em UTF-8. Este arquivo, com mais uma coluna em árabe, foi importado à mão no Godot 4.8 em 30/12/2026, e as contagens saíram certas. Os testes automáticos usam o PO, em [demo/textos/](../demo/textos/pt_BR.po).

Registre cada `.translation` ou `.po` em *Projeto → Configurações → Localização → Traduções*. O arquivo importado e não registrado não faz nada, sem aviso. Ponha a reserva em *Internacionalização → Locale → Fallback*: de fábrica é `en`.

## Idioma, contagem, número e fonte (testado em `demo/teste.gd`)

```gdscript demo/idiomas.gd#idiomas
class_name Idiomas
extends RefCounted
# O que falta no TranslationServer: escolher o primeiro idioma sem trocar a escrita, contar com separador de milhar e achar letra sem desenho.

# Idioma ao abrir o jogo: o salvo, o do sistema ou a reserva. Chame uma vez, com OS.get_locale().
static func inicial(salvo: String, do_sistema: String, reserva := "en") -> String:
	var tem := TranslationServer.get_loaded_locales()
	if tem.has(salvo):
		return salvo
	var melhor := reserva
	var nota := 0
	for idioma in tem:
		if _escrita(idioma) == _escrita(do_sistema): # sozinho, o Godot dá o chinês simplificado a quem lê o tradicional
			var n := TranslationServer.compare_locales(do_sistema, idioma) * 2 - 3 * int(_da_casa(do_sistema) != _da_casa(idioma))
			if n > nota:
				nota = n
				melhor = idioma
	return melhor

static func _da_casa(idioma: String) -> bool: # quem está fora destes três países lê melhor a outra versão: pt_PT em Angola, en_GB na Austrália
	return idioma in ["pt", "es", "en"] or ["_BR", "_ES", "_US"].any(func(pais): return idioma.contains(pais))

static func _escrita(idioma: String) -> String: # "zh_TW" vira "zh_Hant"; "pt_BR" vira "pt_"
	var partes := TranslationServer.standardize_locale(idioma, true).split("_")
	return "%s_%s" % [partes[0], partes[1] if partes.size() > 1 and partes[1].length() == 4 else ""]

# "12 moedas". CHAVE_ZERO, se existir, é a frase para nenhum: em português, a regra do plural daria "0 moeda".
static func contar(chave: StringName, n: int, v := {}) -> String:
	var texto := String(TranslationServer.translate_plural(chave, chave, n))
	var zero := String(TranslationServer.translate(chave + "_ZERO"))
	if n == 0 and zero != chave + "_ZERO":
		texto = zero
	return texto.format(v.merged({n = numero(n)}))

# O Godot não separa milhar. Os separadores são chaves do arquivo: quem traduz decide.
static func numero(valor: float, casas := 0) -> String:
	var partes := String.num(absf(valor), casas).pad_decimals(casas).split(".")
	var inteiro := partes[0]
	for i in range(inteiro.length() - 3, 0, -3):
		inteiro = inteiro.insert(i, TranslationServer.translate("MILHAR"))
	return ("-" if valor < 0.0 else "") + inteiro + (TranslationServer.translate("DECIMAL") + partes[1] if casas > 0 else "")

static func data(d: Dictionary) -> String: # Time.get_date_dict_from_system()
	return String(TranslationServer.translate("DATA")).format({dia = "%02d" % d.day, mes = "%02d" % d.month, ano = d.year})

# Letras das traduções que a fonte e as reservas dela não desenham. Rode em teste: no seu computador, o sistema empresta a letra e esconde a falta.
static func sem_desenho(fonte: Font, traducao: Translation) -> String:
	var faltam := {}
	for texto in traducao.get_translated_message_list():
		for letra in texto:
			if letra.unicode_at(0) > 32 and not fonte.has_char(letra.unicode_at(0)):
				faltam[letra] = true
	return "".join(faltam.keys())
```

- **Ao abrir o jogo:** `TranslationServer.set_locale(Idiomas.inicial(salvo, OS.get_locale()))`. Guarde a escolha com as outras opções (`game-ui`).
- **Na troca:** só `TranslationServer.set_locale("ru")`.
- **Frase com variáveis:** `tr("ACHOU").format({quem = nome, item = tr(item.chave)})`.
- **Gênero:** uma chave por forma, e o gênero do objeto no próprio arquivo: `tr("PRONTA_" + tr(item.chave + "_GENERO"))`, com `ESPADA_GENERO` valendo `F` em português.
- **Chaves de formato:** o arquivo traz `MILHAR`, `DECIMAL` e `DATA` (`{dia}/{mes}/{ano}` em português, `{ano}/{mes}/{dia}` em japonês).

## Texto montado em código (testado em `demo/teste.gd`)

```gdscript demo/placar.gd#placar
extends Label
# Texto montado em código se refaz na troca de idioma. Texto fixo não precisa disto: ponha a chave em "text" e o Godot traduz sozinho.
var moedas := 0:
	set(valor):
		moedas = valor
		_escrever()

func _ready() -> void:
	auto_translate_mode = AUTO_TRANSLATE_MODE_DISABLED # o texto já vem traduzido; sem isto, um jogador chamado "JOGAR" muda de nome
	_escrever()

func _notification(o_que: int) -> void:
	if o_que == NOTIFICATION_TRANSLATION_CHANGED and is_node_ready():
		_escrever()

func _escrever() -> void:
	text = Idiomas.contar("MOEDAS", moedas)
```

`label.text = tr("JOGAR")` escreve a tradução pronta, e ela fica para trás na troca. No teste, o rótulo com a chave virou "Играть", e o outro continuou "Jogar".

## Fonte com todas as letras

A fonte de fábrica desenha latim e cirílico, e não árabe, chinês nem japonês. Ponha as reservas em *Fallbacks*, na importação da fonte principal, ou em código: `fonte.fallbacks = [arabe, japonesa]`. Em teste, rode para cada idioma (não executado aqui neste formato; a função é a do trecho acima):

```gdscript
var faltam := Idiomas.sem_desenho(minha_fonte, load("res://textos/ja.po"))
assert(faltam == "", "letras sem desenho: " + faltam)
```

`has_char()` conta as reservas, e não conta a letra emprestada do sistema.

## Imagem e voz por idioma

*Projeto → Configurações → Localização → Remapeamentos*: diz que arquivo entra no lugar de outro em cada idioma, na hora de carregar. O que já estava carregado não troca (não executado aqui): carregue de novo em `NOTIFICATION_TRANSLATION_CHANGED`. Se a voz pode ter um idioma e a legenda outro, não use remapeamento para a voz: monte o caminho com a opção do jogador, `"res://voz/%s/%s.ogg" % [idioma_da_voz, chave]`.

## Conferir

- `python3 scripts/traducao.py conferir textos/ --origem pt-BR` lê o CSV e o PO.
- Pseudolocalização: gere com `python3 scripts/traducao.py pseudo textos.csv --saida falso.csv`, registre o arquivo e use `set_locale("eo")` (esperanto, para não ocupar um idioma de verdade). Com um só `.po` de origem, o comando é o mesmo.
- *Projeto → Configurações → Internacionalização → Locale → Test* abre o jogo em um idioma. Ele também vale no jogo exportado: apague antes de publicar.

## Só no Godot

- **A pseudolocalização de fábrica estraga `{nome}`.** Ela só poupa `%s`, `%d` e parecidos: `{quem}` vira `{q́üém̀}`, e `format()` não acha mais a variável. Também não mexe em texto de `tr_n()`. Use a do script.
- **`OS.get_locale_language()` joga fora a região.** Use `OS.get_locale()`. E, sem `Idiomas.inicial`, quem tem o sistema em chinês tradicional recebe o simplificado: o servidor aceita qualquer idioma da mesma língua.
- **O zero em português:** com `n > 1`, a regra de `pt_BR` dá "0 moeda"; a de `pt`, com `n != 1`, dá "0 moedas". `MOEDAS_ZERO` tira a dúvida.
- **Em árabe, tudo espelha,** inclusive o que tem posição fixa: no teste, o controle de toque da esquerda foi para a direita da tela. Em mapa, controle de toque e barra de reprodução, ponha `layout_direction = LAYOUT_DIRECTION_LTR`.
- **Jogador com nome igual a uma chave** aparece traduzido. Em todo texto digitado por pessoa, `auto_translate_mode = AUTO_TRANSLATE_MODE_DISABLED`.
- **O sistema empresta a letra que falta,** porque *Allow System Fallback* vem ligado. Isso só existe em Windows, macOS, Linux, Android e iOS, segundo a [documentação de fontes](https://github.com/godotengine/godot-docs/blob/master/tutorials/ui/gui_using_fonts.rst), aberta em 30/12/2026: na web, vira quadrado.
- **Quebra de linha em japonês, chinês e tailandês** no jogo exportado pede *Internacionalização → Locale → Include Text Server Data* (uns 4 MB).
- **Tradução marcada como *fuzzy* no PO** não é lida: o jogo mostra a reserva ou a chave. O script acusa.
