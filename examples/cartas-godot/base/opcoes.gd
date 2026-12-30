class_name Opcoes
extends RefCounted
## Opções que valem na hora, sobrevivem ao fechar e aguentam arquivo velho ou editado à mão. É o opcoes.gd da skill game-ui.

const PADRAO := { # chave: [padrão, mínimo, máximo]. Sem mínimo, vale qualquer valor do mesmo tipo
	musica = [70, 0, 100], efeitos = [90, 0, 100], calma = [false], tela_cheia = [false], idioma = [""],
}
static var arquivo := "user://opcoes.cfg" # separado do save: apagar o jogo não pode apagar o volume e as teclas
static var valores := {}
static var aplicar := {} # chave: Callable(valor). Ligue antes de carregar()
static var _mudou := false

static func carregar() -> void: # no _ready() do primeiro autoload, antes da primeira tela
	var lido := ConfigFile.new()
	lido.load(arquivo) # sem arquivo, ou estragado: valem os padrões
	for chave: StringName in PADRAO:
		valores[chave] = _aceitar(chave, lido.get_value("opcoes", chave, PADRAO[chave][0]))
		_aplicar(chave)

static func mudar(chave: StringName, valor: Variant) -> void: # a cada passo do controle deslizante: a pessoa ouve e vê na hora
	valores[chave] = _aceitar(chave, valor)
	_mudou = true
	_aplicar(chave)

static func salvar() -> Error: # ao sair da tela de opções, ao fechar o jogo e quando o celular o manda para o fundo
	if not _mudou:
		return OK
	var novo := ConfigFile.new()
	for chave: StringName in valores:
		novo.set_value("opcoes", chave, valores[chave])
	_mudou = false
	return novo.save(arquivo)

static func _aplicar(chave: StringName) -> void:
	if aplicar.has(chave):
		aplicar[chave].call(valores[chave])

static func _aceitar(chave: StringName, valor: Variant) -> Variant:
	var regra: Array = PADRAO[chave]
	if typeof(valor) != typeof(regra[0]) and not ((valor is float or valor is int) and (regra[0] is float or regra[0] is int)):
		return regra[0]
	if regra.size() < 3:
		return valor
	if regra[0] is float: # padrão com ponto (1.0) guarda a parte quebrada
		return clampf(valor, regra[1], regra[2])
	return clampi(int(valor), regra[1], regra[2])
