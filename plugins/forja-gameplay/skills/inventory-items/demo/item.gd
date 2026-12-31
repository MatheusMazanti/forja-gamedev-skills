# trecho: item
class_name Item
extends Resource
## A definição: uma só para todas as espadas do jogo. O que muda em um exemplar (durabilidade, sorteio) fica na Bolsa.

@export var id: StringName # vai para o save. Não use o nome do arquivo: renomear quebraria os saves
@export var nome: String # chave de tradução
@export var icone: Texture2D
@export_range(1, 999) var pilha := 1
@export_range(0, 1000000) var peso := 0 # inteiro, em gramas
@export var preco := 0
@export var encaixe: StringName # vazio quando não é de vestir
@export var unico := false # cada exemplar tem uid e dados próprios
@export var durabilidade := 1
@export var atributos: Dictionary[StringName, int] # "dano%" é porcentagem
@export var sorteio: Dictionary[StringName, Vector2i] # faixa de cada exemplar: { dano = (0, 5) }
@export var uso: Dictionary[StringName, int] # nome do efeito e número: { cura = 40 }
@export var sobra: StringName # o que fica depois de usar: garrafa vazia

## { id: Item } com todos os .tres da pasta.
static func ler_pasta(pasta: String) -> Dictionary:
	var catalogo := {}
	for arquivo in ResourceLoader.list_directory(pasta): # no jogo exportado, o DirAccess lista "espada.tres.remap" e o load() falha
		if arquivo.get_extension() != "tres":
			continue
		var item: Resource = load(pasta.path_join(arquivo))
		if item.id == &"" or catalogo.has(item.id):
			push_error("%s: id vazio ou repetido (%s)" % [arquivo, item.id])
		else:
			catalogo[item.id] = item
	return catalogo
# fim: item
