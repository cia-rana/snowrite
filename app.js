// =========================================================
// snowrite — 動き
//   1. 準備（要素・保存・アイコン）
//   2. 文章の書式（parse）
//   3. 編集欄の色分け
//   4. 音
//   5. 画面への表示（カーソル・行・一文字ずつ）
//   6. 再生（一時停止・Enter 待ち）
//   7. 電源（起動・やり直し・電源オフ）
//   8. 文章の読み込みと共有URL
//   9. 右下のボタン（音・画面のみ表示・全画面）
//  10. 前面パネルのボタン
//  11. 画面の操作（クリック・タップ・キー）
//  12. 編集パネル
// =========================================================
(()=>{
'use strict';

// ---- 1. 準備 ----
const $=id=>document.getElementById(id);
const term=$('term'),mon=$('mon'),start=$('start'),startHome=start.parentNode,
      panel=$('panel'),src=$('src'),hl=$('hl'),editBtn=$('edit'),
      muteBtn=$('mute'),volIn=$('vol'),soloBtn=$('solo'),fsBtn=$('fs');
const reduce=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// 見えている範囲の高さを測って、CSS の --vh（高さの1％）に入れる。モニターの大きさは、これをもとに決まる。
// body は画面に固定した箱（style.css）なので、スマホでツールバーが出入りしても、実際に見えている範囲の高さになる
// 念のため、ブラウザが知らせる「見えている高さ」（visualViewport）より大きくはしない
// （画面を回した直後などに、箱の高さのほうが大きく出ても、モニターがはみ出さないようにする。scale は拡大表示の倍率）
function fitView(){
  const v=window.visualViewport,seen=v?v.height*v.scale:Infinity;
  const h=Math.min(document.body.clientHeight||Infinity,seen);
  if(h>0&&h<Infinity)document.documentElement.style.setProperty('--vh',h/100+'px');
}
fitView();
if(window.ResizeObserver)new ResizeObserver(fitView).observe(document.body);
addEventListener('resize',fitView);
window.visualViewport?.addEventListener('resize',fitView);
addEventListener('orientationchange',()=>setTimeout(fitView,300));   // 回転のあと、ツールバーの出入りが落ち着いてからもう一度測る
const STOP={}; // 再生を止めるときに投げる印

// 透かし：GitHub Pages（https://<ユーザー名>.github.io/<リポジトリ名>/）では、アドレスから
// 「<ユーザー名>.github.io/<リポジトリ名>」を作って表示する。それ以外の場所では index.html に書いたアドレスのまま
{
  const seg=location.pathname.split('/');
  if(location.hostname.endsWith('.github.io')&&seg.length>2&&seg[1])$('wm').textContent=location.hostname+'/'+seg[1];
}

// このブラウザに覚えておくもの
const KEY={messages:'kx98.messages',muted:'kx98.muted',volume:'kx98.volume',solo:'kx98.solo',image:'kx98.image'};
const pref={
  get(k){try{return localStorage.getItem(k)}catch(e){return null}},
  set(k,v){try{localStorage.setItem(k,v)}catch(e){}},
  del(k){try{localStorage.removeItem(k)}catch(e){}}
};
pref.del('kx98.tint'); // 文字の色の切り替えはなくなったので、前に保存した分は消しておく

const FALLBACK=`@prompt
messages.txt を読み込めませんでした。
ローカルサーバー経由で開くか、
右下の歯車アイコンから文章を入れてください。`;

const ICON={
  on:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none"/><path d="M16 9.5a3.5 3.5 0 0 1 0 5"/><path d="M18.5 7a7 7 0 0 1 0 10"/></svg>',
  off:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" stroke="none"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5"/></svg>',
  fs:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 10l6-6M15 4h5v5M10 14l-6 6M9 20H4v-5"/></svg>',   // ピンチアウト：斜めの2本の矢印が外へ開く
  exit:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 4l-6 6M14 5v5h5M4 20l6-6M10 19v-5H5"/></svg>',   // ピンチイン：斜めの2本の矢印が内へ閉じる
  solo:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1" fill="currentColor" fill-opacity=".25"/></svg>',
  frame:'<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="15" rx="2"/><rect x="6" y="6" width="12" height="8" rx="1" fill="currentColor" fill-opacity=".25"/><path d="M9 21h6"/></svg>'
};
// アイコンのボタンの見た目・名前（読み上げ・ツールチップ）をまとめて変える
function setIconButton(btn,icon,label){
  btn.innerHTML=icon;btn.setAttribute('aria-label',label);btn.dataset.tip=label;
}
// 操作方法の説明に、ボタンと同じ絵を入れる（index.html の data-icon）。
// reset と x は、index.html に絵が書いてあるボタンから、そのまま写す
for(const el of document.querySelectorAll('[data-icon]')){
  const k=el.dataset.icon,from={reset:'reset',x:'xshare'}[k];
  if(from)el.append($(from).querySelector('svg').cloneNode(true));else el.innerHTML=ICON[k]||'';
}

// ---- 2. 文章の書式 ----
// 1行が1つのメッセージ。@ で始まる行は書式、# で始まる行はコメント、空行は無視。
// 行の先頭の {w a s p dim} はその行だけの指定、<br> は名前なしの改行。
// 文中の {s=…} {w=…} は、打っている途中で速さを変える・止まる（type() で処理する）
const INLINE_SRC='\\{\\s*(?:[sw]=\\d+\\s*)+\\}';
const INLINE=new RegExp(`(${INLINE_SRC})`);
const INLINE_ONLY=new RegExp(`^${INLINE_SRC}$`);
const isInline=t=>INLINE_ONLY.test(t);
const BR=/<br\s*\/?>/i;

// @ の書式。設定（st を変える）と演出（その場で1回：out に足す）がある。知らない書式は読み飛ばす
function directive(k,v,st,out){
  switch(k){
    // 設定：そのあとの行すべてに効く
    case 'prompt':st.prompt=v.trim();break;
    case 'speed':st.speed=+v||st.speed;break;
    case 'wait':st.wait=+v||st.wait;break;
    case 'after':st.after=+v||0;break;
    // 演出：その場で1回
    case 'blink':out.push({blink:+v||3});break;
    case 'pause':out.push({pause:+v||0});break;
    case 'enter':out.push({enter:1});break;
    case 'clear':out.push({clear:1,w:+v||0});break;
    case 'off':out.push({off:1,w:+v||0});break;
    case 'warp':out.push({warp:1,w:+v||0});break;
  }
}
// 行の先頭の {…}：w=行の前の待ち a=名前のあとの待ち s=速さ p=名前 dim=暗い色
function lineOptions(body){
  const o={};
  for(const kv of body.split(/[\s,]+/)){
    const [a,c]=kv.split('=');
    switch(a){
      case 'w':o.w=+c;break;
      case 'a':o.a=+c;break;
      case 's':o.s=+c;break;
      case 'dim':o.dim=1;break;
      case 'p':o.p=c??'';break;
    }
  }
  return o;
}
function parse(s){
  const st={prompt:'',speed:75,wait:400,after:700},out=[];
  for(const raw of s.replace(/\r/g,'').replace(/\s+$/,'').split('\n')){
    if(raw.startsWith('#'))continue;
    const m=raw.match(/^@([a-z]+)(?:\s(.*))?$/);
    if(m){directive(m[1],m[2]??'',st,out);continue}
    if(!raw.trim())continue;
    let t=raw,o={};
    const b=t.match(/^\{([^}]*)\}/);
    if(b){t=t.slice(b[0].length);o=lineOptions(b[1])}
    const seg=t.split(BR),s0=o.s??st.speed;
    // <br> だけの行は、その数だけ空の行を出す
    if(seg.length>1&&!seg.join('').trim()){
      for(let i=1;i<seg.length;i++)out.push({t:'',p:'',w:o.w??250,a:0,s:s0});
      continue;
    }
    out.push({t:seg[0],p:o.p??st.prompt,w:o.w??st.wait,a:o.a??st.after,s:s0,dim:o.dim});
    // <br> の続き：名前は出さず、名前の幅（pad）だけ字下げする
    for(const x of seg.slice(1))out.push({t:x,p:'',pad:o.p??st.prompt,w:250,a:0,s:s0,dim:o.dim});
  }
  return out;
}

// ---- 3. 編集欄の色分け ----
// 画面に実際に出る文字（本文・@prompt の名前）は白、dim の行は灰、設定・{…}・<br> は青、コメントは橙の斜体
const esc=t=>t.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const span=(c,t)=>t?`<span class="${c}">${esc(t)}</span>`:'';
const HL_SPLIT=new RegExp(`(<br\\s*\\/?>|${INLINE_SRC})`,'i');
function paintLine(l){
  const k=l.trimStart();
  if(!k)return esc(l);
  if(k.startsWith('#'))return span('c',l);
  if(k.startsWith('@')){
    const m=l.match(/^(\s*@prompt\s+)(.*)$/);
    return m?esc(m[1])+span('t',m[2]):esc(l);
  }
  let out='',rest=l;
  const m=rest.match(/^(\s*\+?\s*\{[^}]*\})/)||rest.match(/^(\s*\+\s*)/);
  if(m){out+=esc(m[1]);rest=rest.slice(m[1].length)}
  const cls=m&&/[{\s]dim[\s}]/.test(m[1])?'td':'t';
  for(const part of rest.split(HL_SPLIT))out+=/^(<br|\{)/i.test(part)?esc(part):span(cls,part);
  return out;
}
function paint(){hl.innerHTML=src.value.split('\n').map(paintLine).join('\n')+'\n ';hl.scrollTop=src.scrollTop}

// ---- 4. 音 ----
// すべての音は master を通す。驚かせないよう、はじめて開いたときはミュート
let ac=null,master=null,muted=true,vol=.6;
{
  const m=pref.get(KEY.muted);if(m!==null)muted=m==='1';
  const v=parseFloat(pref.get(KEY.volume));if(v>=0&&v<=1)vol=v;
}
const gainNow=()=>muted?0:vol*vol; // 耳の感じ方に合わせて2乗
function ensureAudio(){
  if(!ac)try{ac=new (window.AudioContext||window.webkitAudioContext)()}catch(e){}
  ac?.resume?.();
}
function toMaster(){
  if(!master){master=ac.createGain();master.connect(ac.destination)}
  master.gain.value=gainNow();return master;
}
// 起動音「ぴぽ！」：高い音→少し低い音の短い2音
function pipo(){
  if(!ac)return;
  const t=ac.currentTime;
  for(const [f,at,len] of [[2093,0,.075],[1397,.095,.11]]){
    const o=ac.createOscillator(),g=ac.createGain();
    o.type='square';o.frequency.value=f;
    g.gain.setValueAtTime(.0001,t+at);
    g.gain.exponentialRampToValueAtTime(.08,t+at+.005);
    g.gain.setValueAtTime(.08,t+at+len-.015);
    g.gain.exponentialRampToValueAtTime(.0001,t+at+len);
    o.connect(g).connect(toMaster());o.start(t+at);o.stop(t+at+len+.02);
  }
}
// 発光と同時の起動音「ぶぉーん」：ブラウン管の電源が入るときの低い唸り。
//  ・「ぶ」：こもった低い音が、勢いよく立ち上がる（カチッという音は「とぅ」に聞こえるので入れない）
//  ・「ぉ」：音程が少し上がりながら、こもりが開く
//  ・「ーん」：同じ音量のまま長く伸びる。画面の発光が弱まり始めたら、光と同じ速さで小さくなって、一緒に消える
// 40Hz 前後まで下げると、波の粒がふるえに聞こえる。のこぎり波もふるえの元になるので、なめらかな波だけを重ねる
const HUM={
  freq:50,    // 高さ（Hz）
  glide:.6,   // 出だしの音程（freq の何倍から上がり始めるか。1 で動かない）
  attack:.02, // 立ち上がりの時間（秒）
  punch:2.2,  // 出だしの強さ（そのあとの音量の何倍まで出すか）
  level:.0167,  // 音量
  hold:3.5,   // 同じ音量で鳴り続ける時間（秒）。画面の発光が明るいままの時間と同じ
  end:4.5,    // 発光と一緒に消えていく時間（秒）
  drop:1,     // 下がるときの音程（消えるときに freq の何倍まで下げるか。1 で動かない）
  bright:500, // 明るさ（こもりがいちばん開いたときの高さ。Hz）
  h2:.3,      // 2倍の高さの音をどれだけ重ねるか
  h3:.25,     // 3倍の高さの音をどれだけ重ねるか
  whine:.003  // 画面を走査する「キーン」（約15.7kHz）の音量。0 で鳴らさない
};
function hum(p=HUM){
  if(!ac)return;
  const t=ac.currentTime,out=ac.createGain(),lp=ac.createBiquadFilter();
  const hold=Math.max(p.hold,p.attack+.36),fin=Math.max(p.end||0,.1),finAt=t+hold,end=finAt+fin;
  out.gain.setValueAtTime(.0001,t);
  out.gain.exponentialRampToValueAtTime(p.level*p.punch,t+p.attack);
  out.gain.exponentialRampToValueAtTime(p.level,t+p.attack+.35);
  // 発光が弱まり始めるまでは、同じ音量のまま。そこからは、発光の消え方（style.css の glow-out の土台）と同じ曲線で小さくする：はじめは速く、終わりほどゆっくり
  out.gain.setValueCurveAtTime(Float32Array.from({length:33},(_,i)=>p.level*(1-i/32)**1.8),finAt,fin);
  lp.type='lowpass';lp.Q.value=.7;
  lp.frequency.setValueAtTime(p.bright*.3,t);
  lp.frequency.exponentialRampToValueAtTime(p.bright,t+p.attack+.25);
  lp.frequency.setValueAtTime(p.bright,finAt);
  lp.frequency.exponentialRampToValueAtTime(p.bright*.3,end);
  lp.connect(out).connect(toMaster());
  for(const [m,w,v] of [[1,'triangle',1],[2,'sine',p.h2],[3,'sine',p.h3]]){
    if(!v)continue;
    const o=ac.createOscillator(),g=ac.createGain(),f=p.freq*m;o.type=w;g.gain.value=v;
    o.frequency.setValueAtTime(f*p.glide,t);
    o.frequency.exponentialRampToValueAtTime(f,t+.26);
    if(p.drop!==1){o.frequency.setValueAtTime(f,finAt);o.frequency.exponentialRampToValueAtTime(f*p.drop,end)}
    o.connect(g).connect(lp);o.start(t);o.stop(end+.1);
  }
  if(p.whine>0){
    const o=ac.createOscillator(),g=ac.createGain();
    o.type='sine';o.frequency.value=15734;
    g.gain.setValueAtTime(0,t);
    g.gain.linearRampToValueAtTime(p.whine,t+.3);
    g.gain.setValueAtTime(p.whine,finAt);
    g.gain.linearRampToValueAtTime(0,end-.05);
    o.connect(g).connect(toMaster());o.start(t);o.stop(end);
  }
}

// ---- 5. 画面への表示 ----
const cur=document.createElement('span');cur.className='cur';
// 虹色の動きを、ページ共通の時計に合わせ直す。文字は打たれた時刻がばらばらなので、そのままだと
// 動きの始まりもばらばらになり、色の並びが崩れる。始まりをそろえると、色のずれは文字の順番（--i）だけで決まる
function syncRgb(el){
  if(reduce||!mon.classList.contains('rgb'))return;
  for(const a of el.getAnimations({subtree:true}))if(a.animationName==='rgb-ch'||a.animationName==='rgb-spark')a.startTime=0;
}
let rows=0;
function line(cls){
  const d=document.createElement('div');if(cls)d.className=cls;
  d.rgbShift=rows++*3%16; // 虹色の並びを、行ごとに3文字分ずつずらす（斜めに流れて見える）
  // カーソルは、その行の次の文字の色になる。行を移すと動きが始めからになるので、時計に合わせ直す
  term.appendChild(d);d.appendChild(cur);cur.style.setProperty('--i',d.rgbShift);syncRgb(cur);scroll();return d;
}
// 名前の幅だけ字下げする。長い文が折り返しても、続きは本文の頭（名前の右）にそろう。
// 幅は em で持つので、画面の大きさが変わっても崩れない
function hang(el,txt,first){
  const m=document.createElement('span');m.textContent=txt;m.style.cssText='visibility:hidden;white-space:pre';
  el.insertBefore(m,cur);
  const em=m.getBoundingClientRect().width/parseFloat(getComputedStyle(el).fontSize);
  m.remove();
  el.style.paddingLeft=em+'em';el.style.textIndent=first?-em+'em':'';
}
// 文章があふれたら、ブラウン管の端末のように1行ずつカクッと送って最新の行を見せる。
// #term は overflow:hidden なので、ユーザーがホイールやバーでスクロールすることはできない
function scroll(){
  while(term.children.length>300)term.firstChild.remove();
  if(term.scrollHeight>term.clientHeight)term.scrollTop=term.scrollHeight;
}
// 文字を一文字ずつ打つ。文中の {s=} で速さを変え、{w=} で止まる。最後の速さを返す（<br> の続きにも引き継ぐため）
// 1文字ずつ別の span に入れ、行の中の順番（--i）を持たせる。虹色（style.css の #mon.rgb .ch）が、文字ごとに1色を塗るのに使う
async function type(el,t,s){
  cur.classList.add('solid');
  try{
    for(const part of t.split(INLINE)){
      if(isInline(part)){
        for(const [,k,v] of part.matchAll(/([sw])=(\d+)/g)){
          if(k==='s')s=+v;
          else{cur.classList.remove('solid');await sleep(+v);cur.classList.add('solid')}
        }
        continue;
      }
      for(const ch of part){
        const c=document.createElement('span');c.className='ch';c.textContent=ch;
        c.style.setProperty('--i',el.childElementCount-1+(el.rgbShift||0)); // -1 はカーソルの分
        el.insertBefore(c,cur);cur.style.setProperty('--i',el.childElementCount-1+(el.rgbShift||0));syncRgb(c);scroll();
        await sleep(s+Math.random()*s*.6);
      }
    }
  }finally{cur.classList.remove('solid')}
  return s;
}
// カーソルを n 回点滅させ、n 回目の点灯で止める
async function blink(n){
  cur.classList.add('solid');
  try{
    for(let i=0;i<n;i++){
      cur.classList.remove('off');await sleep(420);
      if(i<n-1){cur.classList.add('off');await sleep(420)}
    }
  }finally{cur.classList.remove('solid','off')}
}

// ---- 6. 再生 ----
// gen：再生の世代。新しく再生する・止めるたびに進め、古い再生の待ちは STOP で抜ける
let gen=0,pend=null,playing=false,paused=false,resume=null,advance=null;
// 早送り（前面の左から2つ目のボタン）：文章を流す間の待ち時間を、この倍率で縮める
const FAST=1.5;
let fast=false;
// 文章を流す間の待ち。一時停止中は時間が来ても先へ進まず、再開を待つ。
// 待っている途中で早送りを切り替えても、残りの時間にすぐ反映されるように、短く区切って数える。
// real を付けた待ち（電源を切る動きなど）は、早送りでも縮めない
const sleep=(ms,real)=>new Promise((r,j)=>{
  const g=gen;let left=reduce?Math.min(ms,200):ms,last=performance.now();
  (async function tick(){
    const now=performance.now(),rate=fast&&!real?FAST:1;
    left-=(now-last)*rate;last=now;
    if(left>0){setTimeout(tick,Math.min(left/rate,40));return}
    while(paused&&g===gen)await new Promise(x=>resume=x);
    g===gen?r():j(STOP);
  })();
});
function setPause(v){
  paused=v;cur.classList.toggle('paused',v);
  if(!v&&resume){const f=resume;resume=null;f()}
}
// 今の再生を止める（待ちを抜けさせる）
function stopPlayback(){++gen;setPause(false);if(pend)pend()}
// @enter：Enter（またはクリック・タップ・Space）が押されるまで止まる。
// 新しい行は作らないので、カーソルは前の文の終わりで点滅したまま
function waitEnter(){
  return new Promise((res,rej)=>{
    advance=()=>{advance=pend=null;res()};
    pend=()=>{advance=pend=null;rej(STOP)};
  });
}
async function play(steps){
  stopPlayback();const g=gen;
  term.textContent='';let held=null,lineSpeed=75;playing=true;
  try{
    for(const x of steps){
      if(x.clear){await sleep(x.w);term.textContent='';held=null;continue}
      // @off：画面を消して起動前の状態に戻す（そのあとの行は流さない）
      if(x.off){await sleep(x.w);while(!humDone())await sleep(100);await shutdown();return}
      // @warp：全体が回りながら光に包まれて消え、起動前の状態に戻る（そのあとの行は流さない）
      if(x.warp){await sleep(x.w);while(!humDone())await sleep(100);warp();return}
      if(x.enter){await waitEnter();continue}
      if(x.pause!==undefined){await sleep(x.pause);continue}
      if(x.blink){held=line();await blink(x.blink);continue}
      // 待ちの間はカーソルを前の行の終わりに残し、待ち終わってから次の行へ移す
      let el=held;
      if(held){held=null;if(x.dim)el.className='dim'}
      else{await sleep(x.w);el=line(x.dim?'dim':'')}
      // 名前と＞はすばやく出し、少し待ってから本文を流す
      if(x.pad)hang(el,x.pad+' ',false);
      if(x.p&&x.t){hang(el,x.p+' ',true);await type(el,x.p+' ',28);await sleep(x.a)}
      // 途中で変えた速さは、同じ行の <br> の続きにも引き継ぐ。名前の付く新しい行で元に戻る
      if(!x.pad)lineSpeed=x.s;
      lineSpeed=await type(el,x.t,lineSpeed);
    }
  }catch(e){if(e!==STOP)throw e}
  finally{if(g===gen)playing=false}
}

// ---- 7. 電源 ----
let powering=null,bootId=0,humEnd=0;
// 発光は起動音と同じ流れで弱まる（style.css の glow-out）：
//   音が同じ音量で鳴っている間は明るいまま → そこから、小刻みに震えながら止まらずに消える。
//   消えていく間は、音も同じ曲線で小さくなって、光と同時に消える
const GLOW={
  hold:Math.max(HUM.hold,HUM.attack+.36), // 明るいままの長さ（秒）
  fade:Math.max(HUM.end||0,.1),           // 弱まり始めてから消えるまでの長さ（秒）
};
GLOW.all=GLOW.hold+GLOW.fade; // 光り始めてから完全に消えるまで（秒）。音の長さも同じ
mon.style.setProperty('--glow-hold',GLOW.hold+'s');
mon.style.setProperty('--glow-fade',GLOW.fade+'s');
// 発光が最後まで弱まって完全に消えたときに終わる約束。消えた合図（glow-out の animationend）を待つ。
// 合図が来ない場合（途中でやり直された、など）に備えて、発光の長さ＋2秒でも打ち切る
const flashEl=$('flash');
function glowGone(){
  return new Promise(done=>{
    const off=new AbortController(),end=()=>{off.abort();clearTimeout(timer);done()};
    const timer=setTimeout(end,GLOW.all*1000+2000);
    flashEl.addEventListener('animationend',e=>{if(e.animationName==='glow-out')end()},{signal:off.signal});
  });
}
// 起動のモザイク：「ぴぽ！」の途中で、表示面に細かい粒が一瞬だけ映って消える。そのあとに発光が来る。
// 粒の大きさは、文字を作っているドット1つ分（文字の大きさの16分の1）に合わせる
const MOSAIC={at:440,len:80,step:40}; // 映り始め（電源を入れてから）、映っている長さ、絵が入れ替わる間隔（ミリ秒）
// 粒の明るさ：白と黒だけにせず、暗いグレーから白までの6段階を同じ割合で混ぜる
const MOSAIC_GREYS=[45,85,125,170,215,255];
const mosaic=$('mosaic'),mctx=mosaic.getContext('2d');
let mosaicTimer=0;
function clearMosaic(){clearTimeout(mosaicTimer);clearInterval(mosaicTimer);mctx.clearRect(0,0,mosaic.width,mosaic.height)}
function showMosaic(){
  clearMosaic();
  if(reduce)return;
  const dot=parseFloat(getComputedStyle(term).fontSize)/16||1;
  const W=mosaic.width=Math.max(64,Math.min(800,Math.round(mosaic.clientWidth/dot)));
  const H=mosaic.height=Math.max(48,Math.min(800,Math.round(mosaic.clientHeight/dot)));
  const img=mctx.createImageData(W,H),d=img.data;
  mosaicTimer=setTimeout(()=>{
    const t0=Date.now();
    const draw=()=>{
      const t=Date.now()-t0;
      if(t>=MOSAIC.len){clearMosaic();return}
      // 最後の絵だけ粒を減らして、ぱっと散るように消す
      const keep=MOSAIC.len-t<=MOSAIC.step?.4:.8;
      for(let i=0;i<d.length;i+=4){
        const v=Math.random()>keep?0:MOSAIC_GREYS[Math.random()*MOSAIC_GREYS.length|0]; // 何も置かないか、どれかの濃さのグレー
        d[i]=v*.82;d[i+1]=v*.9;d[i+2]=v;d[i+3]=v?255:0;
      }
      mctx.putImageData(img,0,0);
    };
    draw();mosaicTimer=setInterval(draw,MOSAIC.step);
  },MOSAIC.at);
}
// 起動音「ぶぉーん」が消えたか。消えるまでは、電源オフ・やり直し・一時停止を受け付けない
// （音と発光が続いている途中で画面だけ消えたり、止まったりしないように）
const humDone=()=>Date.now()>=humEnd;
// 画面がついて操作できる（電源を切っている途中ではない）
const isLit=()=>mon.classList.contains('lit')&&!mon.classList.contains('off');
function power(id){
  if(powering)return powering;
  ensureAudio();
  // 電源が入り始めた印。ここから画面がつく（.lit）までは、電源ボタンを押しても沈まない（style.css の #pbtn）
  mon.classList.add('pw');
  start.remove();pipo();showMosaic();humEnd=Date.now()+680+GLOW.all*1000;
  const wait=ms=>new Promise(r=>setTimeout(r,ms));
  return powering=(async()=>{
    // 「ぴぽ！」とモザイクのあと、少し間をあけてから発光と「ぶぉーん」
    await wait(680);
    clearMosaic(); // タブが裏にあって絵の入れ替えが遅れていても、発光の前には必ず消す
    if(id!==bootId)return;
    mon.classList.add('on');hum();
    // 発光が完全に消えてから、0.5秒おいて文章の再生（カーソルの点滅）を始める
    if(reduce)await wait(300);else{await glowGone();await wait(500)}
    if(id!==bootId)return; // 待っている間にやり直されていたら、古いほうは何もしない
    mon.classList.add('lit');
  })();
}
// 電源まわりの印をすべて外して、起動前の状態にする
function powerDown(){mon.classList.remove('pw','on','off','lit');powering=null}
async function boot(){const id=++bootId;await power(id);if(id===bootId)play(parse(text))}
// 画面を消して、最初の起動からやり直す
function restart(){
  if(!humDone())return;
  stopPlayback();
  playing=false;term.textContent='';
  powerDown();
  boot();
}
// 電源を切る：消える動きのあと、起動前（クリックや Enter で起動できる）状態に戻す
async function shutdown(){
  mon.classList.add('off');
  await sleep(reduce?160:470,true);
  powerDown();term.textContent='';
  playing=false;
  if(!start.isConnected)startHome.appendChild(start);
}

// 回りながら消える演出：背景とモニターが右回りに、4秒かけて90度、カクカクと刻みながら回り（四隅のボタンは回さない）、
// まん中から青白い光がふくらんで全体を包む。そのあと真っ暗になり、暗い間に、最初の起動前の状態へ戻す
// （電源オフ、文章を消す、左の3つのボタンをすべてオフ）。最後に、暗がりから起動前の画面が現れる。
// 呼ぶのは、電源ボタンの長押し（WARP.press ミリ秒）と、文章の中の @warp。見た目は style.css の html.warp
// 動きを減らす設定のときは、回転と光を省いて、暗くなって戻るだけにする
const WARP={press:800,spin:4000,dark:450,stay:500,back:800};   // spin は style.css の warp-spin・warp-glow の長さと同じにする
let warping=false;
async function warp(){
  if(warping)return;
  warping=true;
  const root=document.documentElement,wait=ms=>new Promise(r=>setTimeout(r,ms));
  if(!panel.hidden)openPanel(false);
  document.activeElement?.blur?.();
  document.body.inert=true;                 // 演出の間は、ボタンもキーボードも受け付けない
  root.classList.add('warp');
  if(!reduce){root.classList.add('warp-spin');await wait(WARP.spin)}
  root.classList.add('warp-dark');await wait(WARP.dark);
  // 真っ暗な間に、最初の起動前の状態へ戻す
  stopPlayback();playing=false;term.textContent='';powerDown();
  if(!start.isConnected)startHome.appendChild(start);
  setRgbLevel(0);
  for(const [id,cls] of [['ksnow','snow'],['kff','ff']])if(mon.classList.contains(cls))$(id).click();
  root.classList.remove('warp-spin');scrollTo(0,0);
  await wait(WARP.stay);
  root.classList.remove('warp-dark');await wait(WARP.back);
  root.classList.remove('warp');document.body.inert=false;warping=false;
}

// ---- 8. 文章の読み込みと共有URL ----
let text='',from='',shareTooLong=false,shareFailed=false;
async function loadFile(){
  try{
    const r=await fetch('messages.txt',{cache:'no-store'});
    if(!r.ok)throw new Error('HTTP '+r.status);
    return [await r.text(),'file'];
  }catch(e){
    // 画面には何も出さない。理由はコンソールにだけ残す（index.html をファイルとして直接開いたときなどに起きる）
    console.warn('[snowrite] messages.txt を読み込めませんでした。内蔵の文章を表示します:',e);
    return [FALLBACK,'none'];
  }
}
// 共有URL：文章を圧縮して URL の # 以降に入れる（サーバーには送られない）
// 形式 #3… ：編集欄の文章をそのまま（コメント・空行も含めて）UTF-16 の上位・下位バイト列に分けて deflate → base64url
// 旧形式 #2…（コメント・空行を除いたもの）/ #m=1…（UTF-8 を deflate）/ #m=0…（無圧縮）も読める
// 文章の上限：短いURLから巨大な文章に展開させてタブを固まらせるいたずらを防ぐため、展開しながら数えて超えたらやめる
const SHARE_MAX=50000; // 文字
const TOO_LONG=new Error('too long');
const b64e=u8=>{let b='';for(const c of u8)b+=String.fromCharCode(c);return btoa(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'')};
const b64d=t=>Uint8Array.from(atob(t.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
const deflate=async u8=>new Uint8Array(await new Response(new Blob([u8]).stream().pipeThrough(new CompressionStream('deflate-raw'))).arrayBuffer());
async function inflate(u8,maxBytes){
  const rd=new Blob([u8]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader();
  const parts=[];let n=0;
  for(;;){
    const {done,value}=await rd.read();if(done)break;
    n+=value.length;
    if(n>maxBytes){rd.cancel().catch(()=>{});throw TOO_LONG}
    parts.push(value);
  }
  const out=new Uint8Array(n);let o=0;for(const p of parts){out.set(p,o);o+=p.length}
  return out;
}
const planar=t=>{const n=t.length,a=new Uint8Array(n*2);for(let i=0;i<n;i++){const c=t.charCodeAt(i);a[i]=c>>8;a[n+i]=c&255}return a};
const unplanar=a=>{const n=a.length/2;let t='';for(let i=0;i<n;i++)t+=String.fromCharCode(a[i]<<8|a[n+i]);return t};
async function pack(t){
  t=t.replace(/\r/g,'');
  try{return '3'+b64e(await deflate(planar(t)))}
  catch(e){return 'm=0'+b64e(new TextEncoder().encode(t))}
}
async function unpack(v){
  let t;
  if(v[0]==='2'||v[0]==='3')t=unplanar(await inflate(b64d(v.slice(1)),SHARE_MAX*2));
  else{
    const u8=b64d(v.slice(1));
    t=new TextDecoder().decode(v[0]==='1'?await inflate(u8,SHARE_MAX*4):u8);
  }
  if(t.length>SHARE_MAX)throw TOO_LONG;
  return t;
}
// このページは「?」の付いたアドレスを作らない（共有URLは「#」以降に入れる）。
// 「?」が付いて開かれたら、その場で「?」以降を外す。「#」以降（共有URL）は残す。
// 「?」以降はアクセス解析（index.html の末尾）に送られるが、「#」以降はどこにも送られない。
// ここは読み込みの途中（解析のスクリプトが動く前）に、その場で実行される
if(location.search){try{history.replaceState(null,'',location.pathname+location.hash)}catch(e){}}
async function fromUrl(){
  const h=location.hash.slice(1);
  const v=/^[23]/.test(h)?h:new URLSearchParams(h).get('m');
  if(!v)return null;
  try{return await unpack(v)}catch(e){shareFailed=true;if(e===TOO_LONG)shareTooLong=true;return null}
}
// 共有URL → このブラウザに保存した文章 → messages.txt の順に探す
async function load(){
  const shared=await fromUrl(),saved=pref.get(KEY.messages);
  [text,from]=shared!=null?[shared,'url']:saved!=null?[saved,'saved']:await loadFile();
  // 共有URLを読めなかったときは、アドレスも共有URLの付いていない状態に戻す
  // （出ている文章と合わないアドレスが残って、そのまま人に渡されないように）。
  // 画面には何も出さない。調べられるように、理由と元の URL をコンソールにだけ残す
  if(shareFailed){
    console.warn('[snowrite] 共有URLを読み込めませんでした（'+(shareTooLong?`文章が長すぎます。${SHARE_MAX.toLocaleString()}文字まで`:'データが壊れています')+'）:',location.href);
    try{history.replaceState(null,'',location.pathname)}catch(e){}
  }
  src.value=text;paint();showX();
}
// X でシェア：右下のリンクの行き先を、今の文章に合わせておく（押してから作ると、新しいタブが止められることがある）。
// デフォルトの文章のときは、ページの URL だけ。書き換えた文章・共有URLで開いた文章のときは、その文章入りの共有URL。
// 共有URLが長すぎるとき（X_MAX 文字を超える）は、投稿できないことがあるので、ページの URL だけにする
const X_MAX=4000;
let xGen=0;
async function showX(){
  const gen=++xGen,base=location.origin+location.pathname;
  let u=base;
  if((from==='url'||from==='saved')&&text.trim()&&text.length<=SHARE_MAX){
    const v=base+'#'+await pack(text);
    if(v.length<=X_MAX)u=v;
  }
  if(gen===xGen)$('xshare').href='https://x.com/intent/post?text='+encodeURIComponent('snowrite')+'&url='+encodeURIComponent(u);
}

// ---- 9. 右下のボタン ----
// 音：ミュートの切り替えと音量。ミュート中はつまみを 0 の位置に置き、解除すると覚えておいた音量（vol）に戻す
function showMute(){
  setIconButton(muteBtn,muted?ICON.off:ICON.on,muted?'ミュート解除':'ミュート');
  muteBtn.setAttribute('aria-pressed',muted);
}
function showVol(){
  const p=muted?0:Math.round(vol*100);volIn.value=p;
  volIn.style.setProperty('--p',p+'%');
  volIn.setAttribute('aria-valuetext',muted?'ミュート中':`${p}%`);
}
function applyGain(){
  pref.set(KEY.muted,muted?'1':'0');pref.set(KEY.volume,String(vol));
  if(master)master.gain.setTargetAtTime(gainNow(),ac.currentTime,.02);
  showMute();showVol();
}
function toggleMute(){
  muted=!muted;
  if(!muted&&vol===0)vol=.6;
  applyGain();
}
muteBtn.addEventListener('click',e=>{e.stopPropagation();muteBtn.blur();toggleMute()});
// バーを動かしたらミュートは解除。0 まで下げたらミュート（それまでの音量は覚えておく）
volIn.addEventListener('input',()=>{
  const v=volIn.value/100;
  if(v===0)muted=true;else{muted=false;vol=v}
  applyGain();
});
volIn.addEventListener('click',e=>e.stopPropagation());

// 画面のみ表示（灰色の枠を消す）
let solo=pref.get(KEY.solo)==='1';
function showSolo(){
  document.body.classList.toggle('solo',solo);
  setIconButton(soloBtn,solo?ICON.frame:ICON.solo,solo?'枠を表示':'画面のみ表示');
  soloBtn.setAttribute('aria-pressed',solo);
}
soloBtn.addEventListener('click',e=>{
  e.stopPropagation();soloBtn.blur();solo=!solo;
  pref.set(KEY.solo,solo?'1':'0');
  showSolo();
});

// 全画面表示（使えない環境ではボタンを隠す。iPhone の Safari は、ページを全画面にできない）
if(!document.documentElement.requestFullscreen||document.fullscreenEnabled===false)fsBtn.hidden=true;
let fsSeen=false;   // 全画面の切り替えが一度でも起きたか
fsBtn.addEventListener('click',async e=>{
  e.stopPropagation();fsBtn.blur();
  const entering=!document.fullscreenElement;
  try{
    if(entering)await document.documentElement.requestFullscreen();
    else await document.exitFullscreen();
  }catch(err){}
  // 押しても全画面にならなかったら、効かないボタンを残さない
  if(entering&&!fsSeen)setTimeout(()=>{if(!fsSeen)fsBtn.hidden=true},1500);
});
function showFs(){
  const on=!!document.fullscreenElement;
  setIconButton(fsBtn,on?ICON.exit:ICON.fs,on?'全画面を終了':'全画面表示');
}
document.addEventListener('fullscreenchange',()=>{fsSeen=true;showFs()});

// ---- 10. 前面パネルのボタン ----
// 電源ボタン：消えていれば起動、ついていれば電源を切る。ついているときに長押しすると、回りながら消える演出（warp）
const pbtn=$('pbtn');
let pressT=0,longPress=false;
pbtn.addEventListener('pointerdown',e=>{
  longPress=false;clearTimeout(pressT);
  if(e.button||!isLit()||!humDone())return;
  pressT=setTimeout(()=>{longPress=true;warp()},WARP.press);
});
for(const t of ['pointerup','pointerleave','pointercancel'])pbtn.addEventListener(t,()=>clearTimeout(pressT));
pbtn.addEventListener('contextmenu',e=>e.preventDefault());   // スマホの長押しでメニューを出さない
pbtn.addEventListener('click',e=>{
  e.stopPropagation();
  if(longPress||warping){longPress=false;return}             // 長押しのあとに来るクリックでは、電源を切らない
  if(!mon.classList.contains('on')){if(!powering)boot();return}
  if(!isLit()||!humDone())return;
  // 消える動きの途中でやり直されたら、この電源オフは取りやめになる（STOP）。それはエラーではない
  stopPlayback();shutdown().catch(e=>{if(e!==STOP)throw e});
});
// 左の3つのボタン：押すたびにオン・オフが入れ替わる。見た目は押している間だけ沈み、オンでも押し込まれたままにはしない
function toggleKnob(id,cls,apply){
  const b=$(id);
  b.addEventListener('click',e=>{
    e.stopPropagation();
    const on=!mon.classList.contains(cls);
    mon.classList.toggle(cls,on);b.setAttribute('aria-pressed',on);
    apply?.(on);
  });
}
// 左：押すたびに1段階ずつ進む。
//   1回目：文字を虹色に光らせる（#mon.rgb）
//   2回目：さらに、筐体を金色にする（#mon.gold）
//   3回目：さらに、部屋の背景を光るパネルにする（#mon.wall）
//   4回目：すべて元に戻す
// 見た目は style.css のそれぞれのクラス
let rgbLevel=0;
function setRgbLevel(n){
  rgbLevel=n;
  mon.classList.toggle('rgb',n>=1);mon.classList.toggle('gold',n>=2);mon.classList.toggle('wall',n>=3);
  $('krgb').setAttribute('aria-pressed',n>0);
  syncRgb(term);tilesSync();
}
$('krgb').addEventListener('click',e=>{e.stopPropagation();setRgbLevel((rgbLevel+1)%4)});
// 虹色のボタンの3段階目（#mon.wall）では、部屋の背景（モニターのうしろ）を、LED を仕込んだ乳白色のパネルの壁のように光らせる（出し入れは style.css の #tiles）。
// 四角いパネルが、細く暗い目地をはさんで格子状に並ぶ。色は、赤・オレンジ・黄色・青・紫の5色（TILE_COLORS）で、白を少し混ぜた明るい色。
// パネルは1枚ずつ、色を変える間隔（TILE_P の範囲）とずれを乱数で決めておき、間隔が来るたびに、次の色へ一瞬で切り替える。
// 次の色は、1枚ごとに、5色の中から乱数で選ぶ（隣どうしで色をそろえない）。どのパネルも常に点いている。
// 面は1色で塗り、まん中に、中の LED が透けているような白っぽい光（tileGlow）を重ねる。光は縁へ向かってなだらかに消える。
// 全体の速さは TILE_SPEED 倍（間隔は、その分だけ短くなる）。
// 乱数はパネルの番号と回数から計算する（tileRand）ので、同じ時刻なら同じ絵になる。
// 全体を CSS でごく軽くぼかして（--tb）、パネル越しのやわらかい光に見せる。
// パネル1枚は canvas の TILE_U×TILE_U 画素で、右と下の1画素が目地。ぼかしで端が暗くならないよう、ウィンドウの外に1列ずつ余分に描く
const tilesCv=$('tiles'),tilesG=tilesCv.getContext('2d'),TILE_U=20,TILE_P=[.7,2.6],TILE_COLORS=[[356,.57],[27,.59],[50,.58],[218,.62],[272,.64]],   // [色相（度）, 明るさ] ＝ 赤・オレンジ・黄色・青・紫
      TILE_SIZE=.055,TILE_MIN=36,TILE_BLUR=.022,TILE_SPEED=1.5;
let tilesRaf=0;
// パネルのまん中に重ねる白い光。1枚ぶんの絵を先に作っておき、パネルごとに貼る（TILE_GLOW：まん中の白さ 0〜1）
const TILE_GLOW=.5,tileGlow=document.createElement('canvas');
{
  const w=tileGlow.width=tileGlow.height=TILE_U-1,c=tileGlow.getContext('2d'),r=c.createRadialGradient(w/2,w/2,0,w/2,w/2,w*.62);
  r.addColorStop(0,`rgba(255,255,255,${TILE_GLOW})`);r.addColorStop(.4,`rgba(255,255,255,${TILE_GLOW*.5})`);r.addColorStop(1,'rgba(255,255,255,0)');
  c.fillStyle=r;c.fillRect(0,0,w,w);
}
function tileRand(i,n){
  let h=Math.imul(i+1,0x9E3779B1)^Math.imul(n+7,0x85EBCA6B);
  h^=h>>>15;h=Math.imul(h,0x2C1B3C6D);h^=h>>>12;h=Math.imul(h,0x297A2D39);h^=h>>>15;
  return (h>>>0)/4294967296;
}
// パネル i の n 回目の色。5色のどれかを乱数で選び、明るさを少しだけ乱数で振る
function tileColor(i,n){
  const [deg,base]=TILE_COLORS[Math.floor(tileRand(i,n)*TILE_COLORS.length)],hue=deg/30,l=base+.05*(tileRand(i,n+5000)-.5),a=.96*Math.min(l,1-l);
  const ch=c=>{const k=(c+hue)%12;return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)))|0};
  return `rgb(${ch(0)},${ch(8)},${ch(4)})`;
}
function tilesFrame(now){
  tilesRaf=0;
  if(!mon.classList.contains('wall'))return;
  if(!reduce)tilesRaf=requestAnimationFrame(tilesFrame);
  if(document.body.classList.contains('solo'))return;      // 画面のみ表示では背景が見えないので、描かない
  const W=document.body.clientWidth||innerWidth,H=document.body.clientHeight||innerHeight,size=Math.max(TILE_MIN,Math.round(Math.min(W,H)*TILE_SIZE));
  // 回りながら消える演出（warp）の間は、回っても四隅が切れないよう、ウィンドウの対角線ぶんの広さまで、左右・上下に同じ列数ずつ描き足す。
  // パネルの番号は、描き足す前の左上から数える（i）ので、描き足しても、もとのパネルの色は変わらない
  const diag=warping?Math.hypot(W,H):0,kx=Math.max(0,Math.ceil((diag-W)/2/size)),ky=Math.max(0,Math.ceil((diag-H)/2/size));
  const cols=Math.ceil(W/size)+2+2*kx,rows=Math.ceil(H/size)+2+2*ky,cw=cols*TILE_U,ch=rows*TILE_U;
  if(tilesCv.width!==cw||tilesCv.height!==ch||tilesCv.dataset.size!==String(size)){
    tilesCv.width=cw;tilesCv.height=ch;tilesCv.dataset.size=size;
    // 左右・上下で同じだけはみ出すように、まん中にそろえる
    Object.assign(tilesCv.style,{width:cols*size+'px',height:rows*size+'px',left:(W-cols*size)/2+'px',top:(H-rows*size)/2+'px'});
    tilesCv.style.setProperty('--tb',(size*TILE_BLUR).toFixed(1)+'px');
  }
  const t=now/1000*TILE_SPEED,g=tilesG,u=TILE_U;
  g.fillStyle='#1b1030';g.fillRect(0,0,cw,ch);              // 目地の色（暗い紫）
  for(let y=0;y<rows;y++)for(let x=0;x<cols;x++){
    const i=(y-ky+200)*2000+(x-kx+200);
    g.fillStyle=tileColor(i,Math.floor(t/(TILE_P[0]+tileRand(i,-1)*(TILE_P[1]-TILE_P[0]))+tileRand(i,-2)));
    g.fillRect(x*u,y*u,u-1,u-1);
    g.drawImage(tileGlow,x*u,y*u);
  }
}
// 動きを減らす設定のときは、1コマだけ描いて止めておく（ウィンドウの大きさが変わったら描き直す）
function tilesSync(){if(!tilesRaf&&mon.classList.contains('wall'))tilesRaf=requestAnimationFrame(tilesFrame)}
addEventListener('resize',tilesSync);
// 右：早送り
toggleKnob('kff','ff',on=>{fast=on});
// 中：画面の背景に雪を降らせる（見た目の出し入れは style.css の #mon.snow）。
// 粗いマス目の canvas に、1〜2マスの粒と、きらめく結晶を描く。
// マスの大きさは、文字の大きさに合わせる（SNOW_CELL：文字の大きさの 3/16 ＝ 文字のドット3つ分）。
// 文字と同じ基準なので、画面の大きさや形が変わっても、文字に対する雪の大きさは変わらない。
// 枠があるときは、映る範囲がちょうど横200マスになる。画面のみ表示で横長のときは、マスが増えて、その分だけ粒と結晶も増える
// （SNOW_PER マスあたり、粒が SNOW_N 個、結晶が SNOW_STARS 個。多すぎないよう SNOW_MAX・SNOW_STARS_MAX まで）。
// 粒の位置は時刻から計算するので、止めて再開しても飛ばない
const snowCv=$('snow'),SNOW_CELL=3/16,SNOW_PER=200*150,SNOW_N=90,SNOW_MAX=600,SNOW_STARS=7,SNOW_STARS_MAX=21;
let snowOn=false,snowRaf=0,snowBits=null,snowStars=null,snowBox='',SNOW_W=200,SNOW_H=150;
function snowFrame(now){
  snowRaf=0;
  if(!snowOn)return;
  // 画面がつく（.lit）までは見えないので、描かない（動きを減らす設定のときは1回しか描かないので、いつでも描く）
  // 電源が切れる途中（.off）は描かない：最後の絵のまま、表示面と一緒につぶれて消える
  if(reduce||isLit()){
    // 大きさは、つぶれる前の大きさ（clientWidth / clientHeight）で測る。見えている大きさ（getBoundingClientRect）で測ると、
    // 電源を切って表示面が上下につぶれた瞬間に縦1マスの絵になり、それが引き伸ばされて、雪の粒が白い縦線になる
    const cw=snowCv.clientWidth,ch=snowCv.clientHeight,box=cw+'x'+ch;
    if(box!==snowBox&&cw>0&&ch>0){
      // 映る範囲の大きさが変わったときだけ、マスの数を決め直す
      snowBox=box;
      const cell=Math.max(1,parseFloat(getComputedStyle(term).fontSize)*SNOW_CELL||cw/200);
      SNOW_W=Math.max(8,Math.round(cw/cell));SNOW_H=Math.max(8,Math.round(ch/cell));
      snowCv.width=SNOW_W;snowCv.height=SNOW_H;
    }
    const H=SNOW_H,area=SNOW_W*H/SNOW_PER;
    const nBits=Math.min(snowBits.length,Math.round(SNOW_N*area)),nStars=Math.min(snowStars.length,Math.max(3,Math.round(SNOW_STARS*area)));
    const g=snowCv.getContext('2d'),t=now/1000;
    g.clearRect(0,0,SNOW_W,H);
    for(let i=0;i<nBits;i++){
      const p=snowBits[i],y=(p.y*H+p.v*t)%(H+2)-1,x=p.x*SNOW_W+Math.sin(t*.9+p.ph)*2;
      g.fillStyle=`rgba(230,240,255,${p.a})`;g.fillRect(Math.round(x),Math.round(y),p.s,p.s);
    }
    // 結晶（アスタリスク）：雪の粒にまじって、ふっと現れては消える。
    // 現れる：P 秒ごとに、毎回ちがう場所に出て、L 秒かけて薄く現れ、舞い落ちながら薄れて消える（残りの時間は出ない）
    // 舞う：左右に揺れ、形を「＋ → ＊ → × → ＊」と入れ替えて、くるくる回って見せる
    // きらめく：明るさをゆらし、ときどき一瞬だけ白く光って、腕の先が1マス伸びる
    const rnd=v=>{const q=Math.sin(v*12.9898)*43758.5453;return q-Math.floor(q)};
    for(let j=0;j<nStars;j++){
      const s=snowStars[j],tt=t+s.off,u=tt%s.P;
      if(u>s.L)continue;
      const cyc=Math.floor(tt/s.P),env=Math.min(1,u/.7,(s.L-u)/.7),n=s.n,c=(n-1)/2;
      const X=Math.round(4+rnd(cyc*7.13+s.id)*(SNOW_W-8-n)+Math.sin(t*s.f+s.ph)*s.sw);
      const Y=Math.round(rnd(cyc*3.71+s.id*1.37)*(H-n-s.v*s.L)+s.v*u);
      const flash=env>.6&&Math.sin(t*s.k+s.ph*5)>.985,step=Math.floor(t*s.r+s.ph)%4,plus=step!==2,cross=step!==0;
      g.fillStyle=flash?'#fff':`rgba(215,232,255,${env*s.a*(.35+.65*(.5+.5*Math.sin(t*s.w+s.ph*2)))})`;
      for(let i=0;i<n;i++){
        if(plus){g.fillRect(X+c,Y+i,1,1);g.fillRect(X+i,Y+c,1,1)}
        if(cross&&i>0&&i<n-1){g.fillRect(X+i,Y+i,1,1);g.fillRect(X+i,Y+n-1-i,1,1)}
      }
      if(flash){g.fillRect(X+c,Y-1,1,1);g.fillRect(X+c,Y+n,1,1);g.fillRect(X-1,Y+c,1,1);g.fillRect(X+n,Y+c,1,1)}
    }
  }
  // 動きを減らす設定のときは、降らせずに止まった雪を1回だけ描く
  if(!reduce)snowRaf=requestAnimationFrame(snowFrame);
}
toggleKnob('ksnow','snow',on=>{
  snowOn=on;
  if(!on)return;
  // 粒は3種類：遠くの小さく淡い粒が多く、近くの大きく明るい粒は少し。近いほど速く落ちる
  // 位置 x・y は、映る範囲に対する割合（0〜1）で持つ。いちばん多いときの数だけ作っておき、広さに応じて先頭から使う
  snowBits??=Array.from({length:SNOW_MAX},()=>{
    const k=Math.random(),far=k<.6,mid=k<.9;
    return {x:Math.random(),y:Math.random(),s:k<.75?1:2,ph:Math.random()*6.28,
      a:far?.15+Math.random()*.25:mid?.35+Math.random()*.3:.7+Math.random()*.3,
      v:(far?5:mid?9:14)*(.8+Math.random()*.4)};
  });
  // 結晶の大きさ n は 5・7・9 マス。P が出る間隔、L が出ている長さ（秒）、off が出るタイミングのずれ。
  // f と sw が揺れの速さと幅、v が落ちる速さ、r が回る速さ、w と k がきらめきの速さ
  snowStars??=Array.from({length:SNOW_STARS_MAX},(_,id)=>({n:[5,7,5,9,7,5,7][id%7],id,ph:Math.random()*6.28,
    P:5+Math.random()*4,L:2.6+Math.random()*1.6,off:Math.random()*9,
    v:3+Math.random()*3,f:.5+Math.random()*.5,sw:3+Math.random()*4,r:2+Math.random()*1.5,
    a:.45+Math.random()*.35,w:2+Math.random()*2,k:1.8+Math.random()*.9}));
  if(!snowRaf)snowRaf=requestAnimationFrame(snowFrame);
});

// ---- 11. 画面の操作 ----
// クリックと同じ操作：Enter 待ちなら先へ、消えていれば起動、流れていれば一時停止／再開
function togglePause(){if(playing&&humDone())setPause(!paused)}
function tap(){if(advance){advance();return}if(!powering)boot();else togglePause()}
start.addEventListener('click',e=>{e.stopPropagation();boot()});
// 画面だけでなく、筐体や、まわりの背景を押しても、同じように働く。
// ボタン（前面の3つのボタンのすき間も含む）、右下・左下のボタンの列、設定パネルの上では、一時停止もやり直しもしない。
// ボタンをすばやく2回押しても、ダブルクリックやダブルタップとして数えない。ワープの間も受け付けない
const offStage=e=>warping||!!e.target.closest?.('button,a,input,.knobs,#dock,#dockL,#panel,#toast');
document.addEventListener('click',e=>{if(offStage(e))return;if(advance){advance();return}togglePause()});
// ダブルクリックで最初の起動からやり直す
document.addEventListener('dblclick',e=>{if(!offStage(e)&&powering)restart()});
// スマホ：ブラウザによってはダブルタップで dblclick が来ないので、2回のタップを自分で数える。
// 設定パネルを閉じるために外を押したとき（swallow）は、数えない
let lastTap=null;
document.addEventListener('pointerup',e=>{
  if(e.pointerType==='mouse')return;
  if(offStage(e)||swallow){lastTap=null;return}
  const t=e.timeStamp,near=lastTap&&Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<40;
  if(lastTap&&t-lastTap.t<350&&near){lastTap=null;if(powering)restart()}
  else lastTap={t,x:e.clientX,y:e.clientY};
});
// マウスやタッチで押したボタンには、フォーカスを残さない。
// 残したままだと、あとで押した Enter がそのボタンをもう一度押してしまう（文字の色が勝手に変わる、など）。
// キーボードで選んで押した場合（detail が 0）は、そのまま残す
document.addEventListener('click',e=>{
  const b=e.target.closest?.('button');
  if(b&&e.detail>0&&!panel.contains(b))b.blur();
},true);
let lastSpace=0;
window.addEventListener('keydown',e=>{
  if(warping||!panel.hidden||e.isComposing||e.repeat||e.target===volIn)return;
  // 右下・左下のボタンや前面パネルのボタンをキーボードで選んでいるときの Enter / Space は、そのボタンを押すだけ。
  // 画面の起動・一時停止・やり直しには使わない
  if(e.target.closest?.('#dock,#dockL,.front'))return;
  // Enter 待ちの間は、Enter か Space で先へ進む
  if(advance&&(e.key==='Enter'||e.key===' ')){e.preventDefault();lastSpace=0;advance();return}
  if(e.key==='Enter'&&!powering){e.preventDefault();boot()}
  // スペース：1回でクリックと同じ、すばやく2回でダブルクリックと同じ
  if(e.key===' '){
    e.preventDefault();
    const now=Date.now(),dbl=now-lastSpace<350;lastSpace=dbl?0:now;
    if(dbl&&powering)restart();else tap();
  }
});

// ---- 12. 編集パネル ----
function openPanel(open){
  panel.hidden=!open;editBtn.hidden=open;editBtn.setAttribute('aria-expanded',open);
  // 開いたら、パネルの中に入力の位置を移す。
  // タッチの端末では、編集欄に移すと画面のキーボードが開いてしまうので、パネルそのものに移す（編集欄は、押したときにだけ入力できる）
  if(!open)document.activeElement?.blur?.();
  else if(matchMedia('(hover:none),(pointer:coarse)').matches)panel.focus({preventScroll:true});
  else src.focus();
}
editBtn.addEventListener('click',()=>openPanel(true));
$('close').addEventListener('click',()=>openPanel(false));
panel.addEventListener('keydown',e=>{if(e.key==='Escape')openPanel(false)});
// 「操作方法」「編集方法」を開いたら、その中身が見えるところまでスクロールする
for(const d of panel.querySelectorAll('details'))d.addEventListener('toggle',()=>{if(d.open)d.scrollIntoView({block:'nearest',behavior:'smooth'})});
// パネルの外を押したら閉じる。その押下は画面の起動・一時停止には使わない
let swallow=false;
window.addEventListener('pointerdown',e=>{
  swallow=false;
  if(!panel.hidden&&!panel.contains(e.target)){swallow=true;openPanel(false)}
},true);
window.addEventListener('click',e=>{if(swallow){swallow=false;e.stopPropagation();e.preventDefault()}},true);
// 入力のたびに色分けし、自動で保存する。空にしたら保存を消す（次に開くとデフォルトに戻る）
let xT;
src.addEventListener('input',()=>{
  paint();
  text=src.value;
  if(text.trim()){pref.set(KEY.messages,text);from='saved'}else pref.del(KEY.messages);
  clearTimeout(xT);xT=setTimeout(showX,300);
});
src.addEventListener('scroll',()=>{hl.scrollTop=src.scrollTop});
$('play').addEventListener('click',()=>{
  text=src.value;
  openPanel(false);
  // いつも、起動音と発光から始める。
  //   消えているとき：起動する
  //   ついているとき：いったん消して、最初の起動からやり直す（restart）
  //   起動の途中（発光が消える前）：そのまま待つ。起動が終わると、この文章が流れる
  if(!powering)boot();
  else if(mon.classList.contains('lit')){if(humDone())restart();else play(parse(text))}
});
// リセット：保存を消してデフォルトの文章を表示する。画面に映している画像も消す
$('reset').addEventListener('click',async()=>{
  pref.del(KEY.image);showPic(null);
  pref.del(KEY.messages);try{history.replaceState(null,'',location.pathname)}catch(e){}
  [text,from]=await loadFile();src.value=text;paint();showX();
});
// 結果はボタンの文字を変えずに、画面の下に重ねて少しだけ出す（ボタンの位置が動かないように）
let toastT;
function toast(msg){
  const el=$('toast');el.textContent=msg;el.classList.add('show');
  clearTimeout(toastT);toastT=setTimeout(()=>el.classList.remove('show'),2000);
}
$('share').addEventListener('click',async()=>{
  if(src.value.replace(/\r/g,'').length>SHARE_MAX){toast(`長すぎて共有URLにできません（${SHARE_MAX.toLocaleString()}文字まで）`);return}
  const u=location.origin+location.pathname+'#'+await pack(src.value);
  // 先にアドレスバーへ反映しておく（コピーできない環境でもアドレスバーから取れる）
  try{history.replaceState(null,'',u)}catch(err){}
  try{await navigator.clipboard.writeText(u);toast('共有URLをコピーしました')}
  catch(err){toast('コピーできませんでした。アドレスバーの URL を使ってください')}
});
$('copy').addEventListener('click',async()=>{
  try{await navigator.clipboard.writeText(src.value);toast('文章をコピーしました')}
  catch(err){src.select();toast('文章を選択しました。Ctrl+C でコピーしてください')}
});

// ---- 13. 画面に映す画像 ----
// 選んだ画像は、このブラウザの中だけで扱う。どこにも送らず、共有URLにも入れない。
// 小さく描き直したものを data: URL にして、ローカルストレージに置くだけ。リセットで消える。
// 画面には、ガラスへの映り込みとして映す（見た目は style.css の #pic）
const pic=$('pic'),fileIn=$('file');
const PIC={sizes:[1280,960,640],quality:[.85,.8,.7]}; // 長い辺の大きさと画質。保存できなければ順に小さくする
// 保存してあるものを映すときは、data: の画像だけを受け付ける（外のアドレスを読みに行かないように）
const isPicUrl=u=>typeof u==='string'&&/^data:image\/(webp|jpeg|png);base64,/.test(u);
// 映り込みの見せ方。bulge：魚眼のゆがみの強さ（0 でゆがみなし）。maxW：描く絵の横幅の上限。
// mirror：true にすると、鏡のように左右を逆にして映す。
// clear：映り込みの上の走査線を消す強さ。明るさ × clear が 1 以上のところは、走査線がすっかり消える
const REFLECT={bulge:.4,maxW:900,mirror:false,clear:3};
const picfx=$('picfx');
let picImg=null,picGen=0,picBox='';
// 一度描いた映り込みは、画面の形（横×縦）ごとに取っておく。枠あり・枠なし・全画面を行き来しても、
// 同じ形なら描き直さずに、取っておいた絵をそのまま出す。画像を選び直したり消したりしたら、すべて捨てる。
// 中身は {cv：ゆがみを付けた絵, mask：走査線を打ち消す層の型抜きのアドレス（作っている途中は空）}
const picCache=new Map(),PIC_KEEP=4;
function clearPicCache(){for(const c of picCache.values())if(c.mask)URL.revokeObjectURL(c.mask);picCache.clear();picBox=''}
// 走査線を打ち消す層（style.css の #picfx）の型抜きを付け替える。url が空なら層ごと隠す
function setMask(url){
  const v=url?`url("${url}")`:'';
  picfx.style.webkitMaskImage=v;picfx.style.maskImage=v;
  picfx.hidden=!url;
}
// いまの画面の形に合わせた、描く絵の大きさ
function picShape(){
  const r=pic.getBoundingClientRect();
  if(r.width<2||r.height<2)return null;
  const W=Math.round(Math.min(REFLECT.maxW,r.width)),H=Math.max(2,Math.round(W*r.height/r.width));
  return {W,H,key:W+'x'+H};
}
function showPic(url){
  const ok=isPicUrl(url),g=++picGen;
  clearPicCache(); // 画像が変わる（か、なくなる）ので、取っておいた絵は使えない
  if(!ok){picImg=null;pic.hidden=true;setMask('');return}
  const im=new Image();
  // 読み込みを待つ間にリセットや選び直しがあったら、古いほうは映さない
  im.onload=()=>{if(g!==picGen)return;picImg=im;pic.hidden=false;drawPic()};
  im.onerror=()=>{if(g===picGen){picImg=null;pic.hidden=true;setMask('')}};
  im.src=url;
}
// いまの画面の形の映り込みを出す。その形の絵を取ってあればそれを使い、なければ描いて取っておく
function drawPic(){
  if(!picImg)return;
  const s=picShape();if(!s)return;
  const {W,H,key}=s;picBox=key;
  let c=picCache.get(key);
  if(c)picCache.delete(key);else c=renderPic(W,H,key);
  picCache.set(key,c); // 使ったものを、いちばん新しい位置へ
  // 取っておく数を超えたら、使っていない古いものから捨てる
  for(const [k,old] of picCache){if(picCache.size<=PIC_KEEP)break;if(old.mask)URL.revokeObjectURL(old.mask);picCache.delete(k)}
  pic.width=W;pic.height=H;pic.getContext('2d').drawImage(c.cv,0,0);
  // 型抜きがまだ出来ていなければ、出来るまで前のものを出したままにする
  if(c.mask)setMask(c.mask);
}
// 画像を画面いっぱいに広げ（はみ出す分は切る）、ふくらんだガラスに映ったように、魚眼のゆがみを付けて描く。
// 真ん中ほど大きく、端ほど縮んで映る。四隅は元の絵の四隅にぴったり合うので、すき間はできない
function renderPic(W,H,key){
  // まず、ゆがみのない絵を画面の形に合わせて描く
  const flat=document.createElement('canvas');flat.width=W;flat.height=H;
  const g=flat.getContext('2d');
  const k=Math.max(W/picImg.naturalWidth,H/picImg.naturalHeight),dw=picImg.naturalWidth*k,dh=picImg.naturalHeight*k;
  if(REFLECT.mirror){g.translate(W,0);g.scale(-1,1)}
  g.drawImage(picImg,(W-dw)/2,(H-dh)/2,dw,dh);
  const a=g.getImageData(0,0,W,H).data;
  // 次に、映す側の点ごとに、元の絵のどこを見るかを決めて写し取る。中心から離れるほど、元の絵の遠くを見る
  const cv=document.createElement('canvas');cv.width=W;cv.height=H;
  const o=cv.getContext('2d'),out=o.createImageData(W,H),b=out.data;
  const K=REFLECT.bulge,norm=1+2*K;
  for(let y=0;y<H;y++){
    const v=(y+.5)/H*2-1;
    for(let x=0;x<W;x++){
      const u=(x+.5)/W*2-1,f=(1+K*(u*u+v*v))/norm;
      const sx=Math.min(W-1.001,Math.max(0,(u*f+1)/2*W-.5)),sy=Math.min(H-1.001,Math.max(0,(v*f+1)/2*H-.5));
      const x0=sx|0,y0=sy|0,fx=sx-x0,fy=sy-y0,i=(y0*W+x0)*4,j=i+W*4,q=(y*W+x)*4;
      // まわりの4点をならして取る（ゆがませても、ぎざぎざにならないように）
      for(let c=0;c<3;c++)b[q+c]=(a[i+c]*(1-fx)+a[i+4+c]*fx)*(1-fy)+(a[j+c]*(1-fx)+a[j+4+c]*fx)*fy;
      b[q+3]=255;
    }
  }
  o.putImageData(out,0,0);
  // 映り込みの明るいところほど走査線を消すための型抜きを作る（半分の大きさで足りる）。
  // 白一色で、透けぐあいが「明るさ × clear」の絵。ブラウザの中で作って、その場で使うだけ
  const mw=Math.max(2,W>>1),mh=Math.max(2,H>>1),mc=document.createElement('canvas');mc.width=mw;mc.height=mh;
  const mg=mc.getContext('2d');mg.drawImage(cv,0,0,mw,mh);
  const md=mg.getImageData(0,0,mw,mh),d=md.data;
  for(let i=0;i<d.length;i+=4){
    const lum=(d[i]*.299+d[i+1]*.587+d[i+2]*.114)/255;
    d[i]=d[i+1]=d[i+2]=255;d[i+3]=Math.min(1,lum*REFLECT.clear)*255;
  }
  mg.putImageData(md,0,0);
  const c={cv,mask:''};
  // 出来上がるまでに画像が変わったり、この形の絵が捨てられたりしていたら、使わない
  mc.toBlob(bl=>{
    if(!bl||picCache.get(key)!==c)return;
    c.mask=URL.createObjectURL(bl);
    if(picBox===key)setMask(c.mask);
  });
  return c;
}
// 画面の形が変わったら（ウィンドウの大きさ・画面のみ表示・全画面）、その形の映り込みに替える。
// 前に描いたことのある形なら、取っておいた絵にその場で替える（待たないので、引き伸ばされた絵が一瞬見えることもない）。
// はじめての形は、ウィンドウを引っぱっている途中に何度も描かないよう、形が落ち着くのを少し待ってから描く
if(window.ResizeObserver){
  let t;
  new ResizeObserver(()=>{
    clearTimeout(t);
    if(!picImg)return;
    const s=picShape();if(!s||s.key===picBox)return;
    if(picCache.has(s.key))drawPic();else t=setTimeout(drawPic,150);
  }).observe(pic.parentNode);
}
// 画像ファイルを、描ける形に読み込む（ブラウザの中だけで行う）
async function readPicture(file){
  try{const b=await createImageBitmap(file);return {src:b,w:b.width,h:b.height}}catch(e){}
  const u=URL.createObjectURL(file);
  try{const im=new Image();im.src=u;await im.decode();return {src:im,w:im.naturalWidth,h:im.naturalHeight}}
  finally{URL.revokeObjectURL(u)}
}
// 長い辺を max までに縮めて data: URL にする。透明なところは画面の色で埋める
function shrink(p,max,q){
  const k=Math.min(1,max/Math.max(p.w,p.h)),c=document.createElement('canvas');
  c.width=Math.max(1,Math.round(p.w*k));c.height=Math.max(1,Math.round(p.h*k));
  const g=c.getContext('2d');g.fillStyle='#1e2421';g.fillRect(0,0,c.width,c.height);
  g.drawImage(p.src,0,0,c.width,c.height);
  const u=c.toDataURL('image/webp',q);
  return u.startsWith('data:image/webp')?u:c.toDataURL('image/jpeg',q); // WebP で書き出せないブラウザは JPEG
}
$('pick').addEventListener('click',()=>fileIn.click());
fileIn.addEventListener('change',async()=>{
  const f=fileIn.files[0];fileIn.value=''; // 同じファイルをもう一度選べるように空に戻す
  if(!f)return;
  let p;
  try{p=await readPicture(f);if(!p.w||!p.h)throw 0}
  catch(e){toast('画像を読み込めませんでした');return}
  let url,saved=false;
  for(let i=0;i<PIC.sizes.length&&!saved;i++){
    url=shrink(p,PIC.sizes[i],PIC.quality[i]);
    try{localStorage.setItem(KEY.image,url);saved=true}catch(e){}
  }
  p.src.close?.();
  showPic(url);
  toast(saved?'画像を画面に設定しました':'保存できなかったので、ページを閉じると画像は消えます');
});

// ---- はじめの表示 ----
showMute();showVol();showSolo();showFs();showPic(pref.get(KEY.image));
load();
})();
