#!/usr/bin/env node
// Prova o C++ das skills sem a Unreal: um mini-UHT lê as macros, o clang compila tudo contra assinaturas mínimas e os testes da lógica rodam.
//   demo/unreal/*.h, *.cpp       o código publicado em references/unreal.md: lógica pura e classes de jogo
//   demo/unreal/*Testes.cpp      testes da lógica no formato de automação da engine: servem também no Session Frontend
// Reprova quando o código não compila em C++20, sombreia variável (a Unreal trata como erro), usa nome que não existe nas assinaturas ou API obsoleta,
// quebra uma regra do UHT ou um teste falha. O que isto NÃO prova: como o código se comporta no editor.
// Compila também tudo em um arquivo só, porque a Unreal junta os .cpp de um módulo (unity build): nome igual em dois arquivos quebra, mesmo em namespace anônimo.
// Com mais de uma skill, faz isso com todas juntas: duas classes, ou dois arquivos, com o mesmo nome quebrariam o jogo de quem usa as duas.
// Uso: node bancada/cpp.mjs <skill>... | --todas  [--mutante [--parte 1/2]]      precisa do clang++ 16 ou mais novo
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { BANCADA, lerArgs, selecionar, parteDe, emParalelo, rodar, pastaTemporaria, apagarPasta } from './comum.mjs';
import { modoMutante } from './mutacao.mjs';

const clang = process.env.CLANG ?? 'clang++';
if (spawnSync(clang, ['--version']).status !== 0) { console.error('clang++ não encontrado. No Ubuntu: apt install clang. Ou defina CLANG=/caminho/clang++.'); process.exit(2); }
const { nomes, op } = lerArgs(process.argv.slice(2), ['parte'], ['todas', 'mutante']);
const pasta = (s) => join(s.dir, 'demo', 'unreal'), arquivos = (s, re) => readdirSync(pasta(s)).filter((f) => re.test(f)).sort(), testes = (s) => arquivos(s, /Testes\.cpp$/);
const alvo = selecionar(nomes, op, (s) => existsSync(pasta(s)));
if (op.mutante) process.exit(await modoMutante('unreal', parteDe(alvo, op.parte), (s) => testes(s).map((f) => `demo/unreal/${f}`)));

const ASSINATURAS = join(BANCADA, 'cpp', 'Assinaturas');
const OPCOES = ['-std=c++20', '-Wall', '-Wextra', '-Wshadow', '-Werror', '-Wno-unused-parameter', '-Wno-unused-private-field', '-Wno-undefined-inline', '-Wno-undefined-internal', '-Wno-inconsistent-missing-override', '-isystem', ASSINATURAS];
const linhaDe = (texto, i) => texto.slice(0, i).split('\n').length;
const semComentario = (t) => t.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m) => m.replace(/[^\n]/g, ' '));

/** Lê um cabeçalho como o UHT: devolve o .generated.h e os erros que o UHT ou a coleta de lixo dariam. */
function uht(nome, original, cpps) {
  const texto = semComentario(original), erros = [], id = `FID_${nome.replace(/\W/g, '_')}`, corpo = [];
  const erro = (i, m) => erros.push(`${nome}:${linhaDe(texto, i)}: ${m}`);
  const refletido = /\b(UCLASS|USTRUCT|UINTERFACE|UENUM)\s*\(/.test(texto), incluidos = [...texto.matchAll(/^\s*#include\s+"([^"]+)"/gm)];
  const base = nome.replace(/\.h$/, '');
  if (refletido && incluidos.at(-1)?.[1] !== `${base}.generated.h`) erros.push(`${nome}: o último #include precisa ser "${base}.generated.h"`);
  if (!refletido && incluidos.some((m) => m[1].endsWith('.generated.h'))) erros.push(`${nome}: inclui .generated.h sem ter UCLASS, USTRUCT ou UENUM: o UHT não cria esse arquivo`);
  for (const m of texto.matchAll(/\b(UCLASS|USTRUCT|UINTERFACE)\s*\((?:[^()]|\([^()]*\))*\)\s*(?:class|struct)\s+(?:\w+_API\s+)?(\w+)(?:\s+final)?\s*(?::\s*public\s+(\w+)[^{]*)?\{/g)) {
    const [, macro, classe, mae] = m, abre = m.index + m[0].length - 1;
    let fundo = 0, fim = abre;
    for (; fim < texto.length; fim++) { if (texto[fim] === '{') fundo++; if (texto[fim] === '}' && --fundo === 0) break; }
    const dentro = texto.slice(abre, fim), g = dentro.search(/\bGENERATED_BODY\s*\(\s*\)/);
    if (g < 0) { erro(m.index, `${classe}: falta GENERATED_BODY()`); continue; }
    const letra = macro === 'USTRUCT' ? 'F' : macro === 'UINTERFACE' ? 'U' : /^A/.test(mae ?? '') ? 'A' : 'U';
    if (!classe.startsWith(letra)) erro(m.index, `${classe}: nome precisa começar por ${letra}`);
    if (macro !== 'USTRUCT' && !mae) erro(m.index, `${classe}: UCLASS sem classe mãe`);
    const gerado = [];
    for (const f of dentro.matchAll(/\bUFUNCTION\s*\(((?:[^()]|\([^()]*\))*)\)\s*((?:virtual\s+|static\s+)?)([\w:<>*&\s]+?)\s*\b(\w+)\s*\(([^;{]*)\)\s*(const)?/g)) {
      const [, marcas, , volta, funcao, params, constante] = f, rpc = /\b(Server|Client|NetMulticast)\b/.exec(marcas);
      if (rpc && !/\b(Reliable|Unreliable)\b/.test(marcas)) erro(abre + f.index, `${funcao}: RPC precisa dizer Reliable ou Unreliable`);
      if (rpc && volta.trim() !== 'void') erro(abre + f.index, `${funcao}: RPC não devolve valor`);
      if (rpc || /\bBlueprintNativeEvent\b/.test(marcas)) gerado.push(`virtual ${volta.trim()} ${funcao}_Implementation(${params})${constante ? ' const' : ''};`);
      if (rpc && /\bWithValidation\b/.test(marcas)) gerado.push(`virtual bool ${funcao}_Validate(${params});`);
      if (rpc && !cpps.some((c) => c.includes(`${classe}::${funcao}_Implementation`))) erro(abre + f.index, `${funcao}: falta escrever ${classe}::${funcao}_Implementation no .cpp`);
    }
    const replicadas = [...dentro.matchAll(/\bUPROPERTY\s*\(((?:[^()]|\([^()]*\))*)\)\s*([^;={]+?)\s*\b(\w+)\s*(?:=[^;]*|\{[^;]*\})?;/g)].filter((p) => /\bReplicated(Using)?\b/.test(p[1]));
    if (replicadas.length && !/GetLifetimeReplicatedProps\s*\(/.test(dentro)) erro(m.index, `${classe}: tem variável replicada e não declara GetLifetimeReplicatedProps`);
    for (const p of replicadas) {
      if (!cpps.some((c) => new RegExp(`DOREPLIFETIME\\w*\\s*\\(\\s*${classe}\\s*,\\s*${p[3]}\\b`).test(c))) erro(abre + p.index, `${p[3]}: replicada sem DOREPLIFETIME(${classe}, ${p[3]}) no .cpp: nunca chega aos clientes`);
      const rep = /ReplicatedUsing\s*=\s*(\w+)/.exec(p[1]);
      if (rep && !new RegExp(`UFUNCTION\\s*\\([^)]*\\)\\s*(?:virtual\\s+)?void\\s+${rep[1]}\\s*\\(`).test(dentro)) erro(abre + p.index, `${rep[1]}: a função de ReplicatedUsing precisa existir e ter UFUNCTION()`);
    }
    if (macro !== 'USTRUCT') { // membro que aponta para UObject sem UPROPERTY some na coleta de lixo
      let raso = 0; const linhas = dentro.slice(1).split('\n');
      linhas.forEach((l, k) => {
        if (raso === 0 && /^\s*(?:const\s+)?(?:TObjectPtr\s*<|[UA][A-Z]\w+\s*\*)[^()]*;/.test(l) && !/UPROPERTY/.test(l) && !/UPROPERTY\s*\((?:[^()]|\([^()]*\))*\)\s*$/.test(linhas[k - 1] ?? '')) erros.push(`${nome}:${linhaDe(texto, abre) + k}: ponteiro para UObject sem UPROPERTY(): some na coleta de lixo (ou use TWeakObjectPtr)`);
        raso += (l.match(/\{/g) ?? []).length - (l.match(/\}/g) ?? []).length;
      });
    }
    const linha = linhaDe(texto, abre + g);
    corpo.push(`#undef ${id}_${linha}_GENERATED_BODY`, `#define ${id}_${linha}_GENERATED_BODY public: ${mae ? `using Super = ${mae};` : ''} using ThisClass = ${classe}; ${macro === 'USTRUCT' ? 'static UScriptStruct* StaticStruct(); ' : 'static UClass* StaticClass(); '}${gerado.join(' ')} ${macro === 'USTRUCT' ? 'public:' : 'private:'}`);
  }
  return { gerado: ['#pragma once', 'class UScriptStruct;', '#undef CURRENT_FILE_ID', `#define CURRENT_FILE_ID ${id}`, ...corpo, ''].join('\n'), erros };
}

const obra = pastaTemporaria('forja-cpp-');
const vistos = new Map(), repetidas = [];
const res = await emParalelo(alvo, 4, async (s) => {
  const dir = pasta(s), sai = join(obra, s.nome), problemas = [];
  mkdirSync(sai);
  const cpps = arquivos(s, /\.cpp$/), textos = cpps.map((f) => semComentario(readFileSync(join(dir, f), 'utf8')));
  for (const h of arquivos(s, /\.h$/)) {
    const texto = readFileSync(join(dir, h), 'utf8'), r = uht(h, texto, textos);
    writeFileSync(join(sai, h.replace(/\.h$/, '.generated.h')), r.gerado);
    problemas.push(...r.erros);
    for (const [, c] of semComentario(texto).matchAll(/^\s*(?:class|struct|enum class)\s+(?:\w+_API\s+)?(\w+)(?:\s+final)?\s*[:{]/gm)) { if (vistos.has(c)) repetidas.push(`${c}: em ${vistos.get(c)} e em ${s.nome}`); vistos.set(c, s.nome); }
  }
  let quantos = 0;
  const compilar = async (origem, f) => {
    const o = join(sai, `${f}.o`), r = await rodar(clang, [...OPCOES, '-I', dir, '-I', sai, '-c', origem, '-o', o], 120000);
    if (r.status !== 0) problemas.push(...r.texto.split('\n').filter((l) => /error:/.test(l)).slice(0, 12));
    return o;
  };
  const objetos = [];
  for (const f of cpps) objetos.push(await compilar(join(dir, f), f));
  for (const h of arquivos(s, /\.h$/)) { const f = join(sai, `so-${h}.cpp`); writeFileSync(f, `#include "${h}"\n`); await compilar(f, `so-${h}`); } // cada cabeçalho compila sozinho
  for (const f of arquivos(s, /\.(h|cpp)$/)) { if (vistos.has(f)) repetidas.push(`${f}: arquivo em ${vistos.get(f)} e em ${s.nome}`); vistos.set(f, s.nome); }
  const junto = join(sai, 'junto.cpp');
  writeFileSync(junto, cpps.map((f) => `#include "${f}"\n`).join(''));
  if (!problemas.length) { await compilar(junto, 'junto.cpp'); if (problemas.length) problemas.unshift('os .cpp desta skill não compilam juntos, como a Unreal faz no unity build:'); }
  if (!testes(s).length) problemas.push('sem arquivo *Testes.cpp: a lógica não foi testada');
  if (!problemas.length) {
    objetos.push(await compilar(join(ASSINATURAS, 'Principal.cpp'), 'Principal.cpp'));
    const exe = join(sai, 'testes');
    // As classes de jogo não têm corpo: o que falta fica sem endereço, e só a lógica é chamada pelos testes.
    const l = await rodar(clang, [...objetos, '-no-pie', '-Wl,--unresolved-symbols=ignore-all', '-Wl,--no-warnings', '-o', exe], 120000);
    if (l.status !== 0) problemas.push(...l.texto.trim().split('\n').slice(-8));
    else {
      const r = await rodar(exe, [], 120000);
      quantos = Number(/(\d+) testes, 0 com falha/.exec(r.texto)?.[1] ?? 0);
      if (r.status !== 0 || !quantos) problemas.push(...r.texto.trim().split('\n').slice(0, 60), ...(r.status !== 0 && !/FALHOU/.test(r.texto) ? ['o teste caiu: chamou uma função da engine, que aqui não tem corpo?'] : []));
    }
  }
  const unicos = [...new Set(problemas)];
  console.log(`${unicos.length ? 'FALHA' : 'OK   '} ${s.nome}${unicos.length ? unicos.slice(0, 60).map((l) => `\n        ${l}`).join('') : `: compila, e ${quantos} teste(s) de lógica passam`}`);
  return !unicos.length;
});
if (alvo.length > 1 && !repetidas.length && res.every(Boolean)) {
  const tudo = join(obra, 'tudo.cpp');
  writeFileSync(tudo, alvo.flatMap((s) => arquivos(s, /\.cpp$/).map((f) => `#include "${join(pasta(s), f)}"\n`)).join(''));
  const r = await rodar(clang, [...OPCOES, ...alvo.flatMap((s) => ['-I', pasta(s), '-I', join(obra, s.nome)]), '-fsyntax-only', tudo], 180000);
  const ruins = [...new Set(r.texto.split('\n').filter((l) => /error:/.test(l)))];
  console.log(r.status === 0 ? 'OK    todas juntas no mesmo módulo' : `FALHA todas juntas no mesmo módulo\n${ruins.slice(0, 20).map((l) => `        ${l}`).join('\n')}`);
  res.push(r.status === 0);
}
apagarPasta(obra);
if (repetidas.length) { console.log(`FALHA nomes repetidos entre skills\n${repetidas.map((l) => `        ${l}`).join('\n')}`); res.push(false); }
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas}/${res.length} provas de C++ passaram: compila, e a lógica está certa. Nada disto rodou no editor.`);
process.exit(falhas ? 1 : 0);
