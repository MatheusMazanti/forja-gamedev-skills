extends SceneTree

func _initialize() -> void:
	var S := load("res://demo/salvar.gd")
	var c := "user://teste_save.json"
	for x in [c, c + ".bak", c + ".tmp"]:
		if FileAccess.file_exists(x):
			DirAccess.remove_absolute(x)
	var falhas := []
	if not S.ler(c).is_empty(): falhas.append("inventou um save")
	S.gravar(c, {"moedas": 10, "fases": {}})
	S.gravar(c, {"moedas": 20, "fases": {}})
	if int(S.ler(c).get("moedas", 0)) != 20: falhas.append("não leu o último")
	var f := FileAccess.open(c, FileAccess.WRITE) # simula queda de energia no meio da gravação
	f.store_string("{\"soma\": \"abc\", \"conte")
	f.close()
	if int(S.ler(c).get("moedas", 0)) != 10: falhas.append("não recorreu à cópia de segurança")
	S.gravar(c, {"moedas": 30, "fases": {}})
	if int(S.ler(c).get("moedas", 0)) != 30: falhas.append("não se recuperou do arquivo corrompido")
	var velho: Dictionary = S.migrar({"versao": 1, "dados": {"ouro": 7, "passou_fase_1": true}})
	if velho.get("moedas") != 7 or velho.has("ouro") or not velho.fases.has("1"): falhas.append("migração da versão 1 falhou: %s" % velho)
	if not S.migrar({"versao": 99, "dados": {}}).is_empty(): falhas.append("aceitou save do futuro")
	print("OK" if falhas.is_empty() else "FALHOU: %s" % [falhas])
	quit(0 if falhas.is_empty() else 1)
