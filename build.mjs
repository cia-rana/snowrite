// GitHub Pages に出すファイルを dist/ に作る。
//   node build.mjs
// リポジトリのファイルは読みやすいまま置いておき、公開するものだけを小さくする：
//   ・app.js と style.css は esbuild で minify する（コメント・空白を取り、JS は中の名前も短くする）
//   ・index.html はコメントと字下げを取り、style.css と app.js の読み込みに、中身から作った番号（?v=……）を付ける。
//     GitHub Pages のファイルはブラウザに10分残るので、番号がないと、公開の直後は古い CSS・JS が使われることがある
//   ・messages.txt は書式の見本を兼ねていて、編集パネルにそのまま出るので、手を入れない
// 通信のときの圧縮（gzip）は GitHub Pages が自動でかけるので、ここでは何もしない。
// 終わりに、ファイルごとの大きさ（そのまま／圧縮後）を表示する。
import {execFileSync} from 'node:child_process';
import {rmSync,mkdirSync,readFileSync,writeFileSync,copyFileSync} from 'node:fs';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';

const ESBUILD='esbuild@0.28.2'; // 版を固定する。上げるときは、作ったページが動くことを確かめる
const OUT='dist';
const COPY=['messages.txt','favicon.svg','favicon-32.png','apple-touch-icon.png','og.jpg','LICENSE'];

rmSync(OUT,{recursive:true,force:true});
mkdirSync(OUT);

// JS と CSS。日本語は \u…… に書き換えずそのまま出す（そのほうが小さい。ページは UTF-8）
execFileSync(process.platform==='win32'?'npx.cmd':'npx',
  ['--yes',ESBUILD,'app.js','style.css','--minify','--target=es2020','--charset=utf8','--log-level=warning','--outdir='+OUT],
  {stdio:'inherit'});

// HTML。コメントと、行の頭・終わりの空白、空行だけを取る。
// タグとタグの間の空白や文の中の空白は、見た目が変わることがあるので触らない
// 中身が変わると番号も変わるので、公開し直すと、ブラウザは新しい CSS・JS を取りに行く
const ver=f=>createHash('sha1').update(readFileSync(OUT+'/'+f)).digest('hex').slice(0,8);
const tag=(html,from,f)=>{
  if(!html.includes(from))throw new Error('index.html に '+from+' が見つかりません');
  return html.replace(from,from.replace(f,f+'?v='+ver(f)));
};
let html=readFileSync('index.html','utf8')
  .replace(/<!--[\s\S]*?-->/g,'')
  .split('\n').map(l=>l.trim()).filter(Boolean).join('\n')+'\n';
html=tag(html,'href="style.css"','style.css');
html=tag(html,'src="app.js"','app.js');
writeFileSync(OUT+'/index.html',html);

for(const f of COPY)copyFileSync(f,OUT+'/'+f);

// 大きさの一覧
const kb=n=>(n/1024).toFixed(1).padStart(7)+' KB';
const size=p=>{try{const b=readFileSync(p);return [b.length,gzipSync(b,{level:9}).length]}catch{return null}};
console.log('file'.padEnd(22)+'source'.padStart(10)+'built'.padStart(10)+'gzip'.padStart(10));
let page=0;
for(const f of ['index.html','style.css','app.js',...COPY]){
  const a=size(f),b=size(OUT+'/'+f);
  console.log(f.padEnd(22)+kb(a[0])+kb(b[0])+kb(b[1]));
  if(!/\.(png|jpg)$/.test(f)&&f!=='LICENSE')page+=b[1]; // 画像とライセンスは、ページを開くだけでは読まれない
}
console.log('\nページを1回開くときに送る量（HTML・CSS・JS・文章・アイコン、圧縮後）：'+kb(page).trim());
