import { build } from 'esbuild';
import { init, parse } from 'es-module-lexer';
import { createHash } from 'node:crypto';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

await init;
const here=path.dirname(fileURLToPath(import.meta.url));
const root=process.env.NS_GAME_ROOT || path.resolve(here,'../..');
const page=path.join(root,'scene/example');
const bytes=file=>readFile(file);
const sha=b=>createHash('sha256').update(b).digest();
const hex=b=>sha(b).toString('hex');
const rel=(a,b)=>{const v=path.relative(a,b).split(path.sep).join('/');return v.startsWith('.')?v:'./'+v;};
const htmlPath=path.join(page,'preview.html');
const input=await readFile(htmlPath,'utf8');
const match=input.match(/data-game-router="(\.\/[a-z0-9-]+\.js)"/) || input.match(/<script type="module" src="(\.\/(?:device-entry|graphics-route)\.js)"><\/script>/);
if(!match)throw Error('The game page is missing its graphics router');
const router=path.resolve(page,match[1]);
// The page's classic script, written in the oldest JavaScript so that every browser runs it, comes before anything
// else (a plain sentence when the browser cannot parse the game's modules); it is inlined from its source file here.
const classicTag=/<script data-ns-classic="(\.\/[a-z0-9-]+\.js)">[\s\S]*?<\/script>/;
const classicMatch=input.match(classicTag);
if(!classicMatch)throw Error('The game page is missing its classic script');
const classicPath=path.resolve(page,classicMatch[1]);
const classic=(await readFile(classicPath,'utf8')).replace(/<\/script/ig,'<\\/script');
const aliases={
  'neurosurge:graphics':router,'neurosurge:guard':path.join(root,'scene/src/ns-load-guard.mjs'),
  'neurosurge:early':path.join(page,'early-load.mjs')
};
const eagerDynamic = new Set(['ns-assembly.mjs','ns-body.mjs','ns-bodymap.mjs','ns-colors.mjs']);
const plugins=[{name:'game-source-addresses',setup(b){
  b.onResolve({filter:/^neurosurge:/},args=>{if(!aliases[args.path])throw Error(args.path);return {path:aliases[args.path]};});
  b.onResolve({filter:/^\./},args=>{
    if(args.kind!=='dynamic-import'||eagerDynamic.has(path.basename(args.path)))return;
    return {path:rel(page,path.resolve(path.dirname(args.importer),args.path)),external:true};
  });
  b.onLoad({filter:/\.[cm]?js$/},async args=>{
    const original=await readFile(args.path,'utf8');
    const [imports]=parse(original);
    const sites=imports.filter(i=>i.d===-2).sort((a,b)=>b.s-a.s);
    let contents=original;
    for(const site of sites){
      // Both generated modules execute in the preview document. Anchor resource paths at the authored module.
      if(original.slice(site.e,site.e+4)!=='.url')throw Error('Unsupported import.meta form in '+args.path);
      const resolved='new URL('+JSON.stringify(rel(page,args.path))+', import.meta.url).href';
      contents=contents.slice(0,site.s)+resolved+contents.slice(site.e+4);
    }
    return {contents,loader:'js',resolveDir:path.dirname(args.path)};
  });
}}];
async function compile(entry,define={}){
  const result=await build({absWorkingDir:root,entryPoints:[entry],outfile:path.join(page,'build.mjs'),bundle:true,
    write:false,format:'esm',platform:'browser',target:['es2022','safari15'],supported:{'template-literal':false},minify:true,keepNames:true,
    legalComments:'inline',metafile:true,plugins,define,logLevel:'silent'});
  if(result.outputFiles.length!==1)throw Error('A startup phase must produce exactly one file');
  const code=result.outputFiles[0].text;
  const [imports]=parse(code);
  if(imports.some(i=>i.d===-1))throw Error('An external static import escaped the startup build');
  const files=Object.keys(result.metafile.inputs).filter(n=>!n.startsWith('<')).map(n=>path.resolve(root,n));
  return {code,files};
}
const worker=await compile(path.join(root,'scene/src/ns-pack-worker.mjs'));
const workerFile='./mesh-reader-'+hex(Buffer.from(worker.code))+'.mjs';
const sharedDefines={__NS_PACK_WORKER__:JSON.stringify(workerFile)};
const core=await compile(path.join(page,'eye-view-r558.mjs'),sharedDefines);
// The program file's first statement: the second flag (16 December 2026). A browser that runs the page module but cannot
// parse this file (it knows the 2021 edition of JavaScript, not the 2022 one) never sets it, and the load guard then
// says the browser is too old (scene/src/ns-load-guard.mjs programParseFailed).
const code=Buffer.from('window.__nsProgramStarted=true;\n'+core.code);
const file='./play-'+hex(code)+'.mjs';
const boot=await compile(path.join(here,'boot.mjs'),{...sharedDefines,__NEUROSURGE_PROGRAM__:JSON.stringify({file,bytes:code.length,sha256:hex(code)}),__NS_PACKED_BOOT__:'true'});
// The page module's first statement: the flag the classic script reads (a browser that cannot parse the module never
// sets it), ahead even of the bundler's own helpers.
boot.code='window.__nsModuleStarted=true;\n'+boot.code;
// HTML raw-text script endings must never terminate the inlined routing code.
const inline=boot.code.replace(/<\/script/ig,'<\\/script');
const tag='<script type="module" data-game-router="'+match[1]+'">'+inline+'</script>';
const original=/<script type="module" src="\.\/(?:device-entry|graphics-route)\.js"><\/script>/;
const built=/<script type="module" data-game-router="[^"]+">[\s\S]*?<\/script>/;
const old=original.test(input)?original:built;
if(!old.test(input))throw Error('Expected one startup entry');
let html=input.replace(old,()=>tag);
html=html.replace(classicTag,()=>'<script data-ns-classic="'+classicMatch[1]+'">'+classic+'</script>');
const scriptSources=/\bscript-src 'self'(?: 'sha256-[A-Za-z0-9+/=]+')*/;
if(!scriptSources.test(html))throw Error('Page script policy is missing');
const policy="script-src 'self' 'sha256-"+sha(Buffer.from(inline)).toString('base64')+"' 'sha256-"+sha(code).toString('base64')+"'";
html=html.replace(scriptSources,()=>policy);
// The classic script's hash follows the two above in the policy.
html=html.replace(scriptSources,sources=>sources+" 'sha256-"+sha(Buffer.from(classic)).toString('base64')+"'");
const sourceFiles={};
for(const source of [...new Set([...boot.files,...core.files,...worker.files,path.join(here,'build.mjs'),path.join(here,'package.json'),path.join(here,'package-lock.json')])].sort()){
  sourceFiles[path.relative(root,source).split(path.sep).join('/')]=hex(await bytes(source));
}
// The classic script's source file is pinned with the others.
sourceFiles[path.relative(root,classicPath).split(path.sep).join('/')]=hex(await bytes(classicPath));
const manifest=JSON.stringify({router:match[1],core:file,meshReader:workerFile,bytes:code.length,coreSha256:hex(code),inlineSha256:hex(Buffer.from(inline)),sources:sourceFiles},null,2)+'\n';
const outputs=[[path.resolve(page,workerFile),Buffer.from(worker.code)],[path.resolve(page,file),code],[htmlPath,Buffer.from(html)],[path.join(here,'sources.json'),Buffer.from(manifest)]];
if(process.argv.includes('--check')){
  for(const [f,data] of outputs)if(!(await bytes(f)).equals(data))throw Error('Rebuild '+path.relative(root,f));
}else{
  // The release inventory selects the current files named here.
  for(const [f,data] of outputs){await mkdir(path.dirname(f),{recursive:true});await writeFile(f,data);}
}
console.log(Object.keys(sourceFiles).length+' sources, '+Buffer.byteLength(inline)+' early bytes, '+code.length+' main bytes, '+file);
