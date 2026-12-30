# trecho: idiomas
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
# fim: idiomas
