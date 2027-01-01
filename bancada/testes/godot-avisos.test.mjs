// Todo GDScript que as skills mandam copiar cabe no mesmo projeto e compila sem erro, sem aviso do editor e sem nome inventado.
// Quem confere é demo/conferir.gd, a ferramenta que godot-workflow manda o leitor usar: uma importação e uma abertura do Godot para a biblioteca inteira.
// Uso: GODOT=/caminho/godot node --test bancada/testes/godot-avisos.test.mjs
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { faixasDosTrechos, listarSkills, rodar, pastaTemporaria, apagarPasta } from '../comum.mjs';

const GODOT = process.env.GODOT ?? 'godot';
const skills = listarSkills(), pastaDe = (nome) => skills.find((s) => s.nome === nome).dir;
const CONFERIR = join(pastaDe('godot-workflow'), 'demo', 'conferir.gd');
// Como os textos mandam ligar: nome do autoload, arquivo.
const AUTOLOADS = { Telas: 'game-ui/pilha.gd', Mixagem: 'sound-mix/mixagem.gd', Jogo: 'dialogue-quests/jogo.gd', Compras: 'monetization-iap/cola.gd' };
// Blocos sem arquivo de origem que juntam peças da própria Forja: skill, referência, título da seção.
const COLAS = [['game-ui', 'references/godot.md', '## Ligar no projeto'], ['monetization-iap', 'references/godot.md', '## Ligar no autoload']];
// O leitor tem isto e a Forja não: a classe do plugin de cobrança e a carta do exemplo de teste.
const DE_FORA = { 'plugin/billing_client.gd': 'class_name BillingClient\nextends Node\n', 'jogo/carta.gd': 'class_name Carta\nextends Node\nfunc jogar() -> int:\n\treturn 3\n' };
// O teste do teste: cada linha precisa aparecer no relatório, e nada mais deste arquivo.
const RUIM = `extends Node
var livre := {}
func f(corpo: CharacterBody3D, evento: InputEvent, qualquer) -> void:
	corpo.pular_alto()
	corpo.pressa_maxima = 3
	qualquer.voar_longe()
	print(5 / 2)
	if evento is InputEventKey and evento.pressed: # certo: existe em quem herda
		livre.vida = 3
		print(livre.vida, qualquer.vida)
		qualquer.f(corpo, evento, livre.get("x"))
`, NO_RUIM = { 4: 'pular_alto', 5: 'pressa_maxima', 6: 'voar_longe', 7: 'Integer division' };

const IMAGEM = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8"/></svg>';

const publicados = {}; // caminho no projeto: faixas de linhas que o texto publica (nenhuma, em teste que não publica nada), ou null para o arquivo inteiro
let proj, linhas = [], texto = '';

const godot = (...args) => rodar(GODOT, ['--headless', ...args], 400000, { env: { ...process.env, XDG_DATA_HOME: join(proj, '.dados'), XDG_CONFIG_HOME: join(proj, '.dados'), XDG_CACHE_HOME: join(proj, '.dados') } });
function gravar(caminho, conteudo, faixas = null) {
  mkdirSync(dirname(join(proj, caminho)), { recursive: true });
  writeFileSync(join(proj, caminho), conteudo);
  if (caminho.endsWith('.gd')) publicados[caminho] = faixas;
}

before(async () => {
  proj = pastaTemporaria('forja-avisos-');
  for (const s of skills) {
    const demo = join(s.dir, 'demo');
    if (!existsSync(demo)) continue;
    const arquivos = readdirSync(demo, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.gd') && basename(f) !== 'api.gd' && !f.startsWith('godot-csharp/')); // o de C# usa classes de C#
    const ler = (f) => readFileSync(join(demo, f), 'utf8'), classe = (f) => arquivos.includes(f) && /^class_name (\w+)/m.exec(ler(f))?.[1];
    for (const f of arquivos) {
      const codigo = ler(f), faixas = /^teste/.test(basename(f)) ? Object.values(faixasDosTrechos(codigo)).flat() : null;
      gravar(`${s.nome}/${f}`, codigo.split('\n')
        .map((l) => { const m = /^const (\w+) :?= preload\("res:\/\/demo\/(.+?)"\)/.exec(l); return m && classe(m[2]) === m[1] ? '' : l; }) // só a bancada precisa: no projeto importado, o class_name basta, e o texto manda apagar
        .join('\n').replaceAll('res://demo/', `res://${s.nome}/`), faixas);
    }
  }
  for (const [skill, md, titulo] of COLAS) {
    const secao = readFileSync(join(pastaDe(skill), md), 'utf8').split(`\n${titulo}`)[1];
    gravar(`${skill}/cola.gd`, /```gdscript\n([\s\S]*?)\n```/.exec(secao)[1].replaceAll('res://loja/', 'res://monetization-iap/') + '\n');
  }
  for (const [f, codigo] of Object.entries({ ...DE_FORA, 'ruim.gd': RUIM })) gravar(f, codigo);
  writeFileSync(join(proj, 'project.godot'), `config_version=5\n[application]\nconfig/name="tudo"\nrun/main_scene="res://principal.tscn"\nconfig/features=PackedStringArray("4.8")\n[autoload]\n${Object.entries(AUTOLOADS).map(([n, f]) => `${n}="*res://${f}"`).join('\n')}\n`);
  // Para o teste do pacote: imagens, textos e testes espalhados como em um projeto de verdade.
  for (const [f, conteudo] of Object.entries({ 'captura.svg': IMAGEM, 'capturas/1.svg': IMAGEM, 'docs/2.svg': IMAGEM, 'docs/.gdignore': '', 'LEIAME.md': '# oi\n', 'falas.txt': 'oi\n', 'mapa.bloco': 'x\n', 'dados.json': '{}\n',
    'principal.tscn': '[gd_scene format=3]\n\n[node name="A" type="Node"]\n', 'testes/cofre.gd': 'extends Node\n', 'export_presets.cfg': readFileSync(join(pastaDe('godot-workflow'), 'demo', 'export_presets.cfg'), 'utf8') })) gravar(f, conteudo);
  await godot('--import', '--path', proj);
  ({ texto } = await godot('--quit-after', '600', '--path', proj, '--script', CONFERIR));
  linhas = texto.split('\n').flatMap((l) => { const m = /^res:\/\/(.+?\.gd):(\d+): (.*)/.exec(l); return m ? [{ arquivo: m[1], linha: +m[2], motivo: m[3] }] : []; });
});
after(() => apagarPasta(proj));

test('conferir.gd acusa o aviso e o nome inventado, e aceita Dictionary e InputEvent', () => {
  const vistas = linhas.filter((l) => l.arquivo === 'ruim.gd');
  for (const [n, motivo] of Object.entries(NO_RUIM)) assert.ok(vistas.some((l) => l.linha === +n && l.motivo.includes(motivo)), `linha ${n} de ruim.gd não foi acusada por ${motivo}:\n${texto.slice(-3000)}`);
  assert.deepEqual(vistas.filter((l) => !NO_RUIM[l.linha]), []);
});

test('todo GDScript publicado compila junto, sem erro nem aviso', () => {
  assert.ok(Object.keys(publicados).length > 90, `só ${Object.keys(publicados).length} arquivos: a busca nas skills quebrou`);
  assert.match(texto, new RegExp(`em ${Object.keys(publicados).length} scripts`), texto.slice(-3000)); // leu todos e chegou ao fim
  const daqui = linhas.filter((l) => l.arquivo !== 'ruim.gd' && (publicados[l.arquivo] === null
    || (publicados[l.arquivo].some(([a, b]) => l.linha >= a && l.linha <= b) && !l.motivo.includes('shadowing')))); // o nome repetido está no resto do teste, que ninguém copia
  assert.deepEqual(daqui.map((l) => `${l.arquivo}:${l.linha}: ${l.motivo}`), []);
});

test('o pacote exportado leva imagem solta e teste, e o filtro de export_presets.cfg tira o que ele lista', async () => {
  const pacote = join(proj, 'docs', 'jogo.pck'), r = await godot('--path', proj, '--export-pack', 'Web', pacote);
  assert.equal(r.status, 0, r.texto.slice(-2000));
  const dentro = readFileSync(pacote, 'latin1'), tem = (f) => dentro.includes(f); // o .pck guarda os caminhos sem compressão
  for (const f of ['captura.svg.import', 'godot-workflow/rodar.gdc', 'dados.json', 'principal.tscn.remap']) assert.ok(tem(f), `o pacote deixou de levar ${f}`);
  assert.ok(tem('falas.txt'), 'o include_filter não levou o .txt');
  for (const f of ['docs/2.svg', 'LEIAME.md', 'mapa.bloco']) assert.ok(!tem(f), `o pacote passou a levar ${f}`);
  for (const f of ['testes/cofre.gdc', 'capturas/1.svg']) assert.ok(!tem(f), `o exclude_filter deixou passar ${f}`);
});
