// A bancada de C# reprova o que promete reprovar? Precisa do SDK do .NET.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, rodar, pastaTemporaria, apagarPasta } from '../comum.mjs';

test('C#: API obsoleta, nome inventado e função de .NET novo demais não compilam', async (t) => {
  const copia = pastaTemporaria('forja-csharp-teste-');
  t.after(() => apagarPasta(copia));
  for (const p of ['plugins', 'bancada']) cpSync(join(RAIZ, p), join(copia, p), { recursive: true, filter: (f) => !/(^|[\\/])(node_modules|saida)$/.test(f) });
  const f = join(copia, 'plugins/forja-gameplay/skills/character-controller/demo/unity/Personagem2D.cs'), texto = readFileSync(f, 'utf8');
  const ruim = texto.replace('void Awake()\n    {', `void Awake()\n    {
        corpo.velocity = Vector2.zero;
        corpo.PularBonito(3f);
        System.Console.WriteLine(System.Random.Shared);`);
  assert.notEqual(ruim, texto);
  writeFileSync(f, ruim);
  const r = await rodar(process.execPath, [join(copia, 'bancada', 'csharp.mjs'), 'character-controller'], 300000);
  assert.equal(r.status, 1, r.texto);
  assert.match(r.texto, /CS0618: 'Rigidbody2D\.velocity' is obsolete/);
  assert.match(r.texto, /CS1061: 'Rigidbody2D' does not contain a definition for 'PularBonito'/);
  assert.match(r.texto, /CS0117: 'Random' does not contain a definition for 'Shared'/);
});

test('C#: duas skills com uma classe de mesmo nome reprovam, porque a pessoa usa as duas no mesmo jogo', async (t) => {
  const copia = pastaTemporaria('forja-csharp-teste-');
  t.after(() => apagarPasta(copia));
  for (const p of ['plugins', 'bancada']) cpSync(join(RAIZ, p), join(copia, p), { recursive: true, filter: (f) => !/(^|[\\/])(node_modules|saida)$/.test(f) });
  writeFileSync(join(copia, 'plugins/forja-gameplay/skills/game-feel/demo/unity/Repetida.cs'), 'public class Personagem2D { }\n');
  const r = await rodar(process.execPath, [join(copia, 'bancada', 'csharp.mjs'), 'character-controller', 'game-feel'], 300000);
  assert.equal(r.status, 1, r.texto);
  assert.match(r.texto, /OK {4}character-controller[\s\S]*FALHA todas juntas[\s\S]*CS0101[\s\S]*Personagem2D/);
});
