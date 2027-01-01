// Joga no Chromium, com teclado e dois dedos de verdade, o ponto de partida web de game-architecture (assets/web-2d).
// Precisa de npm install na bancada e do Chromium do Playwright.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BANCADA, listarSkills, rodar, emParalelo, pastaTemporaria, apagarPasta } from '../comum.mjs';

const MODELO = join(listarSkills().find((s) => s.nome === 'game-architecture').dir, 'assets', 'web-2d');
let raiz, n = 0;
/** Copia o modelo, estraga se pedirem e roda testes/navegador.mjs. */
function jogar(arquivo, de, para) {
  const dir = join(raiz, `m${n++}`);
  cpSync(MODELO, dir, { recursive: true });
  symlinkSync(join(BANCADA, 'node_modules'), join(dir, 'node_modules'), 'junction');
  if (arquivo) {
    const f = join(dir, arquivo), texto = readFileSync(f, 'utf8');
    assert.equal(texto.split(de).length, 2, `o trecho a estragar aparece uma vez em ${arquivo}: ${de}`);
    writeFileSync(f, texto.replace(de, () => para));
  }
  return rodar(process.execPath, ['testes/navegador.mjs'], 360000, { cwd: dir });
}
before(() => { raiz = pastaTemporaria('forja-web-2d-'); });
after(() => apagarPasta(raiz));

test('o ponto de partida passa em testes/navegador.mjs', async () => {
  const r = await jogar();
  assert.equal(r.status, 0, r.texto);
  assert.equal((r.texto.match(/^ok /gm) ?? []).length, 24, r.texto);
});

// O teste do teste: cada estrago reprova pelo caso certo.
const ESTRAGOS = [
  ['src/telas.js', 'const ESPERA = 700;', 'const ESPERA = 0;', 'o botão martelado na hora da derrota'],
  ['src/telas.js', ' this.desde = performance.now();', '', 'o botão martelado na hora da derrota'],
  ['src/jogo.js', 'p.espera = h.recarga; ', '', 'um toque no espaço dá um pique'],
  ['src/telas.js', "if (target.closest('[data-acao=\"pausar\"]')) acoes.pausar();", '', 'o botão de pausa funciona com o outro dedo'],
  ['src/telas.js', '&& (self === top || navigator.userActivation?.hasBeenActive)', '', 'abre no quadro de outro site'],
  ['src/telas.js', "this.botao?.click();", '0;', 'Enter começa, mesmo depois de um clique no cenário'],
  ['src/tela.js', "touchAction: 'none'", "touchAction: 'auto'", 'arrastar no lado esquerdo anda'],
  ['src/principal.js', "for (const gesto of ['pointerup', 'keydown'])", "for (const gesto of ['keydown'])", 'o primeiro toque solta o som'],
  ['src/principal.js', "for (const gesto of ['pointerup', 'keydown'])", "for (const gesto of ['pointerdown', 'keydown'])", 'o primeiro toque solta o som'], // no toque, pointerdown não vale como gesto
  ['src/principal.js', "addEventListener('blur', pausar);", '', 'perder o foco pausa'],
  ['src/guarda.js', 'try { texto = this.caixa().getItem(chave); } catch { return { estado: \'bloqueado\' }; }', 'texto = this.caixa().getItem(chave);', 'abre no quadro de outro site'],
  ['src/principal.js', "addEventListener('error', ", '(() => 0)(', 'erro no meio do jogo aparece na tela'],
  ['index.html', 'onerror="', 'data-x="', 'aberto com dois cliques'],
];
test('o teste do ponto de partida reprova quando alguém desfaz cada cuidado', async () => {
  const saidas = await emParalelo(ESTRAGOS, 3, ([arquivo, de, para]) => jogar(arquivo, de, para));
  saidas.forEach((r, i) => assert.ok(r.status !== 0 && r.texto.split('\n').some((l) => l.startsWith('FALHOU') && l.includes(ESTRAGOS[i][3])), `estragar ${ESTRAGOS[i][0]} (${ESTRAGOS[i][1].slice(0, 50)}) não reprovou "${ESTRAGOS[i][3]}":\n${r.texto}`));
});
