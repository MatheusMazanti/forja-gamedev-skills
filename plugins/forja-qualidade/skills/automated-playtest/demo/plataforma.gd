# trecho: regras
extends RefCounted
# As regras do jogo, sem nó nenhum. O jogo cria uma destas, chama passo() em _physics_process e desenha x e y; o bot copia e testa o futuro.
# Medidas em blocos e segundos.

const PASSO := 1.0 / 60.0
const VEL := 6.0
const PISOS: Array[Vector3] = [Vector3(-6, 8, 0), Vector3(11, 17, 0), Vector3(20.5, 30, 0), Vector3(-6, -2, 2)] # de x, até x, altura
const CHAVE := Vector2(-4, 2) # fica para trás e no alto
const RAIO := 14.0
const PORTA := 28.0
const CICLO := 2.1

var x := 0.0
var y := 0.0
var vy := 0.0
var chao := true
var com_chave := false
var vivo := true
var t := 0.0

func acoes() -> Array[StringName]: # o botão que está segurado; a entrada do jogo devolve um destes
	return [&"nada", &"direita", &"esquerda", &"pula", &"pula-direita", &"pula-esquerda"]

func passo(acao: StringName) -> void:
	t += PASSO
	x = maxf(-6.0, x + (int(acao.ends_with("direita")) - int(acao.ends_with("esquerda"))) * VEL * PASSO)
	if not com_chave:
		x = minf(x, PORTA)
	if chao and acao.begins_with("pula"):
		vy = 14.0
	var antes := y
	vy -= 40.0 * PASSO
	y += vy * PASSO
	chao = false
	for p in PISOS:
		if x > p.x and x < p.y and antes >= p.z and y <= p.z:
			y = p.z
			vy = 0.0
			chao = true
	if Vector2(x, y).distance_to(CHAVE) < 0.8:
		com_chave = true
	if absf(x - RAIO) < 0.5 and fmod(t, CICLO) < 1.3: # aceso 1,3 s a cada 2,1 s
		vivo = false

func fim() -> StringName:
	return &"derrota" if not vivo or y < -5.0 else &"vitoria" if x > PORTA else &""

## Quantos passos faltam, correndo e sem obstáculo. Precisa diminuir no caminho certo: primeiro a chave, depois a porta.
func falta() -> float:
	return (PORTA - x if com_chave else absf(x - CHAVE.x) + PORTA - CHAVE.x) / VEL / PASSO

## Igual para duas situações que dão na mesma. Uma jogada de 8 passos anda 0,8 bloco e 0,13 s: arredonde a posição para até dois terços disso, e o relógio para um pouco menos que a jogada.
func chave() -> Array:
	return [roundi(x * 2.0), roundi(y * 2.0), signi(int(vy)), chao, com_chave, int(fmod(t, CICLO) * 8.0)]

func copiar() -> RefCounted:
	var c: RefCounted = get_script().new()
	for p in get_property_list():
		if p.usage & PROPERTY_USAGE_SCRIPT_VARIABLE: # toda variável deste arquivo
			var v: Variant = get(p.name)
			if v is RandomNumberGenerator:
				c.get(p.name).state = v.state # o sorteio volta no tempo junto
			else: # lista e dicionário divididos com o original fariam a busca mexer na partida de verdade
				c.set(p.name, v.duplicate(true) if v is Array or v is Dictionary else v)
	return c
# fim: regras
