// A bancada de C++ reprova o que promete reprovar? Precisa do clang++.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { RAIZ, rodar, pastaTemporaria, apagarPasta } from '../comum.mjs';

const PASTA = 'plugins/forja-gameplay/skills/character-controller/demo/unreal';
async function estragar(t, trocas, ...skills) {
  const copia = pastaTemporaria('forja-cpp-teste-');
  t.after(() => apagarPasta(copia));
  for (const p of ['plugins', 'bancada']) cpSync(join(RAIZ, p), join(copia, p), { recursive: true, filter: (f) => !/(^|[\\/])(node_modules|saida)$/.test(f) });
  for (const [arquivo, de, para] of trocas) {
    const f = join(copia, arquivo.includes('/') ? arquivo : `${PASTA}/${arquivo}`);
    if (de === null) { writeFileSync(f, para); continue; }
    const texto = readFileSync(f, 'utf8');
    assert.ok(texto.includes(de), `${arquivo} não tem ${de}`);
    writeFileSync(f, texto.replace(de, () => para));
  }
  return (await rodar(process.execPath, [join(copia, 'bancada', 'cpp.mjs'), 'character-controller', ...skills], 300000)).texto;
}

test('C++: nome inventado, variável sombreada e int misturado com float não compilam', async (t) => {
  const r = await estragar(t, [['Personagem.cpp', '    Super::BeginPlay();\n', '    Super::BeginPlay();\n    Movimento->PularBonito(3.f);\n    { const float Dt2 = FMath::Max(0, 1.5f); const int32 bSegurando2 = 0; for (int32 i = 0; i < 2; i++) { const int32 bSegurando2 = i; (void)bSegurando2; } (void)Dt2; (void)bSegurando2; }\n']]);
  assert.match(r, /no member named 'PularBonito' in 'UMovimentoComPulo'/);
  assert.match(r, /no matching function for call to 'Max'/);
  assert.match(r, /declaration shadows a local variable/);
});

test('C++: as regras do UHT e da coleta de lixo reprovam', async (t) => {
  const r = await estragar(t, [
    ['MovimentoComPulo.h', '    GENERATED_BODY()\n', ''],
    ['Personagem.h', '    UPROPERTY() TObjectPtr<UMovimentoComPulo> Movimento;', '    TObjectPtr<UMovimentoComPulo> Movimento;\n    UPROPERTY(ReplicatedUsing = AoMudarVida) float Vida = 100.f;\n    UFUNCTION(Server) void PedirTiro();'],
    ['Personagem.h', '#include "GameFramework/Character.h"\n#include "Personagem.generated.h"\n', '#include "Personagem.generated.h"\n#include "GameFramework/Character.h"\n']]);
  for (const x of [/UMovimentoComPulo: falta GENERATED_BODY\(\)/, /ponteiro para UObject sem UPROPERTY\(\)/, /Vida: replicada sem DOREPLIFETIME/, /AoMudarVida: a função de ReplicatedUsing precisa existir/,
    /não declara GetLifetimeReplicatedProps/, /PedirTiro: RPC precisa dizer Reliable ou Unreliable/, /falta escrever APersonagem::PedirTiro_Implementation/, /o último #include precisa ser "Personagem\.generated\.h"/]) assert.match(r, x);
});

test('C++: assinatura que não foi conferida na documentação reprova', async (t) => {
  const copia = pastaTemporaria('forja-cpp-teste-');
  t.after(() => apagarPasta(copia));
  cpSync(join(RAIZ, 'bancada', 'cpp'), join(copia, 'cpp'), { recursive: true });
  const f = join(copia, 'cpp', 'Assinaturas', 'GameFramework', 'Actor.h');
  writeFileSync(f, readFileSync(f, 'utf8').replace('    bool HasAuthority() const;', '    bool HasAuthority() const;\n    bool TemAutoridadeTotal() const;'));
  const r = await rodar('python3', [join(copia, 'cpp', 'conferir_api.py')], 120000);
  assert.equal(r.status, 1);
  assert.match(r.texto, /AActor::TemAutoridadeTotal: assinatura sem conferência/);
});
