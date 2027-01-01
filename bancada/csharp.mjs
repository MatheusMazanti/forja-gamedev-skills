#!/usr/bin/env node
// Prova o C# das skills sem a Unity: compila tudo contra assinaturas mínimas e roda os testes da lógica com dotnet test (NUnit).
//   demo/unity/*.cs           o código publicado em references/unity.md: lógica pura e componentes
//   demo/unity/*Testes.cs     testes da lógica; servem também como testes de Edit Mode na Unity
//   demo/unity/*PlayMode.cs   testes de Play Mode: compilam com o NUnit, mas não rodam aqui
// Reprova quando o código não compila em C# 9, usa nome que não existe nas assinaturas, API obsoleta em alguma versão de 6000.0 a 6000.7, ou um teste falha.
// Com mais de uma skill, também compila todas no mesmo projeto: duas classes com o mesmo nome quebrariam o jogo de quem usa as duas.
// O que isto NÃO prova: como o código se comporta no editor. O selo diz "compila e a lógica foi testada; não rodou no editor".
// Skill que oferece um caminho com Cinemachine precisa compilar também sem esses arquivos: o pacote é opcional.
// Uso: node bancada/csharp.mjs <skill>... | --todas  [--mutante [--parte 1/2]]      precisa do SDK do .NET 8 ou mais novo
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, mkdirSync, writeFileSync, cpSync } from 'node:fs';
import { join } from 'node:path';
import { BANCADA, lerArgs, selecionar, parteDe, emParalelo, rodar, pastaTemporaria, apagarPasta } from './comum.mjs';
import { modoMutante } from './mutacao.mjs';

const dotnet = process.env.DOTNET ?? 'dotnet';
if (spawnSync(dotnet, ['--version']).status !== 0) { console.error('SDK do .NET não encontrado. No Ubuntu: apt install dotnet-sdk-8.0. Ou defina DOTNET=/caminho/dotnet.'); process.exit(2); }
const { nomes, op } = lerArgs(process.argv.slice(2), ['parte'], ['todas', 'mutante']);
const pasta = (s) => join(s.dir, 'demo', 'unity'), arquivos = (s) => readdirSync(pasta(s)).filter((f) => f.endsWith('.cs')).sort(), testes = (s) => arquivos(s).filter((f) => f.endsWith('Testes.cs')), comNUnit = (s) => arquivos(s).filter((f) => /(Testes|PlayMode)\.cs$/.test(f));
const alvo = selecionar(nomes, op, (s) => existsSync(pasta(s)));
if (op.mutante) process.exit(await modoMutante('unity', parteDe(alvo, op.parte), (s) => testes(s).map((f) => `demo/unity/${f}`)));

const PADRAO = '<LangVersion>9.0</LangVersion><TreatWarningsAsErrors>true</TreatWarningsAsErrors><NoWarn>$(NoWarn);CS0649;CS0414;CS0169;CS1591;NU1701;NU1900;NU1901;NU1902;NU1903</NoWarn><EnableDefaultCompileItems>false</EnableDefaultCompileItems><DisableImplicitNamespaceImports>true</DisableImplicitNamespaceImports><SatelliteResourceLanguages>en</SatelliteResourceLanguages><InvariantGlobalization>true</InvariantGlobalization>';
const itens = (tag, lista) => lista.map((x) => `<${tag} Include="${x}" />`).join('');
const projeto = (alvoNet, extra, corpo) => `<Project Sdk="Microsoft.NET.Sdk"><PropertyGroup><TargetFramework>${alvoNet}</TargetFramework>${PADRAO}${extra}</PropertyGroup><ItemGroup>${corpo}</ItemGroup></Project>`;

const NUNIT = '<PackageReference Include="NUnit" Version="3.14.0" /><PackageReference Include="NUnit3TestAdapter" Version="4.6.0" /><PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.12.0" />';
const obra = pastaTemporaria('forja-csharp-'), extras = [];
cpSync(join(BANCADA, 'csharp', 'Assinaturas'), join(obra, 'Assinaturas'), { recursive: true, filter: (f) => !/[\\/](bin|obj)$/.test(f) });
for (const s of alvo) {
  const lib = join(obra, s.nome), prova = join(obra, `${s.nome}-testes`);
  mkdirSync(lib); mkdirSync(prova);
  // O código do jogo mira .NET Standard 2.1, que é o perfil padrão da Unity: função mais nova do .NET não compila.
  writeFileSync(join(lib, `${s.nome}.csproj`), projeto('netstandard2.1', '', itens('Compile', arquivos(s).filter((f) => !comNUnit(s).includes(f)).map((f) => join(pasta(s), f))) + itens('ProjectReference', [join(obra, 'Assinaturas', 'Assinaturas.csproj')])));
  writeFileSync(join(prova, `${s.nome}-testes.csproj`), projeto('net8.0', '<IsPackable>false</IsPackable><RollForward>Major</RollForward>', itens('Compile', comNUnit(s).map((f) => join(pasta(s), f))) + itens('ProjectReference', [join(lib, `${s.nome}.csproj`)])
    + NUNIT));
  const semPacote = arquivos(s).filter((f) => !f.includes('Cinemachine') && !readFileSync(join(pasta(s), f), 'utf8').includes('using Unity.Cinemachine'));
  if (semPacote.length < arquivos(s).length) {
    const sem = join(obra, `${s.nome}-sem-cinemachine`, `${s.nome}-sem-cinemachine.csproj`);
    mkdirSync(join(obra, `${s.nome}-sem-cinemachine`)); extras.push(sem);
    writeFileSync(sem, projeto('net8.0', '<IsPackable>false</IsPackable>', itens('Compile', semPacote.map((f) => join(pasta(s), f))) + itens('ProjectReference', [join(obra, 'Assinaturas', 'Assinaturas.csproj')]) + NUNIT));
  }
}
if (alvo.length > 1) {
  mkdirSync(join(obra, 'todas-juntas'));
  writeFileSync(join(obra, 'todas-juntas', 'todas-juntas.csproj'), projeto('netstandard2.1', '', itens('Compile', alvo.flatMap((s) => arquivos(s).filter((f) => !comNUnit(s).includes(f)).map((f) => join(pasta(s), f)))) + itens('ProjectReference', [join(obra, 'Assinaturas', 'Assinaturas.csproj')])));
}
// Um projeto que aponta para todos: o MSBuild compila em paralelo e restaura os pacotes uma vez só.
writeFileSync(join(obra, 'Tudo.proj'), `<Project DefaultTargets="Build"><ItemGroup>${itens('P', [...alvo.map((s) => join(obra, `${s.nome}-testes`, `${s.nome}-testes.csproj`)), ...extras, ...(alvo.length > 1 ? [join(obra, 'todas-juntas', 'todas-juntas.csproj')] : [])])}</ItemGroup>
<Target Name="Restore"><MSBuild Projects="@(P)" Targets="Restore" BuildInParallel="true" /></Target><Target Name="Build"><MSBuild Projects="@(P)" Targets="Build" BuildInParallel="true" ContinueOnError="true" /></Target></Project>`);
const env = { ...process.env, DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1', DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1', DOTNET_CLI_UI_LANGUAGE: 'en', MSBUILDDISABLENODEREUSE: '1',
  UseSharedCompilation: 'false' }; // sem isto, cada rodada deixa um servidor de compilação de 200 MB aberto
const restaurar = await rodar(dotnet, ['msbuild', join(obra, 'Tudo.proj'), '-t:Restore', '-v:q', '-nologo', '-m'], 480000, { env });
const compilar = await rodar(dotnet, ['msbuild', join(obra, 'Tudo.proj'), '-t:Build', '-v:q', '-nologo', '-m'], 300000, { env });
const erros = (restaurar.texto + compilar.texto).split('\n').filter((l) => /error /.test(l)), limpar = (l) => l.trim().replace(/ \[.*\]$/, '');
const doCompilador = [...new Set(erros.filter((l) => !l.includes('todas-juntas.csproj')).map(limpar))], juntas = [...new Set(erros.filter((l) => l.includes('todas-juntas.csproj')).map(limpar))].filter((l) => !doCompilador.includes(l));

const res = await emParalelo(alvo, 3, async (s) => {
  const dll = join(obra, `${s.nome}-testes`, 'bin', 'Debug', 'net8.0', `${s.nome}-testes.dll`), meus = doCompilador.filter((l) => l.includes(`${s.nome}`));
  let problemas = meus, quantos = 0;
  if (!meus.length && !existsSync(dll)) problemas = ['não compilou:', ...(doCompilador.length ? doCompilador : (restaurar.texto + compilar.texto).trim().split('\n').slice(-12))];
  if (!testes(s).length) problemas = [...problemas, 'sem arquivo *Testes.cs: a lógica não foi testada'];
  if (!problemas.length) {
    const r = await rodar(dotnet, ['vstest', dll, '--logger:console;verbosity=normal'], 360000, { env, cwd: obra });
    quantos = Number(/Passed: (\d+)/.exec(r.texto)?.[1] ?? 0);
    if (r.status !== 0 || !quantos) problemas = r.texto.split('\n').filter((l) => l.trim() && !/^\s*(Passed |at |Stack Trace:|Error Message:|\d+\) at |Starting test|A total of|Microsoft|Copyright|VSTest)/.test(l));
  }
  console.log(`${problemas.length ? 'FALHA' : 'OK   '} ${s.nome}${problemas.length ? problemas.slice(0, 120).map((l) => `\n        ${l}`).join('') : `: compila, e ${quantos} teste(s) de lógica passam`}`);
  return !problemas.length;
});
apagarPasta(obra);
if (alvo.length > 1) {
  console.log(juntas.length ? `FALHA todas juntas no mesmo projeto\n${juntas.slice(0, 20).map((l) => `        ${l}`).join('\n')}` : 'OK    todas juntas no mesmo projeto');
  if (juntas.length) res.push(false);
}
const falhas = res.filter((ok) => !ok).length;
console.log(`\n${res.length - falhas}/${res.length} provas de C# passaram: compila, e a lógica está certa. Nada disto rodou no editor.`);
process.exit(falhas ? 1 : 0);
