// U盘离线便携包生成器：将选中的教材曲谱、教案要点、自建校歌与班级进度打成单个离线 .html 文件。
// 专治学校机房断网与“冰点还原卡”重启清空：拷进 U 盘，在任意教室白板电脑双击即开，零安装、零联网。
// 零运行时相对导入，便于 scripts/test-lib.mjs 独立单测。
import type { Melody } from "./jianpu";
import type { ClassProgressRecord } from "./teacher-workbench";

export type UsbPackedSong = {
  id: string;
  title: string;
  bookTitle: string;
  sourceTag: "教材" | "自建校歌";
  melody: Melody;
  planSummary?: string;
  boardNote?: string;
  homework?: string;
};

export type UsbPackPayload = {
  editionTitle: string;
  generatedAt: string;
  songs: UsbPackedSong[];
  classes: ClassProgressRecord[];
  teacherNote?: string;
};

const escHtml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** 将 JSON 安全嵌入 <script> 标签，彻底规避 </script> 与 HTML 注入风险。 */
export function safeEmbedJson(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c").replace(/>/g, "\\u003e").replace(/&/g, "\\u0026");
}

/** 估算生成后的离线单文件大小（KB）。 */
export function estimateUsbPackKb(html: string): number {
  return Math.max(1, Math.round(html.length / 1024));
}

/** 生成 100% 离线自包含的 U 盘随身讲谱包单页 HTML（双击 file:// 即开，内置简谱渲染、点小节播放、A-B循环、移调、三态词谱、画笔、指挥图式、随机点名与黑屏纯听）。 */
export function buildUsbOfflineHtml(payload: UsbPackPayload): string {
  const safeData = safeEmbedJson(payload);
  const title = `芽谱AI U盘离线讲谱包 · ${payload.editionTitle}`;
  const day = payload.generatedAt.slice(0, 10);

  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escHtml(title)}</title>
<style>
:root{--paper:#F7F9F8;--paper2:#EEF3F0;--sheet:#FFFFFF;--ink:#17221C;--ink2:#44544B;--ink3:#68766E;--pine:#1E7A4A;--pineD:#165B37;--seal:#AF4236;--ochre:#C98B2B;--line:#DCE5DF;--ui:"PingFang SC","Microsoft YaHei",system-ui,sans-serif;--serif:"Songti SC","SimSun",serif;--kai:"STKaiti","KaiTi",serif;}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:var(--paper);color:var(--ink);font:15px/1.6 var(--ui)}
.app{display:grid;grid-template-columns:280px minmax(0,1fr);height:100vh;overflow:hidden}
.side{display:flex;flex-direction:column;border-right:1px solid var(--line);background:var(--sheet);overflow:hidden}
.brand{padding:16px 16px 12px;border-bottom:1px solid var(--line);background:linear-gradient(135deg,#EDF6F0 0%,#FAF7EE 100%)}
.brand strong{display:block;font:700 18px/1.3 var(--serif);color:var(--pineD)}
.brand small{display:block;margin-top:3px;font-size:12px;color:var(--ink3)}
.search{padding:10px 12px;border-bottom:1px solid var(--line)}
.search input{width:100%;height:34px;padding:0 12px;border:1px solid var(--line);border-radius:999px;font:inherit;font-size:13.5px;background:var(--paper)}
.list{flex:1;overflow-y:auto;padding:10px}
.song-btn{display:grid;gap:2px;width:100%;text-align:left;padding:10px 12px;margin-bottom:6px;border:1px solid var(--line);border-radius:12px;background:#fff;cursor:pointer;font:inherit;transition:border-color .15s,background .15s}
.song-btn:hover{border-color:var(--pine)}
.song-btn.is-active{border-color:var(--pine);background:#EAF5EE}
.song-btn strong{font-size:14.5px;color:var(--ink);display:flex;align-items:center;justify-content:space-between;gap:6px}
.song-btn small{font-size:12px;color:var(--ink3)}
.tag{padding:1px 7px;border-radius:999px;font-size:11px;font-weight:700;background:#E6F2EB;color:var(--pineD)}
.tag.is-custom{background:#FBF2DE;color:#8A5612}
.cls-box{border-top:1px solid var(--line);padding:10px 12px;max-height:190px;overflow-y:auto;background:#FAFBF9}
.cls-box h3{margin:0 0 6px;font-size:12px;color:var(--ink3);letter-spacing:.08em}
.cls-item{font-size:12.5px;padding:5px 8px;margin-bottom:4px;border-radius:8px;background:#fff;border:1px solid var(--line)}
.cls-item b{color:var(--pineD)}
.main{position:relative;display:flex;flex-direction:column;min-width:0;overflow:hidden}
.top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px 16px;padding:14px 22px;border-bottom:1px solid var(--line);background:var(--sheet)}
.top h1{margin:0;font:600 clamp(22px,2.4vw,32px)/1.2 var(--kai);color:var(--ink)}
.top-meta{font-size:13px;color:var(--ink3)}
.controls{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding:10px 22px;border-bottom:1px solid var(--line);background:#FAFBF9}
.btn{height:34px;padding:0 13px;border:1px solid var(--line);border-radius:999px;background:#fff;color:var(--ink);font:600 13px/1 var(--ui);cursor:pointer;white-space:nowrap}
.btn:hover{border-color:var(--pine);color:var(--pine)}
.btn.is-primary{border-color:var(--pine);background:var(--pine);color:#fff}
.btn.is-stop{border-color:var(--seal);background:var(--seal);color:#fff}
.btn.is-on{border-color:var(--pine);background:#EAF5EE;color:var(--pineD)}
.seg{display:inline-flex;padding:2px;border:1px solid var(--line);border-radius:999px;background:#fff}
.seg button{height:28px;padding:0 10px;border:0;border-radius:999px;background:transparent;color:var(--ink2);font:600 12.5px/1 var(--ui);cursor:pointer}
.seg button.is-on{background:var(--pine);color:#fff}
.ctrl-lbl{display:inline-flex;align-items:center;gap:5px;font-size:12.5px;color:var(--ink2)}
.ctrl-lbl select{height:30px;padding:0 8px;border:1px solid var(--line);border-radius:999px;background:#fff;font:inherit}
.stage-wrap{position:relative;flex:1;overflow-y:auto;padding:20px 24px 80px}
.score{display:flex;flex-wrap:wrap;gap:18px 0;align-items:flex-end;background:var(--sheet);border:1px solid var(--line);border-radius:16px;padding:22px 20px;box-shadow:0 12px 30px -24px rgba(20,40,30,.35)}
.bar{position:relative;display:inline-flex;align-items:flex-end;gap:12px;padding:22px 14px 10px;border-right:1.5px solid #9EB0A6;cursor:pointer;transition:background .15s}
.bar:hover{background:#F4F9F6}
.bar.is-loop{background:#FBF6E8}
.bar-no{position:absolute;top:4px;left:6px;font-size:11px;color:var(--ink3);font-variant-numeric:tabular-nums}
.note{display:inline-flex;flex-direction:column;align-items:center;min-width:22px;padding:2px 3px;border-radius:6px;transition:background .08s,transform .08s}
.note.is-now{background:#1E7A4A;color:#fff;transform:scale(1.1)}
.note.is-now .lyr{color:#FFF9E6}
.pitch{position:relative;display:inline-flex;align-items:center;font:700 26px/1.15 "Segoe UI",system-ui,sans-serif;font-variant-numeric:tabular-nums;padding:0 2px}
.pitch.u1{border-bottom:2px solid currentColor;padding-bottom:2px}
.pitch.u2{border-bottom:4px double currentColor;padding-bottom:2px}
.acc{font-size:14px;margin-right:1px;font-weight:700}
.oct-hi{position:absolute;top:-11px;left:50%;transform:translateX(-50%);font-size:13px;line-height:1}
.oct-lo{position:absolute;bottom:-12px;left:50%;transform:translateX(-50%);font-size:13px;line-height:1}
.dot{font-size:18px;margin-left:2px;line-height:1}
.dash{font-weight:600;margin-left:6px;opacity:.72}
.lyr{margin-top:8px;min-height:20px;font:500 15px/1.2 var(--serif);color:var(--ink2)}
.lyr.is-hide{visibility:hidden}
.plan-card{margin-top:16px;padding:14px 18px;border:1px solid var(--line);border-radius:14px;background:#FAFBF9;display:grid;gap:8px;font-size:14px}
.plan-card b{color:var(--pineD)}
.board-pre{margin:4px 0 0;padding:10px 14px;border-radius:10px;background:#23372D;color:#F4F1E6;font:15px/1.8 var(--kai);white-space:pre-wrap}
.annot{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;z-index:10}
.annot.is-on{pointer-events:auto;cursor:crosshair;touch-action:none}
.float-card{position:fixed;right:20px;bottom:20px;z-index:20;width:300px;padding:14px;border:1px solid var(--line);border-radius:16px;background:rgba(255,255,255,.97);box-shadow:0 16px 36px -14px rgba(18,40,28,.45)}
.float-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.float-head strong{font-size:14px;color:var(--pineD)}
.blackout{position:fixed;inset:0;z-index:50;display:grid;place-items:center;background:#0C120F;color:#D7E2DC;text-align:center;cursor:pointer}
.blackout strong{display:block;font:400 34px/1.4 var(--kai);margin-bottom:8px}
.hint-bar{margin-top:10px;font-size:12.5px;color:var(--ink3);display:flex;flex-wrap:wrap;gap:8px 16px}
@media(max-width:860px){.app{grid-template-columns:1fr;grid-template-rows:auto 1fr}.side{max-height:220px;border-right:0;border-bottom:1px solid var(--line)}}
</style>
</head>
<body>
<div class="app">
  <aside class="side">
    <div class="brand">
      <strong>芽谱AI · U盘离线讲谱包</strong>
      <small>${escHtml(payload.editionTitle)} · 生成于 ${escHtml(day)} · 断网可用</small>
    </div>
    <div class="search"><input id="q" type="search" placeholder="搜索本包曲目…"></div>
    <div class="list" id="songList"></div>
    <div class="cls-box" id="clsBox" hidden></div>
  </aside>
  <main class="main">
    <header class="top">
      <div>
        <h1 id="songTitle">请选择曲目</h1>
        <div class="top-meta" id="songMeta">点击左侧曲目即可全屏讲谱播放（零联网）</div>
      </div>
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <button class="btn" id="btnConduct" type="button">指挥图式</button>
        <button class="btn" id="btnRoll" type="button">随机点名</button>
        <button class="btn" id="btnPen" type="button">画笔批注</button>
        <button class="btn" id="btnClearPen" type="button" hidden>清屏</button>
        <button class="btn" id="btnBlack" type="button">黑屏(B)</button>
      </div>
    </header>
    <div class="controls">
      <button class="btn is-primary" id="btnPlay" type="button">▶ 播放</button>
      <div class="seg" role="group" aria-label="词谱模式">
        <button type="button" data-lm="lyrics" class="is-on">词谱</button>
        <button type="button" data-lm="solfege">视唱</button>
        <button type="button" data-lm="recite">背唱</button>
      </div>
      <label class="ctrl-lbl">速度
        <select id="selRate"><option value="0.75">0.75×</option><option value="0.85">0.85×</option><option value="1" selected>原速 1×</option><option value="1.15">1.15×</option></select>
      </label>
      <label class="ctrl-lbl">移调
        <select id="selTrans"><option value="-4">-4</option><option value="-3">-3</option><option value="-2">-2</option><option value="-1">-1</option><option value="0" selected>原调</option><option value="1">+1</option><option value="2">+2</option><option value="3">+3</option><option value="4">+4</option></select>
      </label>
      <label class="ctrl-lbl"><input id="chkCount" type="checkbox" checked> 1小节预备拍</label>
      <button class="btn" id="btnClearLoop" type="button" hidden>取消 A-B 循环</button>
      <button class="btn" id="btnPlan" type="button" hidden>教案与板书</button>
    </div>
    <div class="stage-wrap" id="stageWrap">
      <div class="score" id="score"></div>
      <div class="hint-bar">
        <span>提示：单击任意小节直接从该小节起播 · 按住 Shift 单击两个小节可设 A-B 句段循环 · 按 B 键黑屏纯听。</span>
      </div>
      <div class="plan-card" id="planCard" hidden></div>
      <canvas class="annot" id="annot"></canvas>
    </div>
  </main>
</div>

<div class="float-card" id="conductCard" hidden>
  <div class="float-head"><strong id="condTitle">指挥图式</strong><button class="btn" id="closeConduct" type="button" style="height:26px;padding:0 10px">关闭</button></div>
  <svg id="condSvg" viewBox="0 0 240 190" style="width:100%;height:auto;background:#F7FAF8;border-radius:10px;border:1px solid #DCE5DF"></svg>
  <div style="display:flex;gap:6px;margin-top:8px">
    <button class="btn is-primary" id="condToggle" type="button" style="flex:1">▶ 挥拍</button>
    <select id="condMeter" class="btn" style="padding:0 8px"><option value="2/4">2/4</option><option value="3/4">3/4</option><option value="4/4" selected>4/4</option><option value="6/8">6/8</option></select>
  </div>
</div>

<div class="float-card" id="rollCard" hidden>
  <div class="float-head"><strong>随机点名（自动去重）</strong><button class="btn" id="closeRoll" type="button" style="height:26px;padding:0 10px">关闭</button></div>
  <div id="rollOut" style="font:400 30px/1.3 var(--kai);text-align:center;padding:12px;border-radius:12px;background:#F4F9F6;color:var(--pineD)">点击下方抽号</div>
  <div style="display:flex;gap:6px;margin-top:8px;align-items:center">
    <label style="font-size:12px">人数 <input id="rollMax" type="number" min="10" max="80" value="45" style="width:52px;height:30px;text-align:center;border:1px solid var(--line);border-radius:8px"></label>
    <button class="btn is-primary" id="rollGo" type="button" style="flex:1">抽一位</button>
    <button class="btn" id="rollReset" type="button">重置</button>
  </div>
</div>

<div class="blackout" id="blackout" hidden>
  <div><strong id="blackTitle">闭眼聆听</strong><p style="opacity:.75;margin:0">按 B 键或轻点屏幕恢复画面（音频播放不会中断）</p></div>
</div>

<script id="yapu-pack-data" type="application/json">${safeData}</script>
<script>
(function(){
const PACK=JSON.parse(document.getElementById("yapu-pack-data").textContent);
const SEMI=[0,0,2,4,5,7,9,11];
const esc=(s)=>String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
let active=PACK.songs[0]||null, lyricMode="lyrics", rate=1, trans=0, loopA=null, loopB=null;
let playing=false, timers=[], audioCtx=null, sessionGain=null, activeOscs=[], penOn=false, drawing=false, strokes=[], curStroke=null;
let rollHistory=[];

function ctx(){ if(!audioCtx) audioCtx=new (window.AudioContext||window.webkitAudioContext)(); if(audioCtx.state==="suspended") audioCtx.resume(); return audioCtx; }
function playTone(midi,dur,at,dest){
  const c=ctx(), f=440*Math.pow(2,(midi-69)/12);
  const g=c.createGain(), o1=c.createOscillator(), o2=c.createOscillator();
  o1.type="triangle"; o2.type="sine"; o1.frequency.value=f; o2.frequency.value=f*2;
  const g2=c.createGain(); g2.gain.value=0.18;
  o1.connect(g); o2.connect(g2).connect(g); g.connect(dest);
  g.gain.setValueAtTime(0.0001,at); g.gain.linearRampToValueAtTime(0.24,at+0.015);
  g.gain.exponentialRampToValueAtTime(0.0001,at+Math.max(0.09,dur*0.95));
  o1.start(at); o2.start(at); o1.stop(at+dur+0.04); o2.stop(at+dur+0.04);
  activeOscs.push(o1,o2);
}
function playClick(strong,at,dest){
  const c=ctx(), o=c.createOscillator(), g=c.createGain();
  o.type="sine"; o.frequency.value=strong?1520:1020;
  g.gain.setValueAtTime(0.0001,at); g.gain.exponentialRampToValueAtTime(strong?0.22:0.13,at+0.004); g.gain.exponentialRampToValueAtTime(0.0001,at+0.05);
  o.connect(g).connect(dest); o.start(at); o.stop(at+0.06);
  activeOscs.push(o);
}
function stopPlay(){
  playing=false; timers.forEach(clearTimeout); timers=[];
  if(sessionGain&&audioCtx){
    try{ sessionGain.gain.cancelScheduledValues(audioCtx.currentTime); sessionGain.gain.setValueAtTime(0,audioCtx.currentTime); sessionGain.disconnect(); }catch(e){}
  }
  activeOscs.forEach(o=>{ try{ o.stop(); }catch(e){} });
  activeOscs=[]; sessionGain=null;
  document.querySelectorAll(".note.is-now").forEach(el=>el.classList.remove("is-now"));
  const b=document.getElementById("btnPlay"); b.textContent="▶ 播放"; b.className="btn is-primary";
}
function startPlay(fromBar){
  if(!active||!active.melody||!active.melody.bars.length) return;
  stopPlay();
  playing=true;
  const b=document.getElementById("btnPlay"); b.textContent="■ 停止"; b.className="btn is-stop";
  const m=active.melody, secPerBeat=60/((m.bpm||96)*rate);
  const sBar=(loopA!=null&&loopB!=null)?Math.min(loopA,loopB):(fromBar||0);
  const eBar=(loopA!=null&&loopB!=null)?Math.max(loopA,loopB):(m.bars.length-1);
  const c=ctx();
  sessionGain=c.createGain(); sessionGain.gain.value=1; sessionGain.connect(c.destination);
  let t=c.currentTime+0.05;
  if(document.getElementById("chkCount").checked){
    const isEighth=/\\/8(?:\\D|$)/.test(m.meter||"");
    const stepSec=isEighth?secPerBeat*0.5:secPerBeat;
    const beats=m.meter.startsWith("3")?3:m.meter.startsWith("2")?2:m.meter.startsWith("6")?6:4;
    for(let i=0;i<beats;i++){ playClick(i===0,t+i*stepSec,sessionGain); }
    t+=beats*stepSec;
  }
  const flat=[];
  for(let bi=sBar;bi<=eBar;bi++){
    const bar=m.bars[bi]||[];
    for(let ni=0;ni<bar.length;ni++) flat.push({bi,ni,note:bar[ni]});
  }
  const baseNow=c.currentTime;
  for(let idx=0;idx<flat.length;idx++){
    const item=flat[idx], note=item.note, dur=(note.b||1)*secPerBeat;
    if(note.d>0&&note.d<=7&&!note.tie){
      let totalDur=dur, k=idx+1;
      while(k<flat.length&&flat[k].note.tie){ totalDur+=(flat[k].note.b||1)*secPerBeat; k++; }
      const midi=(m.tonicMidi||60)+SEMI[note.d]+12*(note.o||0)+(note.a||0)+trans;
      playTone(midi,totalDur,t,sessionGain);
    }
    const delay=Math.max(0,(t-baseNow)*1000);
    const id="n-"+item.bi+"-"+item.ni;
    timers.push(setTimeout(()=>{
      document.querySelectorAll(".note.is-now").forEach(el=>el.classList.remove("is-now"));
      const el=document.getElementById(id); if(el) el.classList.add("is-now");
    },delay));
    t+=dur;
  }
  const endDelay=Math.max(50,(t-baseNow)*1000+40);
  timers.push(setTimeout(()=>{
    if(!playing) return;
    if(loopA!=null&&loopB!=null) startPlay(sBar);
    else stopPlay();
  },endDelay));
}
function renderScore(){
  const host=document.getElementById("score"); host.innerHTML="";
  if(!active){ return; }
  const m=active.melody;
  document.getElementById("songTitle").textContent=active.title;
  document.getElementById("blackTitle").textContent="闭眼聆听 · "+active.title;
  document.getElementById("songMeta").textContent=[active.bookTitle,m.key,m.meter,"♩="+m.bpm,active.sourceTag].filter(Boolean).join(" · ");
  const hasPlan=Boolean(active.planSummary||active.boardNote||active.homework);
  document.getElementById("btnPlan").hidden=!hasPlan;
  const pc=document.getElementById("planCard"); pc.hidden=true;
  if(hasPlan){
    pc.innerHTML=(active.planSummary?"<div><b>教学重难点：</b>"+esc(active.planSummary)+"</div>":"")
      +(active.boardNote?"<div><b>板书设计：</b><pre class='board-pre'>"+esc(active.boardNote)+"</pre></div>":"")
      +(active.homework?"<div><b>课后练习：</b>"+esc(active.homework)+"</div>":"");
  }
  const hasLoop=loopA!=null&&loopB!=null;
  document.getElementById("btnClearLoop").hidden=!hasLoop;
  m.bars.forEach((bar,bi)=>{
    const div=document.createElement("div");
    div.className="bar"+(hasLoop&&bi>=Math.min(loopA,loopB)&&bi<=Math.max(loopA,loopB)?" is-loop":"");
    const no=document.createElement("span"); no.className="bar-no"; no.textContent=String(bi+1); div.appendChild(no);
    let firstLyric=bar.findIndex(n=>n.lyric);
    bar.forEach((note,ni)=>{
      const sp=document.createElement("span"); sp.className="note"; sp.id="n-"+bi+"-"+ni;
      const p=document.createElement("span");
      let base=note.b||1;
      if(note.tuplet) base=base*note.tuplet/(note.tuplet-1);
      else if(note.tri||note.triplet) base*=1.5;
      if(note.dots===1) base/=1.5;
      else if(note.dots===2) base/=1.75;
      const lines=base<0.19?3:base<0.38?2:base<0.75?1:0;
      p.className="pitch"+(lines>=2?" u2":lines===1?" u1":"");
      if(note.a){ const a=document.createElement("span"); a.className="acc"; a.textContent=note.a>0?"♯":"♭"; p.appendChild(a); }
      p.appendChild(document.createTextNode(note.d===9?"X":String(note.d)));
      if(note.o>0){ const o=document.createElement("span"); o.className="oct-hi"; o.textContent="·".repeat(note.o); p.appendChild(o); }
      if(note.o<0){ const o=document.createElement("span"); o.className="oct-lo"; o.textContent="·".repeat(-note.o); p.appendChild(o); }
      if(note.dots){ const dt=document.createElement("span"); dt.className="dot"; dt.textContent="·".repeat(note.dots); p.appendChild(dt); }
      const dashes=note.b>=2&&!note.dots?Math.round(note.b)-1:0;
      if(dashes>0){ const ds=document.createElement("span"); ds.className="dash"; ds.textContent=" -".repeat(dashes); p.appendChild(ds); }
      sp.appendChild(p);
      const lyr=document.createElement("span"); lyr.className="lyr"+(lyricMode==="solfege"?" is-hide":"");
      const raw=note.lyric||"";
      lyr.textContent=lyricMode==="recite"&&raw?(ni===firstLyric?raw:"＿"):raw;
      sp.appendChild(lyr);
      div.appendChild(sp);
    });
    div.onclick=(ev)=>{
      if(ev.shiftKey){
        if(loopA==null||(loopA!=null&&loopB!=null)){ loopA=bi; loopB=null; }
        else loopB=bi;
        renderScore();
      } else { startPlay(bi); }
    };
    host.appendChild(div);
  });
}
function renderList(filter){
  const list=document.getElementById("songList"); list.innerHTML="";
  const kw=(filter||"").trim().toLowerCase();
  PACK.songs.filter(s=>!kw||(s.title+s.bookTitle+s.sourceTag).toLowerCase().includes(kw)).forEach(s=>{
    const b=document.createElement("button"); b.type="button";
    b.className="song-btn"+(active&&active.id===s.id?" is-active":"");
    b.innerHTML="<strong><span>"+esc(s.title)+"</span><span class='tag"+(s.sourceTag==="自建校歌"?" is-custom":"")+"'>"+esc(s.sourceTag)+"</span></strong><small>"+esc(s.bookTitle)+" · "+esc(s.melody.key)+" · "+esc(s.melody.meter)+"</small>";
    b.onclick=()=>{ stopPlay(); active=s; loopA=null; loopB=null; renderList(document.getElementById("q").value); renderScore(); };
    list.appendChild(b);
  });
}
if(PACK.classes&&PACK.classes.length){
  const box=document.getElementById("clsBox"); box.hidden=false;
  box.innerHTML="<h3>平行班进度（"+PACK.classes.length+" 班）</h3>"+PACK.classes.map(c=>"<div class='cls-item'><b>"+esc(c.className)+"</b> · 《"+esc(c.workName)+"》"+(c.note?"<div style='color:#68766E;font-size:11.5px'>"+esc(c.note)+"</div>":"")+"</div>").join("");
}
document.getElementById("q").oninput=(e)=>renderList(e.target.value);
document.getElementById("btnPlay").onclick=()=>playing?stopPlay():startPlay(0);
document.querySelectorAll("[data-lm]").forEach(btn=>btn.onclick=()=>{
  lyricMode=btn.dataset.lm;
  document.querySelectorAll("[data-lm]").forEach(x=>x.classList.toggle("is-on",x===btn));
  renderScore();
});
document.getElementById("selRate").onchange=(e)=>{ rate=Number(e.target.value)||1; };
document.getElementById("selTrans").onchange=(e)=>{ trans=Number(e.target.value)||0; };
document.getElementById("btnClearLoop").onclick=()=>{ loopA=null; loopB=null; renderScore(); };
document.getElementById("btnPlan").onclick=()=>{ const p=document.getElementById("planCard"); p.hidden=!p.hidden; };
document.getElementById("btnBlack").onclick=()=>{ document.getElementById("blackout").hidden=false; };
document.getElementById("blackout").onclick=()=>{ document.getElementById("blackout").hidden=true; };
window.addEventListener("keydown",(e)=>{ if((e.key==="b"||e.key==="B")&&e.target.tagName!=="INPUT"){ const el=document.getElementById("blackout"); el.hidden=!el.hidden; } });

// 画笔
const cv=document.getElementById("annot"), wrap=document.getElementById("stageWrap");
function drawAll(){
  const w=wrap.clientWidth, h=Math.max(wrap.scrollHeight,wrap.clientHeight);
  cv.style.height=h+"px";
  if(cv.width!==w||cv.height!==h){ cv.width=w; cv.height=h; }
  const g=cv.getContext("2d"); g.clearRect(0,0,w,h); g.lineCap="round"; g.lineJoin="round"; g.strokeStyle="#C83E32"; g.lineWidth=3.5;
  strokes.forEach(s=>{ if(s.length<2) return; g.beginPath(); s.forEach((pt,i)=>i?g.lineTo(pt[0],pt[1]):g.moveTo(pt[0],pt[1])); g.stroke(); });
}
cv.onpointerdown=(e)=>{ if(!penOn) return; drawing=true; const r=cv.getBoundingClientRect(); curStroke=[[e.clientX-r.left,e.clientY-r.top]]; strokes.push(curStroke); };
cv.onpointermove=(e)=>{ if(!drawing) return; const r=cv.getBoundingClientRect(); curStroke.push([e.clientX-r.left,e.clientY-r.top]); drawAll(); };
window.addEventListener("pointerup",()=>{ drawing=false; });
document.getElementById("btnPen").onclick=()=>{ penOn=!penOn; cv.classList.toggle("is-on",penOn); document.getElementById("btnPen").classList.toggle("is-on",penOn); document.getElementById("btnClearPen").hidden=!penOn&&!strokes.length; drawAll(); };
document.getElementById("btnClearPen").onclick=()=>{ strokes=[]; drawAll(); };

// 随机点名
document.getElementById("btnRoll").onclick=()=>{ document.getElementById("rollCard").hidden=false; };
document.getElementById("closeRoll").onclick=()=>{ document.getElementById("rollCard").hidden=true; };
document.getElementById("rollReset").onclick=()=>{ rollHistory=[]; document.getElementById("rollOut").textContent="已重置"; };
document.getElementById("rollGo").onclick=()=>{
  const max=Math.max(10,Math.min(80,Number(document.getElementById("rollMax").value)||45));
  let pool=[]; for(let i=1;i<=max;i++) if(!rollHistory.includes(i)) pool.push(i);
  if(!pool.length){ rollHistory=[]; for(let i=1;i<=max;i++) pool.push(i); }
  const pick=pool[Math.floor(Math.random()*pool.length)]; rollHistory.push(pick);
  document.getElementById("rollOut").textContent=pick+" 号同学";
};

// 动态指挥图式
const PATS={"2/4":[[120,158],[120,34]],"3/4":[[102,158],[194,126],[112,32]],"4/4":[[120,158],[46,116],[196,112],[120,30]],"6/8":[[120,162],[76,136],[38,108],[164,128],[204,92],[120,28]]};
let condOn=false, condRaf=0, condStart=0;
function drawCond(phase){
  const m=document.getElementById("condMeter").value, pts=PATS[m]||PATS["4/4"], n=pts.length;
  const w=((phase%n)+n)%n, idx=Math.floor(w), t=w-idx, a=pts[idx], b=pts[(idx+1)%n];
  const x=a[0]+(b[0]-a[0])*t, y=a[1]+(b[1]-a[1])*t;
  let d="M "+pts[0][0]+" "+pts[0][1]; for(let i=1;i<n;i++) d+=" L "+pts[i][0]+" "+pts[i][1]; d+=" Z";
  document.getElementById("condSvg").innerHTML="<path d='"+d+"' fill='none' stroke='#C8D8CE' stroke-width='3' stroke-dasharray='5 4'/>"
    +pts.map((p,i)=>"<circle cx='"+p[0]+"' cy='"+p[1]+"' r='"+(condOn&&i===idx?13:9)+"' fill='"+(i===0?"#AF4236":"#1E7A4A")+"' opacity='"+(condOn&&i===idx?1:0.35)+"'/><text x='"+p[0]+"' y='"+(p[1]+4)+"' text-anchor='middle' font-size='11' fill='#fff' font-weight='700'>"+(i+1)+"</text>").join("")
    +"<circle cx='"+x.toFixed(1)+"' cy='"+y.toFixed(1)+"' r='6' fill='#194D35' stroke='#fff' stroke-width='2'/>";
}
function tickCond(now){ if(!condOn) return; const bpm=(active&&active.melody&&active.melody.bpm)||90; drawCond(((now-condStart)/1000)*(bpm/60)); condRaf=requestAnimationFrame(tickCond); }
document.getElementById("btnConduct").onclick=()=>{ document.getElementById("conductCard").hidden=false; drawCond(0); };
document.getElementById("closeConduct").onclick=()=>{ condOn=false; cancelAnimationFrame(condRaf); document.getElementById("conductCard").hidden=true; };
document.getElementById("condMeter").onchange=()=>drawCond(0);
document.getElementById("condToggle").onclick=()=>{
  condOn=!condOn;
  document.getElementById("condToggle").textContent=condOn?"■ 停止":"▶ 挥拍";
  if(condOn){ condStart=performance.now(); condRaf=requestAnimationFrame(tickCond); } else cancelAnimationFrame(condRaf);
};

renderList(""); renderScore();
})();
</script>
</body>
</html>`;
}
