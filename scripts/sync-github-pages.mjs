/** Publish only the public frontend at the custom domain root. No server or secret files are copied. */
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const [sourceArg,targetArg]=process.argv.slice(2);
if(!sourceArg || !targetArg)throw new Error('Usage: node sync-github-pages.mjs <frontend-source> <git-checkout>');
const source=path.resolve(sourceArg),target=path.resolve(targetArg);
if(!fs.existsSync(path.join(target,'.git')))throw new Error('Target must be the selected Git checkout.');
const cleanText=text=>text.replace(/\r\n?/g,'\n').replace(/[\t ]+$/gm,'');
// Check the full selection before writing anything. Ignore private source photos,
// backups, keys, source maps, unknown formats and all non-public directories.
const selected=[];
const publicFile=/^(?:index\.html|photo\/(?:index\.html|viewer\.js)|js\/(?:[\w-]+\/)*[\w-]+\.js|css\/[\w-]+\.css|assets\/(?:audio\/mobile-intro\.wav|data\/shift-news\.json|fonts\/[\w-]+(?:\.ttf|-LICENSE\.txt)|img\/(?:[\w-]+\/)*[\w-]+\.(?:svg|png)))$/;
const secret=/(?:-----BEGIN [\w ]*PRIVATE KEY-----|\b\d{6,13}:[\w-]{32,48}\b|\b(?:github_pat_|gh[pousr]_|sk-(?:proj-)?)[\w-]{20,}|(?:TELEGRAM_(?:BOT_TOKEN|WEBHOOK_SECRET|CHAT_ID)|CONTACT_HMAC_KEY)["']?\s*[:=]\s*["']?[\w-]{6,}|[?&]start=(?:link|admin)_[a-f0-9]{48})/i;
function select(relative){
  const from=path.join(source,relative);
  const entry=fs.lstatSync(from);
  if(entry.isSymbolicLink())throw new Error('Links are not allowed in public files.');
  if(entry.isDirectory()){
    if(!/^[\w/-]+$/.test(relative)||relative==='assets/ref')return;
    for(const name of fs.readdirSync(from))select(relative+'/'+name);
    return;
  }
  if(!entry.isFile()||!publicFile.test(relative))return;
  const file=fs.readFileSync(from);
  if(relative.endsWith('.png') && ['eXIf','tEXt','iTXt','zTXt'].some(chunk=>file.includes(chunk)))throw new Error('Check PNG metadata before publishing: '+relative);
  const binary=/\.(png|wav|ttf)$/.test(relative);
  const content=binary?file:relative.endsWith('.txt')?file.toString('utf8'):cleanText(file.toString('utf8'));
  if(!binary && secret.test(content))throw new Error('Possible secret in '+relative+'. Publication stopped.');
  selected.push({relative,content});
}
for(const name of ['index.html','assets','css','js','photo']){
  const relative=path.relative(path.join(source,name),target);
  if(relative===''||(!relative.startsWith('..')&&!path.isAbsolute(relative)))throw new Error('Target cannot be inside a public directory.');
  select(name);
}
const html=selected.find(x=>x.relative==='index.html')?.content;
if(!html?.includes('id="language-screen"') || /http-equiv=["']refresh/i.test(html))throw new Error('Source must contain the complete portfolio frontend.');
for(const {relative,content} of selected){
  const destination=path.join(target,relative);
  fs.mkdirSync(path.dirname(destination),{recursive:true});
  fs.writeFileSync(destination,content);
}
// Retire obsolete public files. Canonical sources and Git history remain recoverable.
for(const prefix of ['', 'papers-portfolio', 'Tair.site/papers-portfolio']){
  for(const obsolete of ['assets/img/photo.jpg',...(prefix?['server.js','README.md']:[])]){
    const file=path.resolve(target,prefix,obsolete);
    if(!file.startsWith(target+path.sep))throw new Error('Unexpected public cleanup path.');
    if(fs.existsSync(file))fs.unlinkSync(file);
  }
}
const redirect=`<!doctype html>
<html lang="ru">
<head>
  <meta charset="utf-8">
  <meta name="referrer" content="no-referrer">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" type="image/png" href="/assets/img/favicon.png">
  <link rel="canonical" href="https://tair0.me/">
  <title>Таир — Портфолио инспектора</title>
  <script>location.replace('/' + location.search + location.hash);</script>
  <noscript><meta http-equiv="refresh" content="0;url=/"></noscript>
</head>
<body style="background:#1d221c;color:#d8cf9b;font-family:monospace;text-align:center;padding:20vh 20px">
  <p><a href="/" style="color:#d8cf9b">Открыть личное дело Таира</a></p>
</body>
</html>
`;
for(const prefix of ['papers-portfolio','Tair.site','Tair.site/papers-portfolio']){
  fs.mkdirSync(path.join(target,prefix),{recursive:true});
  fs.writeFileSync(path.join(target,prefix,'index.html'),redirect);
}
fs.mkdirSync(path.join(target,'scripts'),{recursive:true});
const helper=path.join(target,'scripts/sync-github-pages.mjs');
if(path.resolve(helper)!==path.resolve(fileURLToPath(import.meta.url)))fs.copyFileSync(fileURLToPath(import.meta.url),helper);
fs.writeFileSync(path.join(target,'PUBLISHING.md'),`# Frontend publishing

The live entry point is /index.html at https://tair0.me/. Public assets, CSS and modules are served from /assets/, /css/ and /js/.

The old /papers-portfolio/ and /Tair.site/papers-portfolio/ entry pages redirect to / while preserving the query and fragment. Keep these redirects in place during future updates.

To synchronise a complete frontend source directory into this checkout, run:

    node scripts/sync-github-pages.mjs <frontend-source-directory> <this-checkout>

Only public frontend directories and entry pages are copied. Commit and push the resulting changes to publish through GitHub Pages. CNAME and .nojekyll must remain in the repository root.
`);
console.log('Root frontend prepared; legacy entry URLs redirect to /.');
