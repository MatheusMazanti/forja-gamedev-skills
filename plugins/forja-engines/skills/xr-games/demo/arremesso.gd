# trecho: arremesso
class_name ArremessoXR
extends RefCounted
## A velocidade do que a mão larga. Guarde o centro de massa do OBJETO, no espaço do XROrigin3D: teleporte e giro não entram na conta.

var memoria := 0.12  ## s de amostras guardadas
var janela := 0.04   ## s do trecho em que a velocidade é medida
var cego := 0.2      ## s que a memória ainda vale depois de perder a mão de vista
var _t: Array[float] = []
var _p: Array[Vector3] = []
var _q: Array[Quaternion] = []


func esquecer() -> void:
	_t.clear(); _p.clear(); _q.clear()


## Uma vez por quadro, com o objeto na mão. t em segundos.
func guardar(t: float, p: Vector3, base: Basis) -> void:
	_t.push_back(t); _p.push_back(p); _q.push_back(base.get_rotation_quaternion())
	while t - _t[0] > memoria:
		_t.pop_front(); _p.pop_front(); _q.pop_front()


## O trecho mais rápido da memória: quando o dedo abre, a mão já está freando. t é o instante de agora: sem ver a mão, a memória para no tempo e vence. Devolve [m/s, rad/s].
func soltar(t: float) -> Array[Vector3]:
	var melhor: Array[Vector3] = [Vector3.ZERO, Vector3.ZERO]
	if _t.is_empty() or t - _t[-1] > cego:
		return melhor
	for i in _t.size():
		var j := i + 1
		while j < _t.size() and _t[j] - _t[i] < janela - 1e-6:
			j += 1
		if j >= _t.size():
			break
		var dt := _t[j] - _t[i]
		var v := (_p[j] - _p[i]) / dt
		if v.length() >= melhor[0].length():
			var d := _q[j] * _q[i].inverse()
			if d.w < 0.0:
				d = -d  # q e -q são a mesma rotação; esta é a do lado curto
			melhor = [v, d.get_axis() * d.get_angle() / dt if d.get_angle() > 1e-5 else Vector3.ZERO]
	return melhor
# fim: arremesso
