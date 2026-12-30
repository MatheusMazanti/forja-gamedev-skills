# Gravar e medir o jogo inteiro

**Prova:** executado no Godot 4.8 (`demo/teste.gd`) e no Chromium (`demo/demo.js`): os dois gravam um tom conhecido e conferem o volume dele na gravação. A conta de LUFS é do autoteste de `scripts/volume.py`.

## Gravar no Godot

Ligue este nó como autoload enquanto desenvolve, abaixo de `Mixagem` na lista, para ele entrar no Master depois do limitador. F9 começa e F9 termina:

```gdscript demo/gravador.gd#gravador
extends Node
## Ferramenta de desenvolvimento: F9 começa e F9 termina de gravar o que o jogador ouve, para medir com volume.py --jogo.

const ARQUIVO := "user://partida.wav"
var fita := AudioEffectRecord.new()

func _ready() -> void:
	AudioServer.add_bus_effect(0, fita) # no fim da fila do Master: depois do limitador

func _unhandled_key_input(evento: InputEvent) -> void:
	if evento.is_pressed() and not evento.is_echo() and (evento as InputEventKey).keycode == KEY_F9:
		alternar()

func alternar() -> void:
	if fita.is_recording_active():
		fita.set_recording_active(false)
		fita.get_recording().save_to_wav(ARQUIVO)
		print("gravado em ", ProjectSettings.globalize_path(ARQUIVO))
	else:
		fita.set_recording_active(true)
```

O terminal mostra o caminho do WAV. O volume do barramento Master não entra na gravação: deixe-o em 0 dB.

## Gravar no navegador

Crie com `const gravador = criarGravador(ctx, mix.fim)`. Em uma tecla, `gravador.comecar()`; em outra, `baixar(await gravador.parar())`:

```js demo/mixagem.js#gravador
/** Ferramenta de desenvolvimento: grava o que o jogador ouve, para medir com volume.py --jogo. fim: a saída da mixagem, mix.fim. */
export function criarGravador(ctx, fim) {
  const fita = new MediaStreamAudioDestinationNode(ctx), gravador = new MediaRecorder(fita.stream), partes = [];
  fim.connect(fita);
  gravador.ondataavailable = (e) => partes.push(e.data);
  return {
    comecar() { partes.length = 0; gravador.start(); },
    parar: () => new Promise((pronto) => { gravador.onstop = () => pronto(new Blob(partes, { type: gravador.mimeType })); gravador.stop(); }),
  };
}
/** Salva a gravação na pasta de downloads. */
export function baixar(gravacao, nome = 'partida.webm') {
  Object.assign(document.createElement('a'), { href: URL.createObjectURL(gravacao), download: nome }).click();
}
```

O arquivo sai em WebM, e `volume.py` precisa do `ffmpeg` instalado para ler.

## Medir

```bash
python3 scripts/volume.py --jogo partida.wav --alvo -18                                    # LUFS, pico e quanto subir ou baixar
ffmpeg -nostats -i partida.wav -af ebur128=peak=true:framelog=quiet -f null -   # a mesma medida, com o pico real entre as amostras
```

- O script segue a ITU-R BS.1770: um filtro que pesa o ouvido, blocos de 400 ms e duas portas, que tiram da média o silêncio e o que está 10 dB abaixo do resto. As constantes do filtro vieram do [f_ebur128.c do FFmpeg 6.1](https://github.com/FFmpeg/FFmpeg/blob/n6.1.1/libavfilter/f_ebur128.c), aberto em 30/12/2026. O autoteste compara os dois em ruído estéreo, com folga de 0,1.
- Leva uns 2 s por minuto de gravação estéreo. Acima de meia hora, use o `ffmpeg`.
- **Não meça efeito curto em LUFS.** O bloco é de 400 ms, e um tiro de 100 ms quase some. Para comparar arquivos, use o modo normal do script.
- **Uma cena só não é o jogo.** A luta do chefe pode sair 10 dB acima da média, e está certo. O número é da partida inteira.

## De onde vêm os alvos

- **Console −24, portátil −18, com ±2, pico até −1 dB e pelo menos 30 minutos de gravação:** é o que a área atribui à recomendação ASWG-R001, da Sony. Não abri o documento.
- **Celular −16:** aparece em guias de mixagem para celular, que discordam do −18. Não abri nenhum.
- **Computador e navegador −18:** ponto de partida desta skill. Fica entre o console e a música dos serviços de streaming, que sai mais alta.
- **−26 sem o ajuste final:** medido em 30/12/2026, com a música e seis efeitos de `gerar_som.py`, os grupos do `SKILL.md` e um efeito a cada 0,7 s, em estéreo. Com um efeito a cada 0,35 s dá −24, e a cada 1,5 s, −28.

## O limitador

No teste do Godot, com um tom a −2 dB e mais 8 dB de ganho: por `volume_do_jogo`, o pico para em −0,3 dB; pelo volume do Master, passa 5 dB do máximo e distorce. O limitador segura pancada solta. Trabalhando o tempo todo, ele achata o som e cansa.
