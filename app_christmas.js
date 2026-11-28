'use strict';
// Text outline unit fix: 2026-08-02-1609
// iPadOS 15.4 より前の Safari は <dialog> 未対応。その場合は同じ見た目で
// 開閉できるように最小限の代替動作を入れる（未対応だと常時表示されてしまうため）。
(function(){
 const proto=window.HTMLDialogElement&&HTMLDialogElement.prototype;
 if(proto&&proto.showModal)return;
 document.documentElement.classList.add('no-dialog');
 for(const d of document.querySelectorAll('dialog')){
  Object.defineProperty(d,'open',{get(){return this.hasAttribute('open')}});
  d.showModal=function(){this.setAttribute('open','')};
  d.close=function(){this.removeAttribute('open')};
 }
})();
const $=id=>document.getElementById(id),canvas=$('view'),ctx=canvas.getContext('2d',{alpha:false});ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high';
const HOME_CAMERA={yaw:0,pitch:-0.24,zoom:0.74,panY:0.0};
const state={step:1,maxStep:1,shape:null,shapeConfirmed:false,width:40,height:45,diameter:40,thickness:2.0,text:'なまえ',fileName:'',textHeight:1.0,textExtruded:false,textGrouped:false,textStageReady:false,holePlaced:false,holeGrouped:false,holeDiameter:3.5,holeX:-21,holeY:0,yaw:HOME_CAMERA.yaw,pitch:HOME_CAMERA.pitch,zoom:HOME_CAMERA.zoom,panY:HOME_CAMERA.panY,drag:false,lastX:0,lastY:0,holeDrag:false,mesh:[],stl:''};
const COLORS={body:[35,160,205],text:[246,154,31],hole:[230,68,68]};
const history=[];
function snapshot(){const copy={};for(const [k,v] of Object.entries(state)){if(['mesh','stl','drag','lastX','lastY','holeDrag'].includes(k))continue;copy[k]=v}return copy}
function pushHistory(){history.push(snapshot());if(history.length>60)history.shift();updateUndoButton()}
function restoreSnapshot(s){for(const [k,v] of Object.entries(s))state[k]=v;syncUiFromState();setStep(state.step);update()}
function undoOperation(){const prev=history.pop();if(!prev)return;restoreSnapshot(prev);updateUndoButton();setInstruction('1つ前の操作に戻しました')}
function updateUndoButton(){const b=$('undoBtn');if(b)b.disabled=history.length===0}
function syncUiFromState(){
 $('widthRange').value=state.width;$('heightRange').value=state.height;$('diameterRange').value=state.diameter;$('thickRange').value=state.thickness;$('textInput').value=state.text;if($('fileNameInput'))$('fileNameInput').value=state.fileName;$('textHeight').value=state.textHeight;$('holeRange').value=state.holeDiameter;
 document.querySelectorAll('[data-shape]').forEach(x=>x.classList.toggle('selected',x.dataset.shape===state.shape));
 syncSizeControls();
 $('groupTextBtn').disabled=!state.textExtruded||state.textGrouped;$('groupHoleBtn').disabled=!state.holePlaced||state.holeGrouped;$('holeTool').classList.toggle('selected',state.holePlaced&&!state.holeGrouped);
 updateExtrudeButtonState();
 updateShapeDoneButtonState();
 updateGroupButtonStates();
}
function updateExtrudeButtonState(){
 const b=$('extrudeBtn');if(!b)return;
 b.classList.toggle('extruded',!!state.textExtruded);
 b.setAttribute('aria-pressed',state.textExtruded?'true':'false');
 b.textContent=state.textExtruded?'押し出し済み':'押し出し';
}
function updateShapeDoneButtonState(){
 const b=$('shapeDone');if(!b)return;
 b.classList.toggle('operation-complete',!!state.shapeConfirmed);
 b.setAttribute('aria-pressed',state.shapeConfirmed?'true':'false');
 b.textContent=state.shapeConfirmed?'この形で決定済み':'この形で決定';
}
function updateGroupButtonStates(){
 const textBtn=$('groupTextBtn'),holeBtn=$('groupHoleBtn');
 if(textBtn){
  textBtn.classList.toggle('operation-complete',!!state.textGrouped);
  textBtn.setAttribute('aria-pressed',state.textGrouped?'true':'false');
  textBtn.textContent=state.textGrouped?'グループ化済み':'グループ化';
 }
 if(holeBtn){
  holeBtn.classList.toggle('operation-complete',!!state.holeGrouped);
  holeBtn.setAttribute('aria-pressed',state.holeGrouped?'true':'false');
  holeBtn.textContent=state.holeGrouped?'グループ化（引き算）済み':'グループ化（引き算）';
 }
}
let pendingExplainStep=0;
function explain(step){pendingExplainStep=step;const d={1:['① オブジェクトを追加','<p>3DCADと3Dプリンタの基本を、クリスマスオーナメントづくりで学びましょう。</p><p>3DCADの最初は、各種立体（オブジェクト）を選択し、3Dの設計場所に置くところから始まります。</p><p>オーナメントの絵は、高い所・低い所の<b>凹凸</b>で表されています。下には名前を入れるプレートが付いています。</p><p><b>つくりたいオーナメントを選択してください。</b></p>'],2:['② 文字を入れる','<p>次に、下の名前プレートに文字を入れます。文字を決めた後は、「押し出し」といって、決めた厚み分を押し出して立体にします。</p><p>3DCADでは平面図形を押し出して自由に立体にできます。</p><p>文字が入ったら「グループ化」を行い、1つの立体（オブジェクト）にします。</p>'],3:['③ 穴をあける','<p>オーナメントに吊りひもを通す穴をあけます。右側のオブジェクト欄から円柱を選び、穴の位置を決めます。</p><p>先ほどは2つのオブジェクトを足しましたが、今回は穴のオブジェクトを取り去る「引き算」を行います。</p>'],4:['④ STLファイルで出力','<p>3Dプリンタで印刷するには、STL形式で保存（エクスポート）します。</p><p>STLファイルは、立体をたくさんの三角形で表現した数式と数値です。</p><p>このファイルを3Dプリンタ用アプリで読み込み、印刷します。</p>'],5:['⑤ 3Dプリンタで印刷の動画','<p>作成されたSTLファイルを3Dプリンタ用のデータ作成アプリ（スライサー）に読み込みます。</p><p>3Dプリンタを動かす命令に変えてから3Dプリンタに送られると印刷が始まります。</p><p>3Dプリンタでは、フィラメントと呼ばれる細いプラスチックの線を溶かして積み上げていきます。</p><p><b>プラスチックを溶かすので、先端は200度前後になります。</b></p>']}[step];if(!d)return;$('learnTitle').textContent=d[0];$('learnBody').innerHTML=d[1];$('learnDialog').showModal()}
$('startOk').onclick=()=> $('startDialog').close();$('startDialog').addEventListener('cancel',e=>e.preventDefault());
$('learnOk').onclick=()=>{
 const completedStep=pendingExplainStep;
 if(completedStep===2){state.textStageReady=true;setHomeCamera();update()}
 pendingExplainStep=0;
 $('learnDialog').close();
 if(completedStep===5)openPrintVideo();
};$('learnDialog').addEventListener('cancel',e=>e.preventDefault());
function dims(){return{w:state.width,h:state.height}}
// ═══ クリスマスオーナメントの形状定義 ═════════════════════════════════
// 各オーナメントは「アート枠」を [-1,1]×[-1,1]（v は上向き）に正規化した座標で、
// 円・楕円・角丸長方形・多角形・太線（ポリライン）の組み合わせとして定義する。
//   body   : 外形（シルエット）
//   raised : 一段高い凸部（+0.6mm）
//   high   : さらに高い凸部（+1.2mm）
//   recess : 凹部（-0.6mm の彫り込み）
//   cut:true を付けた図形は、同じリストの中で「引き算」になる。
// 下部には名前を入れるプレート（ラベル）を自動で付け、文字はそこに入る。
const ORN_RECESS=0.6,ORN_RAISE=0.6,ORN_HIGH=1.2,ORN_RIM=1.0;
const ORN_COLORS={floor:[22,112,156],raised:[92,192,232],high:[158,220,244]};
const OP={
 c:(x,y,r)=>({t:'c',x,y,r}),
 e:(x,y,rx,ry,a=0)=>({t:'e',x,y,rx,ry,ca:Math.cos(a),sa:Math.sin(a)}),
 b:(x,y,w,h,r=0,a=0)=>({t:'b',x,y,hw:w/2,hh:h/2,r,ca:Math.cos(a),sa:Math.sin(a)}),
 l:(pts,r)=>({t:'l',pts,r}),
 p:(pts)=>({t:'p',pts}),
 cut:q=>Object.assign({},q,{cut:true})
};
const mirX=pts=>pts.map(p=>[-p[0],p[1]]);
// 雪の結晶（6本の腕＋枝）
function flakeShape(cx,cy,R,lw){
 const out=[];
 for(let k=0;k<6;k++){
  const a=Math.PI/2+k*Math.PI/3,dx=Math.cos(a),dy=Math.sin(a);
  out.push(OP.l([[cx,cy],[cx+dx*R,cy+dy*R]],lw));
  for(const f of [.42,.7]){
   const bx=cx+dx*R*f,by=cy+dy*R*f,bl=R*(f<.5?.34:.24);
   for(const s of [-1,1]){const ba=a+s*Math.PI/4;out.push(OP.l([[bx,by],[bx+Math.cos(ba)*bl,by+Math.sin(ba)*bl]],lw*.85))}
  }
 }
 out.push(OP.c(cx,cy,lw*2.2));
 return out;
}
const ORN={
 gingerbread:{name:'ジンジャー',hue:28,sat:55,hole:[0,.8],
  body:[OP.c(0,.6,.3),OP.b(0,.04,.66,.72,.26),OP.l([[-.18,.24],[-.74,.4]],.15),OP.l([[.18,.24],[.74,.4]],.15),OP.l([[-.14,-.18],[-.42,-.78]],.17),OP.l([[.14,-.18],[.42,-.78]],.17)],
  raised:[OP.p([[-.21,.37],[0,.28],[-.21,.19]]),OP.p(mirX([[-.21,.37],[0,.28],[-.21,.19]])),OP.c(0,.28,.06),OP.c(0,.1,.065),OP.c(0,-.09,.065),
   OP.l([[-.51,.49],[-.57,.42],[-.5,.35],[-.57,.28],[-.5,.21]],.032),OP.l(mirX([[-.51,.49],[-.57,.42],[-.5,.35],[-.57,.28],[-.5,.21]]),.032),
   OP.l([[-.44,-.38],[-.37,-.46],[-.3,-.38],[-.23,-.46],[-.16,-.38]],.032),OP.l(mirX([[-.44,-.38],[-.37,-.46],[-.3,-.38],[-.23,-.46],[-.16,-.38]]),.032)],
  high:[],
  recess:[OP.c(-.11,.66,.055),OP.c(.11,.66,.055),OP.l([[-.13,.54],[-.06,.48],[.06,.48],[.13,.54]],.032)]},
 snowflake:{name:'雪の結晶',hue:200,sat:50,hole:[0,.8],
  body:[OP.c(0,.02,.64),...[0,1,2,3,4,5].map(k=>{const a=Math.PI/2+k*Math.PI/3;return OP.c(Math.cos(a)*.62,.02+Math.sin(a)*.62,.3)})],
  raised:flakeShape(0,.02,.74,.05),
  high:[OP.c(0,.02,.09)],
  recess:[0,1,2,3,4,5].map(k=>{const a=Math.PI/2+Math.PI/6+k*Math.PI/3;return OP.c(Math.cos(a)*.5,.02+Math.sin(a)*.5,.055)})},
 santa:{name:'サンタ',hue:0,sat:65,hole:[-.12,.7],
  body:[OP.c(0,.02,.5),OP.p([[-.66,.28],[.62,.28],[.58,.5],[.38,.74],[.05,.88],[-.3,.84],[-.56,.6]]),OP.l([[.3,.76],[.62,.62],[.74,.44]],.11),OP.c(.76,.4,.17),OP.b(0,.26,1.42,.26,.13),
   OP.c(-.52,-.08,.24),OP.c(-.46,-.38,.28),OP.c(-.2,-.6,.3),OP.c(.2,-.6,.3),OP.c(.46,-.38,.28),OP.c(.52,-.08,.24),OP.c(0,-.7,.3)],
  raised:[OP.p([[-.66,.28],[.62,.28],[.58,.5],[.38,.74],[.05,.88],[-.3,.84],[-.56,.6]]),OP.l([[.3,.76],[.62,.62],[.74,.44]],.11),
   OP.c(-.52,-.08,.24),OP.c(-.46,-.38,.28),OP.c(-.2,-.6,.3),OP.c(.2,-.6,.3),OP.c(.46,-.38,.28),OP.c(.52,-.08,.24),OP.c(0,-.7,.3),OP.cut(OP.e(0,.03,.37,.25))],
  high:[OP.b(0,.26,1.42,.26,.13),OP.c(.76,.4,.15),OP.e(-.14,-.12,.17,.075,.25),OP.e(.14,-.12,.17,.075,-.25),OP.c(0,-.02,.075)],
  recess:[OP.c(-.17,.08,.055),OP.c(.17,.08,.055)]},
 ball:{name:'ボール',hue:355,sat:65,hole:[0,.86],
  body:[OP.c(0,-.12,.76),OP.b(0,.7,.38,.2,.04),OP.c(0,.86,.13)],
  raised:[...flakeShape(.2,-.06,.3,.035),OP.c(-.4,.22,.09),OP.c(-.12,.42,.06),OP.c(.38,.36,.07),OP.c(-.52,-.14,.07),OP.c(-.26,-.34,.06),OP.c(.52,-.4,.06)],
  high:[OP.b(0,.7,.38,.2,.04),OP.e(-.17,.6,.15,.07,.3),OP.e(.17,.6,.15,.07,-.3)],
  recess:[OP.c(0,-.12,.69),OP.cut(OP.c(0,-.12,.645))]},
 present:{name:'プレゼント',hue:140,sat:45,dv:-.06,hole:[0,.86],
  body:[OP.b(0,-.22,1.3,.98,.06),OP.b(0,.36,1.46,.28,.05),OP.e(-.27,.64,.28,.17,-.5),OP.e(.27,.64,.28,.17,.5),OP.c(0,.6,.11),OP.c(0,.84,.13)],
  raised:[OP.b(0,.36,1.46,.28,.05),OP.b(0,-.22,.2,.98),OP.b(0,-.25,1.3,.16)],
  high:[OP.b(0,.36,.2,.28),OP.e(-.27,.64,.28,.17,-.5),OP.e(.27,.64,.28,.17,.5),OP.cut(OP.e(-.29,.65,.13,.06,-.5)),OP.cut(OP.e(.29,.65,.13,.06,.5)),OP.c(0,.6,.1),
   OP.p([[-.04,.56],[-.24,.26],[-.12,.26],[.02,.5]]),OP.p(mirX([[-.04,.56],[-.24,.26],[-.12,.26],[.02,.5]]))],
  recess:[OP.c(-.42,.06,.05),OP.c(.42,.06,.05),OP.c(-.25,.12,.04),OP.c(.25,.12,.04),OP.c(-.42,-.47,.05),OP.c(.42,-.47,.05)]},
 snowman:{name:'雪だるま',hue:210,sat:18,hole:[0,.84],
  body:[OP.c(0,.32,.32),OP.c(0,-.38,.52),OP.b(0,.62,.62,.09,.04),OP.b(0,.8,.38,.32,.03),
   OP.l([[-.44,-.12],[-.84,.12]],.05),OP.l([[-.75,.07],[-.82,.24]],.04),OP.l([[-.75,.07],[-.94,.04]],.04),
   OP.l([[.44,-.12],[.84,.12]],.05),OP.l([[.75,.07],[.82,.24]],.04),OP.l([[.75,.07],[.94,.04]],.04)],
  raised:[OP.b(0,.04,.6,.14,.07),OP.p([[.08,.02],[.24,.02],[.3,-.34],[.14,-.34]]),OP.p([[0,.34],[.24,.29],[0,.25]]),
   OP.l([[-.44,-.12],[-.84,.12]],.05),OP.l([[-.75,.07],[-.82,.24]],.04),OP.l([[-.75,.07],[-.94,.04]],.04),
   OP.l([[.44,-.12],[.84,.12]],.05),OP.l([[.75,.07],[.82,.24]],.04),OP.l([[.75,.07],[.94,.04]],.04)],
  high:[OP.b(0,.62,.62,.09,.04),OP.b(0,.8,.38,.32,.03)],
  recess:[OP.c(-.11,.41,.05),OP.c(.11,.41,.05),OP.c(-.13,.2,.034),OP.c(-.045,.165,.034),OP.c(.045,.165,.034),OP.c(.13,.2,.034),OP.c(0,-.2,.055),OP.c(0,-.42,.055)]},
 stocking:{name:'くつ下',hue:350,sat:60,dv:-.14,hole:[-.16,.79],
  body:[OP.b(-.16,.74,.72,.28,.09),OP.b(-.16,.25,.56,.86,.06),OP.e(.06,-.26,.56,.28),OP.c(.42,-.24,.28),OP.c(-.3,-.26,.18)],
  raised:[OP.c(-.36,-.32,.22),OP.c(.58,-.26,.26),...flakeShape(-.16,.25,.22,.035)],
  high:[OP.b(-.16,.74,.72,.28,.09)],
  recess:[OP.c(-.36,-.02,.045),OP.c(.04,-.04,.045),OP.c(.16,-.3,.045),OP.c(-.36,.52,.04),OP.c(.04,.5,.04)]},
 bell:{name:'ベル',hue:45,sat:75,dv:-.14,hole:[0,.87],
  body:[OP.c(0,.2,.38),OP.p([[-.38,.2],[.38,.2],[.42,-.05],[.52,-.25],[.72,-.42],[-.72,-.42],[-.52,-.25],[-.42,-.05]]),OP.b(0,-.46,1.5,.17,.085),OP.c(0,-.6,.13),
   OP.e(-.42,.5,.32,.18,-.35),OP.e(.42,.5,.32,.18,.35),OP.e(-.17,.76,.2,.09,-.4),OP.e(.17,.76,.2,.09,.4),OP.c(0,.87,.12),OP.l([[0,.48],[0,.82]],.075)],
  raised:[OP.b(0,-.46,1.5,.17,.085),OP.e(-.17,.76,.2,.09,-.4),OP.e(.17,.76,.2,.09,.4),
   OP.p([[-.08,.48],[-.42,.08],[-.28,.04],[0,.42]]),OP.p(mirX([[-.08,.48],[-.42,.08],[-.28,.04],[0,.42]]))],
  high:[OP.e(-.42,.5,.32,.18,-.35),OP.e(.42,.5,.32,.18,.35),OP.cut(OP.e(-.44,.51,.15,.07,-.35)),OP.cut(OP.e(.44,.51,.15,.07,.35)),OP.c(0,.48,.11),
   OP.c(-.06,.71,.055),OP.c(.07,.72,.055)],
  recess:[OP.l([[-.5,-.28],[-.36,-.06],[-.3,.14]],.035),OP.l([[-.56,-.33],[.56,-.33]],.03)]}
};
// ── 距離関数（負＝内側）────────────────────────────────────────────
function sdRBox(x,y,hx,hy,r){const qx=Math.abs(x)-hx+r,qy=Math.abs(y)-hy+r;return Math.hypot(Math.max(qx,0),Math.max(qy,0))+Math.min(Math.max(qx,qy),0)-r}
function sdSeg(px,py,ax,ay,bx,by){const ex=bx-ax,ey=by-ay,wx=px-ax,wy=py-ay,l=ex*ex+ey*ey,t=l?Math.max(0,Math.min(1,(wx*ex+wy*ey)/l)):0;return Math.hypot(wx-ex*t,wy-ey*t)}
function sdPoly(px,py,pts){
 let d=Infinity,s=1;const n=pts.length;
 for(let i=0,j=n-1;i<n;j=i++){
  const xi=pts[i][0],yi=pts[i][1],ex=pts[j][0]-xi,ey=pts[j][1]-yi,wx=px-xi,wy=py-yi;
  const t=Math.max(0,Math.min(1,(wx*ex+wy*ey)/(ex*ex+ey*ey))),bx=wx-ex*t,by=wy-ey*t;d=Math.min(d,bx*bx+by*by);
  const c1=py>=yi,c2=py<pts[j][1],c3=ex*wy>ey*wx;if((c1&&c2&&c3)||(!c1&&!c2&&!c3))s=-s;
 }
 return s*Math.sqrt(d);
}
function sdPrim(q,u,v){
 switch(q.t){
  case 'c':return Math.hypot(u-q.x,v-q.y)-q.r;
  case 'e':{const dx=u-q.x,dy=v-q.y,px=dx*q.ca+dy*q.sa,py=-dx*q.sa+dy*q.ca;const k0=Math.hypot(px/q.rx,py/q.ry),k1=Math.hypot(px/(q.rx*q.rx),py/(q.ry*q.ry));return k1<1e-9?-Math.min(q.rx,q.ry):k0*(k0-1)/k1}
  case 'b':{const dx=u-q.x,dy=v-q.y;return sdRBox(dx*q.ca+dy*q.sa,-dx*q.sa+dy*q.ca,q.hw,q.hh,q.r)}
  case 'l':{let d=Infinity;const p=q.pts;for(let i=0;i+1<p.length;i++)d=Math.min(d,sdSeg(u,v,p[i][0],p[i][1],p[i+1][0],p[i+1][1]));return d-q.r}
  case 'p':return sdPoly(u,v,q.pts);
 }
 return 1e9;
}
function sdList(list,u,v){
 if(!list||!list.length)return 1e9;
 let a=1e9,c=1e9;
 for(const q of list){const d=sdPrim(q,u,v);if(q.cut){if(d<c)c=d}else if(d<a)a=d}
 return c<1e9?Math.max(a,-c):a;
}
// アート枠・名前プレートの配置（mm）
function ornLayout(w=state.width,h=state.height){
 const ph=Math.max(8.5,Math.min(12,h*.21)),yb=-h/2+ph*.15,ax=w/2,ay=(h/2-yb)/2;
 return{w,h,ph,pw:w*.84,pr:Math.min(4,ph/3),plateCy:-h/2+ph/2,ax,ay,acy:(h/2+yb)/2,s:Math.min(ax,ay)};
}
// 名前を入れる範囲（プレートの縁取りの内側）
function textBox(){const L=ornLayout(),m=ORN_RIM+.9;return{cx:0,cy:L.plateCy,w:Math.max(6,L.pw-2*m),h:Math.max(4,L.ph-2*m)}}
// 1点での各高さ層の距離値 [本体, 本体上面(凹部を除く), 凸部, 高い凸部, プレート]
function ornFields(x,y,C){
 const L=C.L,def=C.def,u=x/L.ax,v=(y-L.acy)/L.ay-(def.dv||0),s=L.s;
 const fPlate=sdRBox(x,y-L.plateCy,L.pw/2,L.ph/2,L.pr);
 const fBox=sdRBox(x,y,L.w/2,L.h/2,0);
 let fb=Math.max(Math.min(sdList(def.body,u,v)*s,fPlate),fBox);
 const off=.5-fPlate;                                // 正＝プレートの上（模様を入れない）
 const fRim=Math.max(fPlate,-(fPlate+ORN_RIM));      // プレートの縁取り
 let fr=Math.min(Math.max(sdList(def.raised,u,v)*s,fb+.5,off),fRim);
 let fh=Math.max(sdList(def.high,u,v)*s,fb+.5,off);
 const fc=Math.max(sdList(def.recess,u,v)*s,fb+.9,off,.3-Math.min(fr,fh));
 let fu=Math.max(fb,-fc);
 if(C.hole){const hd=C.hole.r-Math.hypot(x-C.hole.x,y-C.hole.y);fb=Math.max(fb,hd);fu=Math.max(fu,hd);fr=Math.max(fr,hd);fh=Math.max(fh,hd)}
 return[fb,fu,fr,fh,fPlate];
}
function ornBodyAt(x,y){const def=ORN[state.shape];if(!def)return 1;return ornFields(x,y,{def,L:ornLayout()})[0]}
// ── マーチングスクエア法で距離場から輪郭線（外形=反時計回り、穴=時計回り）を作る ──
function marchingSquares(F,nx,ny,x0,y0,st){
 const next=new Map(),pos=new Map();
 const point=k=>{
  let p=pos.get(k);if(p)return p;
  const idx=k>>1,i=idx%nx,j=(idx/nx)|0;
  if(k&1){const a=F[j*nx+i],b=F[(j+1)*nx+i],t=a/(a-b);p=[x0+i*st,y0+(j+t)*st]}
  else{const a=F[j*nx+i],b=F[j*nx+i+1],t=a/(a-b);p=[x0+(i+t)*st,y0+j*st]}
  pos.set(k,p);return p;
 };
 const cr=[];
 for(let j=0;j<ny-1;j++)for(let i=0;i<nx-1;i++){
  const v0=F[j*nx+i],v1=F[j*nx+i+1],v2=F[(j+1)*nx+i+1],v3=F[(j+1)*nx+i];
  const ins=[v0<0,v1<0,v2<0,v3<0];
  if(ins[0]===ins[1]&&ins[1]===ins[2]&&ins[2]===ins[3])continue;
  const E=[(j*nx+i)*2,(j*nx+i+1)*2+1,((j+1)*nx+i)*2,(j*nx+i)*2+1];
  cr.length=0;
  for(let k=0;k<4;k++){const a=ins[k],b=ins[(k+1)&3];if(a!==b)cr.push({key:E[k],exit:a})}
  const n=cr.length,centerIn=(v0+v1+v2+v3)/4<0;
  for(let m=0;m<n;m++){if(!cr[m].exit)continue;const partner=n===2?cr[(m+1)%2]:cr[centerIn?(m+1)%4:(m+3)%4];next.set(cr[m].key,partner.key)}
 }
 const loops=[],seen=new Set();
 for(const start of next.keys()){
  if(seen.has(start))continue;
  const loop=[];let k=start,guard=0;
  while(k!==undefined&&!seen.has(k)&&guard++<1e6){seen.add(k);loop.push(point(k));k=next.get(k)}
  if(loop.length>2)loops.push(loop);
 }
 return loops;
}
// 閉じた輪郭のダグラス・ポーカー簡略化
function simplifyLoop(pts,tol){
 const n=pts.length;if(n<8)return pts;
 let far=0,fd=-1;for(let i=1;i<n;i++){const d=(pts[i][0]-pts[0][0])**2+(pts[i][1]-pts[0][1])**2;if(d>fd){fd=d;far=i}}
 const keep=new Uint8Array(n);keep[0]=keep[far]=1;
 const stack=[[0,far],[far,n]],t2=tol*tol;
 while(stack.length){
  const [a,b]=stack.pop();if(b-a<2)continue;
  const A=pts[a],B=pts[b%n];let mi=-1,md=t2;
  for(let i=a+1;i<b;i++){const s=sdSeg(pts[i][0],pts[i][1],A[0],A[1],B[0],B[1]);if(s*s>md){md=s*s;mi=i}}
  if(mi>=0){keep[mi]=1;stack.push([a,mi],[mi,b])}
 }
 const out=pts.filter((_,i)=>keep[i]);
 return out.length>=3?out:pts;
}
const ornCache={key:null,val:null};
function ornamentContours(){
 const def=ORN[state.shape];if(!def)return null;
 const L=ornLayout(),hole=state.holeGrouped?{x:state.holeX,y:state.holeY,r:state.holeDiameter/2}:null;
 const key=[state.shape,L.w,L.h,hole?`${hole.x.toFixed(2)},${hole.y.toFixed(2)},${hole.r}`:''].join('|');
 if(ornCache.key===key)return ornCache.val;
 const st=.28,x0=-L.w/2-2*st,y0=-L.h/2-2*st,nx=Math.ceil((L.w+4*st)/st)+1,ny=Math.ceil((L.h+4*st)/st)+1;
 const F=[0,1,2,3].map(()=>new Float32Array(nx*ny)),C={def,L,hole};
 for(let j=0;j<ny;j++)for(let i=0;i<nx;i++){const r=ornFields(x0+i*st,y0+j*st,C),k=j*nx+i;F[0][k]=r[0];F[1][k]=r[1];F[2][k]=r[2];F[3][k]=r[3]}
 const val=F.map(f=>marchingSquares(f,nx,ny,x0,y0,st).map(l=>simplifyLoop(l,.035)));
 ornCache.key=key;ornCache.val=val;
 return val;
}
// パレット用アイコン（凹凸を色の濃淡で表示）
function hslRgb(h,s,l){s/=100;l/=100;const k=n=>(n+h/30)%12,a=s*Math.min(l,1-l),f=n=>l-a*Math.max(-1,Math.min(k(n)-3,9-k(n),1));return[f(0)*255,f(8)*255,f(4)*255]}
function drawOrnamentIcon(cv,id){
 const def=ORN[id];if(!def)return;
 const W=cv.width,H=cv.height,g=cv.getContext('2d'),img=g.createImageData(W,H),L=ornLayout(40,45),C={def,L};
 const sc=Math.min(W/(L.w+2),H/(L.h+2));
 const pal=[hslRgb(def.hue,def.sat,30),hslRgb(def.hue,def.sat,50),hslRgb(def.hue,def.sat,66),hslRgb(def.hue,def.sat,82)],plate=[200,232,248],rim=[150,205,235];
 for(let py=0;py<H;py++)for(let px=0;px<W;px++){
  const x=(px+.5-W/2)/sc,y=(H/2-py-.5)/sc,f=ornFields(x,y,C),o=(py*W+px)*4;
  const al=Math.max(0,Math.min(1,.5-f[0]*sc));if(!al)continue;
  let c;
  if(f[4]<0)c=f[2]<0?rim:plate;
  else c=f[3]<0?pal[3]:f[2]<0?pal[2]:f[1]>0?pal[0]:pal[1];
  img.data[o]=c[0];img.data[o+1]=c[1];img.data[o+2]=c[2];img.data[o+3]=al*255;
 }
 g.putImageData(img,0,0);
}
function outerPoints(){
 // 本体の一番大きい外形輪郭（参照用）
 const c=ornamentContours();if(!c)return[];
 let best=[],ba=0;for(const l of c[0]){const a=polygonArea(l);if(a>ba){ba=a;best=l}}
 return best;
}
function extentOf(pts,i){let lo=Infinity,hi=-Infinity;for(const p of pts){const v=p[i];if(v<lo)lo=v;if(v>hi)hi=v}return[lo,hi]}
function faceNormal(t){if(t.n)return t.n;const a=t.a,b=t.b,c=t.c,ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2];const nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz)||1;t.n=[nx/l,ny/l,nz/l];return t.n}
function shadeN(color,n){const d=Math.max(.2,n[0]*.12+n[1]*-.18+n[2]*.72);return `rgb(${Math.min(255,color[0]*(.72+.32*d))|0},${Math.min(255,color[1]*(.72+.32*d))|0},${Math.min(255,color[2]*(.72+.32*d))|0})`}
function tri(a,b,c,color,face){state.mesh.push({a,b,c,color,face})}
function polygonArea(poly){let a=0;for(let i=0,j=poly.length-1;i<poly.length;j=i++)a+=poly[j][0]*poly[i][1]-poly[i][0]*poly[j][1];return a/2}
function pointInTriangle(p,a,b,c){const s=(p1,p2,p3)=>(p1[0]-p3[0])*(p2[1]-p3[1])-(p2[0]-p3[0])*(p1[1]-p3[1]);const d1=s(p,a,b),d2=s(p,b,c),d3=s(p,c,a);const neg=d1<0||d2<0||d3<0,pos=d1>0||d2>0||d3>0;return !(neg&&pos)}
function triangulatePolygon(poly){
 const n=poly.length;if(n<3)return[];
 const idx=[...Array(n).keys()];
 if(polygonArea(poly)<0)idx.reverse();
 const out=[];let guard=0;
 while(idx.length>3&&guard++<n*n){
  let cut=false;
  for(let k=0;k<idx.length;k++){
   const ia=idx[(k-1+idx.length)%idx.length],ib=idx[k],ic=idx[(k+1)%idx.length],a=poly[ia],b=poly[ib],c=poly[ic];
   const cross=(b[0]-a[0])*(c[1]-b[1])-(b[1]-a[1])*(c[0]-b[0]);
   if(cross<=1e-9)continue;
   let contains=false;
   for(const ip of idx){if(ip===ia||ip===ib||ip===ic)continue;if(pointInTriangle(poly[ip],a,b,c)){contains=true;break}}
   if(contains)continue;
   out.push([ia,ib,ic]);idx.splice(k,1);cut=true;break;
  }
  if(!cut)break;
 }
 if(idx.length===3)out.push([idx[0],idx[1],idx[2]]);
 if(!out.length)for(let i=1;i<n-1;i++)out.push([0,i,i+1]);
 return out;
}
function addPrism(poly,z0,z1,color){
 const n=poly.length,top=[],bot=[];for(const p of poly){bot.push([p[0],p[1],z0]);top.push([p[0],p[1],z1])}
 const faces=triangulatePolygon(poly);
 for(const [a,b,c] of faces){tri(top[a],top[b],top[c],color,'top');tri(bot[a],bot[c],bot[b],color,'bottom')}
 for(let i=0;i<n;i++){const j=(i+1)%n;tri(bot[i],bot[j],top[j],color,'side');tri(bot[i],top[j],top[i],color,'side')}
}
function pointInsideBody(x,y){return ornBodyAt(x,y)<0}
function circlePoints(cx,cy,r,n=48,clockwise=false){
 const pts=[];
 for(let i=0;i<n;i++){
  const a=(clockwise?-1:1)*i*2*Math.PI/n;
  pts.push([cx+Math.cos(a)*r,cy+Math.sin(a)*r]);
 }
 return pts;
}
function segmentRayIntersectionX(a,b,y,xMin){
 if((a[1]>y)===(b[1]>y))return null;
 const t=(y-a[1])/((b[1]-a[1])||1e-12),x=a[0]+(b[0]-a[0])*t;
 return x>xMin+1e-7?{x,t}:null;
}
function bridgeHoleToOuter(outer,hole){
 // 穴の右端から右向きにレイを飛ばし、最初に交差した外周へ橋を架ける。
 // これにより凹形状でも、穴中心からの放射面で外形が崩れる問題を避ける。
 let hi=0;
 for(let i=1;i<hole.length;i++)if(hole[i][0]>hole[hi][0])hi=i;
 const hp=hole[hi];let best=null;
 for(let i=0;i<outer.length;i++){
  const j=(i+1)%outer.length,hit=segmentRayIntersectionX(outer[i],outer[j],hp[1],hp[0]);
  if(hit&&(!best||hit.x<best.x))best={edge:i,next:j,x:hit.x,t:hit.t};
 }
 if(!best)return outer.slice();
 const bridge=[best.x,hp[1]],o=[];
 for(let i=0;i<=best.edge;i++)o.push(outer[i]);
 if(Math.hypot(bridge[0]-outer[best.edge][0],bridge[1]-outer[best.edge][1])>1e-6)o.push(bridge);
 const eps=1e-5;
 o.push([hp[0],hp[1]+eps]);
 for(let k=1;k<hole.length;k++){
  const q=hole[(hi+k)%hole.length];o.push(q);
 }
 o.push([hp[0],hp[1]-eps]);
 o.push([bridge[0],bridge[1]-eps]);
 for(let i=best.next;i<outer.length;i++)o.push(outer[i]);
 return o;
}

// ─── 堅牢な多角形＋穴の三角形分割 ────────────────────────────────
// 従来の ear-clipping は「穴を含む多角形」で耳がすべて塞がれる状況を扱えなかった
// （凹外形＋CW穴の頂点が全て reflex 判定になり、外形の凸頂点の耳が穴頂点を内包する）。
// 以下は Mapbox earcut (ISC License) から linked-list ベースの ear-clipping と
// 詰まった時の split-on-stuck を移植したコンパクト版。z-order 最適化は省略。
function EcNode(i,x,y){this.i=i;this.x=x;this.y=y;this.prev=null;this.next=null;this.steiner=false}
function ecIns(i,x,y,last){const p=new EcNode(i,x,y);if(!last){p.prev=p;p.next=p}else{p.next=last.next;p.prev=last;last.next.prev=p;last.next=p}return p}
function ecRm(p){p.next.prev=p.prev;p.prev.next=p.next}
function ecEq(a,b){return a.x===b.x&&a.y===b.y}
function ecArea(p,q,r){return(q.y-p.y)*(r.x-q.x)-(q.x-p.x)*(r.y-q.y)}
function ecInTri(ax,ay,bx,by,cx,cy,px,py){return(cx-px)*(ay-py)-(ax-px)*(cy-py)>=0&&(ax-px)*(by-py)-(bx-px)*(ay-py)>=0&&(bx-px)*(cy-py)-(cx-px)*(by-py)>=0}
function ecIsEar(ear){
 const a=ear.prev,b=ear,c=ear.next;
 if(ecArea(a,b,c)>=0)return false;
 const ax=a.x,ay=a.y,bx=b.x,by=b.y,cx=c.x,cy=c.y;
 const x0=Math.min(ax,bx,cx),y0=Math.min(ay,by,cy),x1=Math.max(ax,bx,cx),y1=Math.max(ay,by,cy);
 let p=c.next;
 while(p!==a){
  if(p.x>=x0&&p.x<=x1&&p.y>=y0&&p.y<=y1&&ecInTri(ax,ay,bx,by,cx,cy,p.x,p.y)&&ecArea(p.prev,p,p.next)>=0)return false;
  p=p.next;
 }
 return true;
}
function ecLocIn(a,b){return ecArea(a.prev,a,a.next)<0?ecArea(a,b,a.next)>=0&&ecArea(a,a.prev,b)>=0:ecArea(a,b,a.prev)<0||ecArea(a,a.next,b)<0}
function ecMidIn(a,b){
 let p=a,inside=false;const px=(a.x+b.x)/2,py=(a.y+b.y)/2;
 do{if(((p.y>py)!==(p.next.y>py))&&p.next.y!==p.y&&(px<(p.next.x-p.x)*(py-p.y)/(p.next.y-p.y)+p.x))inside=!inside;p=p.next}while(p!==a);
 return inside;
}
function ecSign(a){return a>0?1:a<0?-1:0}
function ecOnSeg(p,q,r){return q.x<=Math.max(p.x,r.x)&&q.x>=Math.min(p.x,r.x)&&q.y<=Math.max(p.y,r.y)&&q.y>=Math.min(p.y,r.y)}
function ecSegInt(p1,q1,p2,q2){
 const o1=ecSign(ecArea(p1,q1,p2)),o2=ecSign(ecArea(p1,q1,q2)),o3=ecSign(ecArea(p2,q2,p1)),o4=ecSign(ecArea(p2,q2,q1));
 if(o1!==o2&&o3!==o4)return true;
 if(o1===0&&ecOnSeg(p1,p2,q1))return true;
 if(o2===0&&ecOnSeg(p1,q2,q1))return true;
 if(o3===0&&ecOnSeg(p2,p1,q2))return true;
 if(o4===0&&ecOnSeg(p2,q1,q2))return true;
 return false;
}
function ecIntPoly(a,b){let p=a;do{if(p.i!==a.i&&p.next.i!==a.i&&p.i!==b.i&&p.next.i!==b.i&&ecSegInt(p,p.next,a,b))return true;p=p.next}while(p!==a);return false}
function ecValidDiag(a,b){return a.next.i!==b.i&&a.prev.i!==b.i&&!ecIntPoly(a,b)&&(ecLocIn(a,b)&&ecLocIn(b,a)&&ecMidIn(a,b)&&(ecArea(a.prev,a,b.prev)||ecArea(a,b.prev,b))||ecEq(a,b)&&ecArea(a.prev,a,a.next)>0&&ecArea(b.prev,b,b.next)>0)}
function ecSplit(a,b){
 const a2=new EcNode(a.i,a.x,a.y),b2=new EcNode(b.i,b.x,b.y),an=a.next,bp=b.prev;
 a.next=b;b.prev=a;a2.next=an;an.prev=a2;b2.next=a2;a2.prev=b2;bp.next=b2;b2.prev=bp;
 return b2;
}
function ecFilter(start,end){
 if(!start)return start;
 if(!end)end=start;
 let p=start,again;
 do{
  again=false;
  if(!p.steiner&&(ecEq(p,p.next)||ecArea(p.prev,p,p.next)===0)){
   ecRm(p);p=end=p.prev;
   if(p===p.next)break;
   again=true;
  }else p=p.next;
 }while(again||p!==end);
 return end;
}
function ecLeftmost(start){let p=start,l=start;do{if(p.x<l.x||(p.x===l.x&&p.y<l.y))l=p;p=p.next}while(p!==start);return l}
function ecFindBridge(hole,outerNode){
 let p=outerNode;const hx=hole.x,hy=hole.y;let qx=-Infinity,m;
 do{
  if(hy<=p.y&&hy>=p.next.y&&p.next.y!==p.y){
   const x=p.x+(hy-p.y)*(p.next.x-p.x)/(p.next.y-p.y);
   if(x<=hx&&x>qx){qx=x;m=p.x<p.next.x?p:p.next;if(x===hx)return m}
  }
  p=p.next;
 }while(p!==outerNode);
 if(!m)return null;
 const stop=m,mx=m.x,my=m.y;let tanMin=Infinity,tan;p=m;
 do{
  if(hx>=p.x&&p.x>=mx&&hx!==p.x&&ecInTri(hy<my?hx:qx,hy,mx,my,hy<my?qx:hx,hy,p.x,p.y)){
   tan=Math.abs(hy-p.y)/(hx-p.x);
   if(ecLocIn(p,hole)&&(tan<tanMin||(tan===tanMin&&p.x>m.x))){m=p;tanMin=tan}
  }
  p=p.next;
 }while(p!==stop);
 return m;
}
function ecElimHole(hole,outerNode){
 const holeLeft=ecLeftmost(hole);
 const bridge=ecFindBridge(holeLeft,outerNode);
 if(!bridge)return outerNode;
 const bridgeReverse=ecSplit(bridge,holeLeft);
 ecFilter(bridgeReverse,bridgeReverse.next);
 return ecFilter(bridge,bridge.next);
}
function ecEarcut(ear,triangles,pass){
 if(!ear)return;
 let stop=ear,prev,next;
 while(ear.prev!==ear.next){
  prev=ear.prev;next=ear.next;
  if(ecIsEar(ear)){triangles.push(prev.i,ear.i,next.i);ecRm(ear);ear=next.next;stop=next.next;continue}
  ear=next;
  if(ear===stop){
   if(!pass)ecEarcut(ecFilter(ear),triangles,1);
   else if(pass===1)ecEarcut(ecFilter(ear),triangles,2);
   else if(pass===2)ecSplitEarcut(ear,triangles);
   break;
  }
 }
}
function ecSplitEarcut(start,triangles){
 let a=start;
 do{
  let b=a.next.next;
  while(b!==a.prev){
   if(a.i!==b.i&&ecValidDiag(a,b)){
    let c=ecSplit(a,b);
    a=ecFilter(a,a.next);
    c=ecFilter(c,c.next);
    ecEarcut(a,triangles,0);
    ecEarcut(c,triangles,0);
    return;
   }
   b=b.next;
  }
  a=a.next;
 }while(a!==start);
}
// outer: [[x,y],...] CCW, hole: [[x,y],...] CW（省略可）
// 返り値: {vertices: [[x,y],...], tris: [[ia,ib,ic],...]}
function triangulateWithHole(outer,hole){
 const verts=outer.slice();
 let outerNode=null;
 for(let i=0;i<outer.length;i++)outerNode=ecIns(i,outer[i][0],outer[i][1],outerNode);
 outerNode=outerNode.next;
 if(hole&&hole.length){
  const startIdx=verts.length;
  for(const p of hole)verts.push(p);
  let holeNode=null;
  for(let i=0;i<hole.length;i++)holeNode=ecIns(startIdx+i,hole[i][0],hole[i][1],holeNode);
  holeNode=holeNode.next;
  outerNode=ecElimHole(holeNode,outerNode);
 }
 const triangles=[];
 ecEarcut(outerNode,triangles,0);
 const tris=[];
 for(let i=0;i<triangles.length;i+=3)tris.push([triangles[i],triangles[i+1],triangles[i+2]]);
 return{vertices:verts,tris};
}

// ── 輪郭から角柱（押し出し）をつくる ───────────────────────────────
// 印刷シミュレータ用に、角柱ごとの高さ範囲・上面三角形・輪郭も記録する。
let buildPrisms=[],meshPrismsDone=[];
function _pipLoop(pt,poly){let inside=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const xi=poly[i][0],yi=poly[i][1],xj=poly[j][0],yj=poly[j][1];if(((yi>pt[1])!==(yj>pt[1]))&&(pt[0]<(xj-xi)*(pt[1]-yi)/((yj-yi)||1e-12)+xi))inside=!inside}return inside}
function addPolyPrism(outer,holes,z0,z1,topColor,wallColor,layer,kind){
 if(polygonArea(outer)<0)outer=outer.slice().reverse();
 holes=holes.map(h=>polygonArea(h)>0?h.slice().reverse():h);
 const before=state.mesh.length,tris2d=[];
 const{vertices,tris}=_triangulateOuterWithHoles(outer,holes,kind==='text');
 for(const [ia,ib,ic] of tris){
  const va=vertices[ia],vb=vertices[ib],vc=vertices[ic];
  tri([va[0],va[1],z1],[vb[0],vb[1],z1],[vc[0],vc[1],z1],topColor,'top');
  tri([va[0],va[1],z0],[vc[0],vc[1],z0],[vb[0],vb[1],z0],wallColor,'bottom');
  tris2d.push([va,vb,vc]);
 }
 // 外形は反時計回り・穴は時計回りなので、同じ向きで張れば法線は外向きになる
 for(const loop of [outer,...holes]){
  for(let i=0;i<loop.length;i++){
   const j=(i+1)%loop.length,a=[loop[i][0],loop[i][1],z0],b=[loop[j][0],loop[j][1],z0],c=[loop[j][0],loop[j][1],z1],d=[loop[i][0],loop[i][1],z1];
   tri(a,b,c,wallColor,'side');tri(a,c,d,wallColor,'side');
  }
 }
 for(let i=before;i<state.mesh.length;i++){state.mesh[i].layer=layer;if(kind)state.mesh[i].kind=kind}
 buildPrisms.push({z0,z1,tris2d,loops:[outer,...holes],kind:kind||'body'});
}
function addLoopsPrism(loops,z0,z1,topColor,wallColor,layer){
 const groups=[],holes=[];
 for(const l of loops){const a=polygonArea(l);if(Math.abs(a)<.04)continue;if(a>0)groups.push({outer:l,area:a,holes:[]});else holes.push({l,a:-a})}
 for(const h of holes){
  let best=null;
  for(const g of groups)if(g.area>h.a&&_pipLoop(h.l[0],g.outer)&&(!best||g.area<best.area))best=g;
  if(best)best.holes.push(h.l);
 }
 for(const g of groups)addPolyPrism(g.outer,g.holes,z0,z1,topColor,wallColor,layer);
}
// オーナメント本体：底〜凹部の底 / 上面（凹部を除く）/ 凸部 / 高い凸部 を重ねて作る
function addBodyWithHole(){
 if(!state.shape)return;
 const c=ornamentContours();if(!c)return;
 const T=state.thickness,zb=-T/2,zt=T/2,zr=zt-ORN_RECESS,e=.02;
 addLoopsPrism(c[0],zb,zr,ORN_COLORS.floor,COLORS.body,0);
 addLoopsPrism(c[1],zr-e,zt,COLORS.body,COLORS.body,1);
 addLoopsPrism(c[2],zt-e,zt+ORN_RAISE,ORN_COLORS.raised,COLORS.body,2);
 addLoopsPrism(c[3],zt-e,zt+ORN_HIGH,ORN_COLORS.high,COLORS.body,3);
}
// ── OTF グリフアウトラインによる文字押し出し ───────────────────────────
// 従来の「canvas → ピクセルスキャン → 矩形集合」方式はベジェ曲線を矩形タイルで
// 近似するため解像度に関わらず斜め・曲線部が階段状になる根本的な限界があった。
// 新方式は opentype.js でフォントファイルを直接パースし、グリフの CFF パスコマンド
// (M/L/C/Z) をポリゴン輪郭に変換して押し出す。曲線が正確に再現される。
let _opentypeFont=null; // キャッシュ（初回ロード後は再利用）
async function loadOpentypeFont(){
 if(_opentypeFont)return _opentypeFont;
 if(typeof opentype==='undefined')return null; // opentype.min.js が未ロードなら従来方式へフォールバック
 try{
  const res=await fetch('./fonts/NotoSansCJKjp-Bold.otf');
  if(!res.ok)throw new Error('fetch failed');
  const ab=await res.arrayBuffer();
  _opentypeFont=opentype.parse(ab);
  return _opentypeFont;
 }catch(e){
  // file:// では fetch が動く環境と動かない環境がある。
  // 動かない場合は FontFace API 経由でフォントの ArrayBuffer を取得する。
  try{
   const ff=new FontFace('_OTFLoad','url(./fonts/NotoSansCJKjp-Bold.otf)');
   await ff.load();
   // FontFace は直接 ArrayBuffer を返さないため、fetch フォールバック失敗時は null
   return null;
  }catch(_){return null}
 }
}
// ベジェ曲線を十分細かな折れ線に変換する。曲線の長さに応じて分割数を増やし、
// 漢字のはらい・曲線・小さな角もSTLで滑らかに保つ。
function _curveSteps(...v){
 let len=0;for(let i=0;i+3<v.length;i+=2)len+=Math.hypot(v[i+2]-v[i],v[i+3]-v[i+1]);
 return Math.max(12,Math.min(32,Math.ceil(len/38)));
}
function _cubicBezierPts(x0,y0,x1,y1,x2,y2,x3,y3){
 const steps=_curveSteps(x0,y0,x1,y1,x2,y2,x3,y3),pts=[];
 for(let i=1;i<=steps;i++){const t=i/steps,s=1-t;pts.push([s*s*s*x0+3*s*s*t*x1+3*s*t*t*x2+t*t*t*x3,s*s*s*y0+3*s*s*t*y1+3*s*t*t*y2+t*t*t*y3])}
 return pts;
}
function _quadBezierPts(x0,y0,x1,y1,x2,y2){
 const steps=_curveSteps(x0,y0,x1,y1,x2,y2),pts=[];
 for(let i=1;i<=steps;i++){const t=i/steps,s=1-t;pts.push([s*s*x0+2*s*t*x1+t*t*x2,s*s*y0+2*s*t*y1+t*t*y2])}
 return pts;
}
function _cleanContour(points){
 const out=[];
 for(const p of points){const q=out[out.length-1];if(!q||Math.hypot(p[0]-q[0],p[1]-q[1])>.01)out.push(p)}
 if(out.length>2&&Math.hypot(out[0][0]-out[out.length-1][0],out[0][1]-out[out.length-1][1])<.01)out.pop();
 return out;
}
// グリフの path.commands → 輪郭ポリゴン配列（CFF/TrueType両対応）
function _glyphToContours(glyph){
 // glyph.advanceWidth はフォント単位なので、輪郭も必ず同じフォント単位で取得する。
 // getPath(..., 1) を使うと輪郭だけが約1/1000に縮小され、文字間隔との単位が
 // 合わなくなって、押し出し前は見えず、グループ化後は別形状に崩れる。
 const path=(glyph.path&&glyph.path.commands&&glyph.path.commands.length)
  ? glyph.path
  : glyph.getPath(0,0,(glyph.font&&glyph.font.unitsPerEm)||1000);
 const cmds=path.commands,contours=[];
 let cur=null,cx=0,cy=0;
 const finish=()=>{if(cur){const c=_cleanContour(cur);if(c.length>2&&Math.abs(polygonArea(c))>.01)contours.push(c)}cur=null};
 for(const cmd of cmds){
  if(cmd.type==='M'){finish();cur=[];cx=cmd.x;cy=cmd.y;cur.push([cx,cy])}
  else if(cmd.type==='L'&&cur){cx=cmd.x;cy=cmd.y;cur.push([cx,cy])}
  else if(cmd.type==='C'&&cur){for(const p of _cubicBezierPts(cx,cy,cmd.x1,cmd.y1,cmd.x2,cmd.y2,cmd.x,cmd.y))cur.push(p);cx=cmd.x;cy=cmd.y}
  else if(cmd.type==='Q'&&cur){for(const p of _quadBezierPts(cx,cy,cmd.x1,cmd.y1,cmd.x,cmd.y))cur.push(p);cx=cmd.x;cy=cmd.y}
  else if(cmd.type==='Z')finish();
 }
 finish();return contours;
}
// 輪郭の包含関係から外形と空洞を判定する。
// Classify by nesting depth, independent of font winding. Normalize solid-left winding.
function _glyphContains(poly,p){
 let inside=false;
 for(let i=0,j=poly.length-1;i<poly.length;j=i++){
  const a=poly[j],b=poly[i];
  if((a[1]>p[1])!==(b[1]>p[1]) && p[0]<(b[0]-a[0])*(p[1]-a[1])/(b[1]-a[1])+a[0])inside=!inside;
 }
 return inside;
}
function _groupGlyphContours(contours){
 const loops=contours.map(p=>({p,a:Math.abs(polygonArea(p)),parent:null,depth:0})).sort((a,b)=>b.a-a.a);
 for(let i=0;i<loops.length;i++){
  const l=loops[i];
  for(let j=i-1;j>=0;j--){
   const candidate=loops[j];
   if(candidate.a>l.a && l.p.every(p=>_glyphContains(candidate.p,p))){l.parent=candidate;l.depth=candidate.depth+1;break}
  }
 }
 const groups=[];
 for(const l of loops){
  const hole=l.depth%2===1;
  const p=(polygonArea(l.p)>0)===!hole?l.p:l.p.slice().reverse();
  if(!hole){l.group={outer:p,holes:[]};groups.push(l.group)}
  else l.parent.group.holes.push(p);
 }
 return groups;
}
// 外形ポリゴン+穴リストを三角形分割（app.js の triangulateWithHole を複数穴に拡張）
// Keep cap edges conforming to the side walls even when ear clipping drops
// collinear vertices or joins two collinear hole bridges.
function _conformGlyphTriangles(vertices,tris){
 const n=vertices.length,out=[],eps=1e-9;
 for(const t of tris){
  if(polygonArea(t.map(i=>vertices[i]))<=0)continue;
  const ring=[];
  for(let e=0;e<3;e++){
   const ia=t[e],ib=t[(e+1)%3],a=vertices[ia],b=vertices[ib];
   const dx=b[0]-a[0],dy=b[1]-a[1],len2=dx*dx+dy*dy,len=Math.sqrt(len2),cuts=[];
   ring.push(ia);
   if(!len2)continue;
   for(let k=0;k<n;k++){
    if(k===ia||k===ib)continue;
    const p=vertices[k],px=p[0]-a[0],py=p[1]-a[1],u=(px*dx+py*dy)/len2;
    if(u>eps&&u<1-eps&&Math.abs(px*dy-py*dx)<=eps*len2)cuts.push([u,k]);
   }
   cuts.sort((a,b)=>a[0]-b[0]);
   for(const c of cuts)ring.push(c[1]);
  }
  if(ring.length===3){out.push(t);continue}
  const p=t.map(i=>vertices[i]),mid=vertices.length;
  vertices.push([(p[0][0]+p[1][0]+p[2][0])/3,(p[0][1]+p[1][1]+p[2][1])/3]);
  for(let i=0;i<ring.length;i++)out.push([mid,ring[i],ring[(i+1)%ring.length]]);
 }
 return out;
}
function _triangulateOuterWithHoles(outer,holes,conform=true){
 const verts=outer.slice();
 let outerNode=null;
 for(let i=0;i<outer.length;i++)outerNode=ecIns(i,outer[i][0],outer[i][1],outerNode);
 outerNode=outerNode.next;
 // 穴を左端 x 座標の昇順で処理（ecFindBridge の安定性向上）
 const sortedH=[...holes].sort((a,b)=>Math.min(...a.map(p=>p[0]))-Math.min(...b.map(p=>p[0])));
 for(const h of sortedH){
  const startIdx=verts.length;
  // CFF の穴は area<0 (CW)。ecElimHole は CW 穴を想定しているが、
  // area>0 なら逆転させて CW に正規化する。
  const holePts=polygonArea(h)<0?h:h.slice().reverse();
  for(const p of holePts)verts.push(p);
  let holeNode=null;
  for(let i=0;i<holePts.length;i++)holeNode=ecIns(startIdx+i,holePts[i][0],holePts[i][1],holeNode);
  holeNode=holeNode.next;
  outerNode=ecElimHole(holeNode,outerNode);
 }
 const triangles=[];
 ecEarcut(outerNode,triangles,0);
 const tris=[];
 for(let i=0;i<triangles.length;i+=3)tris.push([triangles[i],triangles[i+1],triangles[i+2]]);
 return{vertices:verts,tris:conform?_conformGlyphTriangles(verts,tris):tris};
}
// グリフキャッシュ（文字列 → {groups, bbox} のキャッシュ）
const glyphShapeCache=new Map();
// 文字列からグリフ形状を構築する（OTF パスから）
// 返り値: [{outer:[[x,y],...], holes:[...]}] の配列（外形+穴のグループ）
// 座標系: フォント座標(Y上向き), bbox付き
function buildGlyphGroups(textValue,font){
 if(glyphShapeCache.has(textValue))return glyphShapeCache.get(textValue);
 const glyphs=font.stringToGlyphs(textValue);
 const groups=[];
 let xOff=0;
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(const glyph of glyphs){
  const contours=_glyphToContours(glyph);
  if(contours.length){
   const assigned=_groupGlyphContours(contours);
   for(const{outer:o,holes:hs}of assigned){
    // x オフセットを加算（文字を横に並べる）
    const shiftedOuter=o.map(p=>[p[0]+xOff,p[1]]);
    const shiftedHoles=hs.map(h=>h.map(p=>[p[0]+xOff,p[1]]));
    for(const p of shiftedOuter){minX=Math.min(minX,p[0]);maxX=Math.max(maxX,p[0]);minY=Math.min(minY,p[1]);maxY=Math.max(maxY,p[1])}
    groups.push({outer:shiftedOuter,holes:shiftedHoles});
   }
  }
  xOff+=glyph.advanceWidth;
 }
 const result={groups,bbox:{minX,maxX,minY,maxY,w:maxX-minX,h:maxY-minY,cx:(minX+maxX)/2,cy:(minY+maxY)/2}};
 if(glyphShapeCache.size>20)glyphShapeCache.clear();
 glyphShapeCache.set(textValue,result);
 return result;
}
// テキスト配置スケールを計算。
// 単純な外接長方形だけでなく、ハート・星・楕円などの実際の外形内に
// 文字輪郭が収まるかを確認し、必要な場合だけ自動的に縮小する。
// 名前は下部の名前プレート内に収まるように縮尺を決める
function computeGlyphScale(groups,bbox){
 const tb=textBox();
 return Math.min(tb.w/Math.max(1,bbox.w),tb.h/Math.max(1,bbox.h));
}
// OTF アウトライン方式で文字を3Dメッシュに追加（名前プレートの中央）
async function addTextOutline(){
 if(!state.shape||!state.text.trim()||state.step<2)return;
 const font=await loadOpentypeFont();
 if(!font){addTextFallback();return} // opentype.js 未ロードなら従来方式
 const textValue=(state.text||' ').trim()||' ';
 const{groups,bbox}=buildGlyphGroups(textValue,font);
 if(!groups.length)return;
 const s=computeGlyphScale(groups,bbox);
 if(s<=0)return;
 const tb=textBox(),cx=bbox.cx,cy=bbox.cy;
 const z0=state.thickness/2-0.02,previewH=0.16;
 const z1=z0+0.02+(state.textExtruded?state.textHeight:previewH);
 const color=state.textGrouped?COLORS.body:COLORS.text;
 const toMM=p=>[(p[0]-cx)*s+tb.cx,(p[1]-cy)*s+tb.cy];
 for(const{outer,holes}of groups){
  addPolyPrism(outer.map(toMM),holes.map(h=>h.map(toMM)),z0,z1,color,color,10,'text');
 }
}
// opentype.js が使えない場合の従来方式フォールバック（矩形スキャン）
const textRunCache=new Map();
function _textRunsFallback(){
 const key=(state.text||' ').trim()||' ';
 if(textRunCache.has(key))return textRunCache.get(key);
 const off=document.createElement('canvas'),oc=off.getContext('2d',{willReadFrequently:true});
 const R=2;off.width=1200*R;off.height=360*R;
 const centerX=off.width/2,centerY=off.height/2;
 oc.textAlign='center';oc.textBaseline='middle';oc.fillStyle='#000';
 let fontSize=170*R;const marginX=55*R,marginY=38*R;
 const setFont=sz=>{oc.font=`700 ${sz}px LocalNoto, sans-serif`};setFont(fontSize);
 let m=oc.measureText(key),boxW=(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||m.width),boxH=(m.actualBoundingBoxAscent||fontSize*.8)+(m.actualBoundingBoxDescent||fontSize*.22);
 if(boxW>off.width-marginX*2){fontSize=Math.max(52*R,Math.floor(fontSize*((off.width-marginX*2)/boxW)));setFont(fontSize);m=oc.measureText(key);boxW=(m.actualBoundingBoxLeft||0)+(m.actualBoundingBoxRight||m.width);boxH=(m.actualBoundingBoxAscent||fontSize*.8)+(m.actualBoundingBoxDescent||fontSize*.22)}
 if(boxH>off.height-marginY*2){fontSize=Math.max(46*R,Math.floor(fontSize*((off.height-marginY*2)/boxH)));setFont(fontSize);m=oc.measureText(key)}
 oc.clearRect(0,0,off.width,off.height);oc.fillText(key,centerX,centerY);
 const im=oc.getImageData(0,0,off.width,off.height),sample=3,alpha=72;
 const rows=[];
 for(let y=2;y<off.height-2;y+=sample){
  const spans=[];let on=false,startX=0;
  for(let x=2;x<off.width-2;x+=sample){
   let hit=false;
   for(let yy=0;yy<sample&&!hit;yy++)for(let xx=0;xx<sample;xx++){if(im.data[((y+yy)*off.width+x+xx)*4+3]>alpha){hit=true;break}}
   if(hit&&!on){on=true;startX=x}
   if((!hit||x>=off.width-4)&&on){spans.push([startX,Math.max(sample,x-startX)]);on=false}
  }
  rows.push({y,spans});
 }
 const active=new Map(),rects=[];
 for(const row of rows){
  const next=new Map();
  for(const [x,w] of row.spans){const ky=x+':'+w;const prev=active.get(ky);if(prev){prev[3]+=sample;next.set(ky,prev)}else next.set(ky,[x,row.y,w,sample])}
  for(const [ky,rect]of active)if(!next.has(ky))rects.push(rect);
  active.clear();for(const [ky,rect]of next)active.set(ky,rect);
 }
 for(const rect of active.values())rects.push(rect);
 if(textRunCache.size>30)textRunCache.clear();textRunCache.set(key,rects);
 return rects;
}
function addTextFallback(){
 const runs=_textRunsFallback();if(!runs.length)return;
 let minX=999,maxX=-999,minY=999,maxY=-999;
 for(const r of runs){minX=Math.min(minX,r[0]);maxX=Math.max(maxX,r[0]+r[2]);minY=Math.min(minY,r[1]);maxY=Math.max(maxY,r[1]+r[3])}
 const textW=Math.max(1,maxX-minX),textH=Math.max(1,maxY-minY),cxR=(minX+maxX)/2,cyR=(minY+maxY)/2;
 const tb=textBox(),s=Math.min(tb.w/textW,tb.h/textH);
 const z0=state.thickness/2-0.02,previewHeight=0.16,z1=z0+0.02+(state.textExtruded?state.textHeight:previewHeight),color=state.textGrouped?COLORS.body:COLORS.text;
 for(const r of runs){
  const x0=(r[0]-cxR)*s+tb.cx,x1=(r[0]+r[2]-cxR)*s+tb.cx,y0=-(r[1]+r[3]-cyR)*s+tb.cy,y1=-(r[1]-cyR)*s+tb.cy;
  addPolyPrism([[x0,y0],[x1,y0],[x1,y1],[x0,y1]],[],z0,z1,color,color,10,'text');
 }
}
// addText は非同期（OTF ロードを待つ）。複数の入力更新が重なっても、古い処理が
// 新しいメッシュへ文字を重複追加しないよう、メッシュ構築を直列化する。
function addText(){addTextFallback()}
let meshBody=[],meshText=[];
let meshBuildRequested=0,meshBuildCompleted=0,meshBuilding=false;
let meshReadyPromise=Promise.resolve();
function buildMesh(){
 meshBuildRequested++;
 if(!meshBuilding)meshReadyPromise=_runMeshBuildQueue();
 return meshReadyPromise;
}
async function _runMeshBuildQueue(){
 meshBuilding=true;
 try{
  while(meshBuildCompleted<meshBuildRequested){
   const target=meshBuildRequested;
   solidExportCache=null;
   state.mesh=[];buildPrisms=[];
   addBodyWithHole();
   const textStart=state.mesh.length;
   await addTextOutline();
   // フォントの読込み失敗やアウトライン三角形分割失敗時にも、
   // STL／印刷用メッシュから文字が欠落しないよう必ず代替メッシュを生成する。
   const outlineTextCount=state.mesh.slice(textStart).filter(t=>t.kind==='text').length;
   if(state.textGrouped&&state.text.trim()&&outlineTextCount===0)addTextFallback();
   meshBody=[];meshText=[];meshPrismsDone=buildPrisms;
   for(const t of state.mesh)(t.kind==='text'?meshText:meshBody).push(t);
   meshBuildCompleted=target;
   draw();
  }
 }finally{meshBuilding=false}
}
async function ensureMeshReady(){
 await buildMesh();
 while(meshBuildCompleted<meshBuildRequested)await meshReadyPromise;
 // 出力直前の最終保証。画面表示とは別に文字メッシュの有無を検査し、
 // グループ化済み文字が0面ならフォールバックで補う。
 if(state.textGrouped&&state.text.trim()&&!meshText.length){
  const before=state.mesh.length;
  addTextFallback();
  const added=state.mesh.slice(before).filter(t=>t.kind==='text');
  if(added.length){meshText=added;meshBody=state.mesh.filter(t=>t.kind!=='text');}
 }
}
function finalHoleFits(){
 if(!state.holePlaced&&!state.holeGrouped)return true;
 const r=state.holeDiameter/2+0.6;
 if(!pointInsideBody(state.holeX,state.holeY))return false;
 for(let i=0;i<48;i++){const a=2*Math.PI*i/48;if(!pointInsideBody(state.holeX+r*Math.cos(a),state.holeY+r*Math.sin(a)))return false;}
 return true;
}
let solidExportCache=null,solidExportRevision=-1,savedExportMesh=null;
function completedMesh(){
 // Workbench parts stay separate for teaching grouping; the exported model
 // is a Boolean union with no internal interfaces or overlapping shells.
 if(solidExportRevision===meshBuildCompleted&&solidExportCache)return solidExportCache;
 if(state.holeGrouped&&!finalHoleFits())throw Error('穴が本体の外側に近すぎます。③の画面で穴の位置を内側へ移動し、もう一度グループ化してください。');
 const hole=state.holeGrouped?{x:state.holeX,y:state.holeY,r:state.holeDiameter/2}:null;
 let body=meshBody;
 // The original workbench mesh may already have a hole. Rebuild the body
 // without it so the Boolean subtracts the hanging hole exactly once.
 if(hole){
  const saved=state.mesh,grouped=state.holeGrouped;const savedPrisms=buildPrisms;
  try{state.holeGrouped=false;state.mesh=[];buildPrisms=[];addBodyWithHole();body=state.mesh;}
  finally{state.mesh=saved;state.holeGrouped=grouped;buildPrisms=savedPrisms;}
 }
 if(typeof TsukurinSolid==='undefined')throw Error('一体化用のファイル solid_union.js を読み込めませんでした。ページを再読み込みしてください。');
 const result=TsukurinSolid.unite(body.concat(meshText),hole,COLORS.body),report=result.report;
 if(!report.ok){console.warn('STL geometry validation failed',report);throw Error('立体を安全に一体化できませんでした（独立部分：'+report.components+'、不整合辺：'+report.bad+'）。文字や穴の位置を調整して、もう一度STLを出力してください。');}
 solidExportCache=result;solidExportRevision=meshBuildCompleted;
 return result;
}
function project(v){let [x,y,z]=v;const cy=Math.cos(state.yaw),sy=Math.sin(state.yaw),cp=Math.cos(state.pitch),sp=Math.sin(state.pitch);let x1=cy*x-sy*y,y1=sy*x+cy*y,z1=z;let y2=cp*y1-sp*z1,z2=sp*y1+cp*z1;const scale=Math.min(canvas.width,canvas.height)*.012*state.zoom,depth=Math.max(24,120-z2),screenY=canvas.height/2-y2*scale*120/depth+canvas.height*state.panY;return [canvas.width/2+x1*scale*120/depth,screenY,z2]}
function shade(color,a,b,c){const ux=b[0]-a[0],uy=b[1]-a[1],uz=b[2]-a[2],vx=c[0]-a[0],vy=c[1]-a[1],vz=c[2]-a[2],nx=uy*vz-uz*vy,ny=uz*vx-ux*vz,nz=ux*vy-uy*vx,l=Math.hypot(nx,ny,nz)||1,d=Math.max(.2,(nx*.12+ny*-.18+nz*.72)/l);return `rgb(${Math.min(255,color[0]*(.72+.32*d))|0},${Math.min(255,color[1]*(.72+.32*d))|0},${Math.min(255,color[2]*(.72+.32*d))|0})`}
function drawWorldLine(a,b,stroke,width=1){const A=project(a),B=project(b);ctx.beginPath();ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1]);ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
function dpr(){return canvas.width/(canvas.clientWidth||canvas.width)||1}
function drawWorkplane(){
 const size=85,z=-state.thickness/2-0.8,k=dpr();
 const corners=[[-size,-size,z],[size,-size,z],[size,size,z],[-size,size,z]].map(project);
 ctx.beginPath();ctx.moveTo(corners[0][0],corners[0][1]);for(let i=1;i<4;i++)ctx.lineTo(corners[i][0],corners[i][1]);ctx.closePath();
 ctx.fillStyle='rgba(220,246,255,.72)';ctx.fill();ctx.strokeStyle='#76c9e8';ctx.lineWidth=2*k;ctx.stroke();
 const batch=list=>{ctx.beginPath();for(const g of list){const A=project(g[0]),B=project(g[1]);ctx.moveTo(A[0],A[1]);ctx.lineTo(B[0],B[1])}ctx.stroke()};
 const minor=[],major=[];
 // Tinkercadと同様に、1mm間隔の細線と10mm間隔の太線で作業面を示す。
 for(let i=-80;i<=80;i++){const t=(i%10===0)?major:minor;t.push([[i,-size,z],[i,size,z]],[[-size,i,z],[size,i,z]])}
 ctx.strokeStyle='rgba(98,196,229,.16)';ctx.lineWidth=.55*k;batch(minor);
 ctx.strokeStyle='rgba(61,172,216,.52)';ctx.lineWidth=1.35*k;batch(major);
 ctx.strokeStyle='rgba(28,143,191,.7)';ctx.lineWidth=1.6*k;batch([[[-size,0,z],[size,0,z]],[[0,-size,z],[0,size,z]]]);
}
function holePreviewTriangles(){
 if(!state.holePlaced||state.holeGrouped)return[];
 const N=64,z0=-state.thickness/2-4,z1=state.thickness/2+4,verts=[];
 for(let i=0;i<N;i++){const a=i*2*Math.PI/N;verts.push([state.holeX+Math.cos(a)*state.holeDiameter/2,state.holeY+Math.sin(a)*state.holeDiameter/2,z0])}
 for(let i=0;i<N;i++){const a=i*2*Math.PI/N;verts.push([state.holeX+Math.cos(a)*state.holeDiameter/2,state.holeY+Math.sin(a)*state.holeDiameter/2,z1])}
 const faces=[];for(let i=0;i<N;i++){const j=(i+1)%N;faces.push([i,j,j+N],[i,j+N,i+N])}for(let i=1;i<N-1;i++){faces.push([N,N+i,N+i+1]);faces.push([0,i+1,i])}
 return faces.map(f=>({a:verts[f[0]],b:verts[f[1]],c:verts[f[2]],color:COLORS.hole,alpha:.58,preview:true,layer:20}))
}
function drawHoleCenterMark(){
 // 穴用円柱を配置してからグループ化するまで、円柱の中心を示す十字線を表示する。
 // 3D座標で描くため、円柱の移動・拡大縮小・視点変更に常に追従する。
 if(!state.holePlaced||state.holeGrouped||state.step!==3)return;
 // 円柱上端ではなく、円柱とキーホルダー本体が接する上面に描画する。
 const r=state.holeDiameter/2+1.5,z=state.thickness/2,k=dpr();
 const lines=[
  [[state.holeX-r,state.holeY,z],[state.holeX+r,state.holeY,z]],
  [[state.holeX,state.holeY-r,z],[state.holeX,state.holeY+r,z]]
 ];
 // 縁取りや中心点は付けず、白い一重線だけで表示する。
 for(const [a,b] of lines)drawWorldLine(a,b,'rgba(255,255,255,.96)',1.5*k);
}
const VIEW_ASPECT=4/3;
function boxOf(el){return{width:el.clientWidth,height:el.clientHeight}}
function fitCanvas(c,box,aspect,maxDpr){
 let w=box.width,h=box.height;
 if(!(w>2&&h>2))return false;
 if(w/h>aspect)w=h*aspect;else h=w/aspect;
 const d=Math.min(devicePixelRatio||1,maxDpr),pw=Math.max(1,Math.round(w*d)),ph=Math.max(1,Math.round(h*d));
 if(c.width!==pw)c.width=pw;
 if(c.height!==ph)c.height=ph;
 c.style.width=w.toFixed(1)+'px';c.style.height=h.toFixed(1)+'px';
 return true;
}
// project は「距離120のピンホールカメラ」と等価なので、投影後の三角形の
// 回り方（符号付き面積）で表裏を厳密に判定できる。外向きの面は必ず負になる。
function prepareFaces(list){
 const out=[];
 for(const t of list){
   const A=project(t.a),B=project(t.b),C=project(t.c);
   if((B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])>=0)continue; // 裏面は描かない
   out.push({A,B,C,z:(A[2]+B[2]+C[2])/3,t,n:faceNormal(t)});
 }
 // 下の層（本体）→上の層（凸部）の順に、層の中では奥から手前へ描く。
 out.sort((a,b)=>((a.t.layer||0)-(b.t.layer||0))||(a.z-b.z));
 return out;
}
function paintFace(q){
 const t=q.t;
 ctx.globalAlpha=t.alpha==null?1:t.alpha;
 ctx.beginPath();ctx.moveTo(q.A[0],q.A[1]);ctx.lineTo(q.B[0],q.B[1]);ctx.lineTo(q.C[0],q.C[1]);ctx.closePath();
 const fc=t.preview?'#e84c4c':shadeN(t.color,q.n);ctx.fillStyle=fc;ctx.fill();if(!t.preview){ctx.strokeStyle=fc;ctx.lineWidth=.7;ctx.lineJoin='round';ctx.stroke()}
}
function renderScene(){
 ctx.globalAlpha=1;ctx.fillStyle='#f9fbfc';ctx.fillRect(0,0,canvas.width,canvas.height);
 drawWorkplane();
 const preview=holePreviewTriangles();
 const body=prepareFaces(preview.length?meshBody.concat(preview):meshBody);
 const txt=prepareFaces(meshText);
 const lw=Math.max(.5,dpr()*.55),outline=state.textGrouped;
 const paintText=()=>{
   for(const q of txt){
     paintFace(q);
     if(outline&&q.t.face==='top'){ctx.globalAlpha=.16;ctx.strokeStyle='#0f6f98';ctx.lineWidth=lw;
       ctx.beginPath();ctx.moveTo(q.A[0],q.A[1]);ctx.lineTo(q.B[0],q.B[1]);ctx.lineTo(q.C[0],q.C[1]);ctx.closePath();ctx.stroke()}
   }
 };
 // 上面がカメラ側を向いているときは「本体→文字」、裏返っているときは「文字→本体」の順に描く。
 // どの角度に回しても文字が消えず、本体に隠れるべきときだけ隠れる。
 if(Math.cos(state.pitch)>=0){for(const q of body)paintFace(q);paintText()}
 else{paintText();for(const q of body)paintFace(q)}
 ctx.globalAlpha=1;
 drawHoleCenterMark();
}
let drawPending=false;
function draw(){if(drawPending)return;drawPending=true;requestAnimationFrame(()=>{drawPending=false;renderScene()})}
function resize(){
 if(fitCanvas(canvas,boxOf($('canvasWrap')),VIEW_ASPECT,3)){ctx.setTransform(1,0,0,1,0,0);ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='high'}
 draw();
}
function setStep(n){
 if(n<1||n>state.maxStep)return;
 const oldStep=state.step;
 state.step=n;
 document.querySelectorAll('.step-chip').forEach((e,i)=>{
   const k=i+1;
   e.disabled=k>state.maxStep;
   e.classList.toggle('active',k===n);
   e.classList.toggle('done',k<n);
 });
 document.querySelectorAll('.stage-card').forEach((e,i)=>{
   const k=i+1;
   const current=k===n;
   e.classList.toggle('current',current);
   e.classList.toggle('completed',k<n);
   e.classList.toggle('locked',k>state.maxStep);
   const body=e.querySelector('.stage-body');
   if(body) body.hidden=!current;
 });
 $('holeTool').classList.toggle('hidden',n<3);
 if(n===3 && oldStep!==3){
   setCamera(0,0,1.02,0);markViewButton('topView');
   // 穴用円柱は自動追加しない。右側のオブジェクトを選んだ時だけ追加する。
   $('groupHoleBtn').disabled=!state.holePlaced || state.holeGrouped;
   $('holeTool').classList.toggle('selected',state.holePlaced && !state.holeGrouped);
 }
 setInstruction({1:'右側からオーナメントを選び、大きさを決めてください',2:'名前を入力し、押し出してグループ化してください',3:'右側の「穴の円柱」を選び、吊りひもの穴の位置を決めてください',4:'STLの中身を確認して保存してください',5:'「印刷動画を見る」を押して造形の様子を確認してください'}[n]||'');
 update();
}
function setInstruction(text){
 const el=$('instruction'),bar=$('guideBar');if(!el)return;
 const changed=el.textContent!==text;el.textContent=text;
 if(bar&&changed){bar.classList.remove('flash');void bar.offsetWidth;bar.classList.add('flash')}
}
function unlockStep(n){state.maxStep=Math.max(state.maxStep,n);setStep(state.step);const names={2:'② 文字を入れる',3:'③ 穴をあける',4:'④ STLファイルで出力',5:'⑤ 3Dプリンタで印刷の動画'};setInstruction(`次は左側の「${names[n]||''}」を押してください`)}
function update(){const d=dims();$('shapeDone').disabled=!state.shape;$('widthVal').textContent=state.width+' mm';$('heightVal').textContent=state.height+' mm';$('diameterVal').textContent=state.diameter+' mm';$('thickVal').textContent=state.thickness.toFixed(1)+' mm';$('textHeightVal').textContent=state.textHeight.toFixed(1)+' mm';$('holeVal').textContent=state.holeDiameter.toFixed(1)+' mm';updateExtrudeButtonState();updateShapeDoneButtonState();buildMesh()}
function syncSizeControls(){$('diameterCtl').classList.add('hidden');$('widthCtl').classList.remove('hidden');$('heightCtl').classList.remove('hidden')}
document.querySelectorAll('[data-shape]').forEach(b=>b.onclick=()=>{if(state.step!==1)return;pushHistory();document.querySelectorAll('[data-shape]').forEach(x=>x.classList.remove('selected'));b.classList.add('selected');state.shape=b.dataset.shape;state.shapeConfirmed=false;syncSizeControls();update()});
// パレットのアイコンを形状定義から描く
document.querySelectorAll('canvas[data-icon]').forEach(cv=>{try{drawOrnamentIcon(cv,cv.dataset.icon)}catch(e){}});
document.querySelectorAll('input[type=range]').forEach(el=>el.addEventListener('pointerdown',()=>pushHistory(),{passive:true}));$('textInput').addEventListener('focus',()=>pushHistory(),{once:false});
$('widthRange').oninput=e=>{state.width=+e.target.value;state.shapeConfirmed=false;update()};$('heightRange').oninput=e=>{state.height=+e.target.value;state.shapeConfirmed=false;update()};$('diameterRange').oninput=e=>{state.diameter=+e.target.value;state.shapeConfirmed=false;update()};$('thickRange').oninput=e=>{state.thickness=+e.target.value;state.shapeConfirmed=false;update()};$('shapeDone').onclick=()=>{pushHistory();if(!state.shape)return alert('右側からオーナメントの形を選んでください。');state.shapeConfirmed=true;updateShapeDoneButtonState();unlockStep(2)};
let textUpdateTimer=null;$('textInput').oninput=e=>{state.text=e.target.value;state.textExtruded=false;state.textGrouped=false;$('groupTextBtn').disabled=true;updateExtrudeButtonState();updateGroupButtonStates();clearTimeout(textUpdateTimer);textUpdateTimer=setTimeout(()=>{textRunCache.delete((state.text||' ').trim()||' ');update()},90)};$('textHeight').oninput=e=>{state.textHeight=+e.target.value;if(state.textGrouped)state.textGrouped=false;update()};$('extrudeBtn').onclick=()=>{pushHistory();if(!$('textInput').value.trim())return alert('文字を入力してください。');state.textExtruded=true;state.textGrouped=false;$('groupTextBtn').disabled=false;updateExtrudeButtonState();updateGroupButtonStates();update()};$('groupTextBtn').onclick=()=>{pushHistory();state.textExtruded=true;state.textGrouped=true;$('groupTextBtn').disabled=true;updateExtrudeButtonState();updateGroupButtonStates();update();unlockStep(3)};
$('holeTool').onclick=()=>{pushHistory();if(state.step<3)return;state.holePlaced=true;state.holeGrouped=false;const d=dims(),r=state.holeDiameter/2,L=ornLayout(),def=ORN[state.shape];
 // 穴が実際の形状内に完全に収まるかを、本体の距離場で判定する。
 const holeFits=(cx,cy)=>{
  if(!pointInsideBody(cx,cy))return false;
  for(let a=0;a<12;a++){const th=a*Math.PI/6;if(!pointInsideBody(cx+Math.cos(th)*(r+0.6),cy+Math.sin(th)*(r+0.6)))return false}
  return true;
 };
 // 吊りひもを通す位置（各オーナメントの上部）を初期位置にする。
 let hx=0,hy=d.h/2-r-2;
 if(def&&def.hole){hx=def.hole[0]*L.ax;hy=L.acy+(def.hole[1]+(def.dv||0))*L.ay}
 // 指定位置が輪郭から外れる場合だけ、近くで穴全体が収まる位置を探す。
 if(!holeFits(hx,hy)){
  const startX=hx,startY=hy;let found=false;
  for(let radius=.5;radius<=Math.max(d.w,d.h)&&!found;radius+=.5){
   for(let k=0;k<32;k++){
    const a=-Math.PI/2+k*Math.PI*2/32,cx=startX+Math.cos(a)*radius,cy=startY+Math.sin(a)*radius;
    if(holeFits(cx,cy)){hx=cx;hy=cy;found=true;break}
   }
  }
  if(!found){hx=0;hy=0}
 }
 state.holeX=hx;state.holeY=hy;
 $('groupHoleBtn').disabled=false;$('holeTool').classList.add('selected');draw()};$('holeRange').oninput=e=>{state.holeDiameter=+e.target.value;if(state.holeGrouped){state.holeGrouped=false;$('groupHoleBtn').disabled=false;$('holeTool').classList.add('selected');}update()};$('groupHoleBtn').onclick=()=>{pushHistory();if(!state.holePlaced)return alert('右側から穴の円柱を選んでください。');if(!finalHoleFits())return alert('穴が本体の外側に近すぎます。赤い円柱を内側へ移動してください。');state.holeGrouped=true;$('groupHoleBtn').disabled=true;$('holeTool').classList.remove('selected');updateGroupButtonStates();update();unlockStep(4)};
function canvasPoint(e){const r=canvas.getBoundingClientRect(),d=canvas.width/(r.width||1);return[(e.clientX-r.left)*d,(e.clientY-r.top)*d]}
// 上下回転は「真横（正面）〜真上〜真横（背面）」に制限する。
// 上面が必ずカメラ側を向くので、押し出した文字が消えることがない。
const PITCH_LIMIT=Math.PI/2;
function clampPitch(p){return Math.max(-PITCH_LIMIT,Math.min(PITCH_LIMIT,p))}
const pointers=new Map();let pinch=null;
function hitHole(x,y){
 if(!(state.holePlaced&&!state.holeGrouped&&state.step===3))return false;
 const c=project([state.holeX,state.holeY,0]),e=project([state.holeX+state.holeDiameter/2,state.holeY,0]);
 const rad=Math.hypot(e[0]-c[0],e[1]-c[1]),k=dpr();
 return Math.hypot(x-c[0],y-c[1])<Math.max(52*k,rad+18*k);
}
canvas.addEventListener('pointerdown',e=>{
 try{canvas.setPointerCapture(e.pointerId)}catch(_){}
 const [x,y]=canvasPoint(e);pointers.set(e.pointerId,{x,y});
 if(pointers.size===2){const v=[...pointers.values()];pinch={d:Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y),zoom:state.zoom};state.drag=false;state.holeDrag=false;return}
 if(pointers.size>2)return;
 state.drag=true;state.lastX=x;state.lastY=y;
 if(hitHole(x,y)){pushHistory();state.holeDrag=true}
},{passive:true});
canvas.addEventListener('pointermove',e=>{
 const p=pointers.get(e.pointerId);if(!p)return;
 const [x,y]=canvasPoint(e);p.x=x;p.y=y;
 if(pinch&&pointers.size>=2){
   const v=[...pointers.values()],d=Math.hypot(v[0].x-v[1].x,v[0].y-v[1].y);
   if(pinch.d>6){state.zoom=Math.max(.45,Math.min(3,pinch.zoom*d/pinch.d));draw()}
   return;
 }
 if(!state.drag)return;
 const dx=x-state.lastX,dy=y-state.lastY;state.lastX=x;state.lastY=y;
 if(state.holeDrag){
   const sc=Math.min(canvas.width,canvas.height)*.012*state.zoom;
   state.holeX+=dx/sc;state.holeY-=dy/sc;
   const b=dims(),m=state.holeDiameter/2;
   state.holeX=Math.max(-b.w/2+m,Math.min(b.w/2-m,state.holeX));
   state.holeY=Math.max(-b.h/2+m,Math.min(b.h/2-m,state.holeY));
   draw();
 }else{
   state.yaw+=dx*.006;state.pitch=clampPitch(state.pitch+dy*.006);draw();
 }
});
function endPointer(e){
 pointers.delete(e.pointerId);
 try{canvas.releasePointerCapture(e.pointerId)}catch(_){}
 if(pointers.size<2)pinch=null;
 if(pointers.size===0){state.drag=false;state.holeDrag=false}
 else{const v=[...pointers.values()][0];state.lastX=v.x;state.lastY=v.y;state.drag=true;state.holeDrag=false}
}
canvas.addEventListener('pointerup',endPointer);
canvas.addEventListener('pointercancel',endPointer);
canvas.addEventListener('wheel',e=>{e.preventDefault();state.zoom=Math.max(.45,Math.min(3,state.zoom*(e.deltaY>0?.9:1.1)));draw()},{passive:false});
$('zoomIn').onclick=()=>{state.zoom=Math.min(3,state.zoom*1.18);draw()};
$('zoomOut').onclick=()=>{state.zoom=Math.max(.45,state.zoom/1.18);draw()};
function setCamera(yaw,pitch,zoom=state.zoom,panY=0){state.yaw=yaw;state.pitch=clampPitch(pitch);state.zoom=zoom;state.panY=panY;draw()}
function setHomeCamera(){setCamera(HOME_CAMERA.yaw,HOME_CAMERA.pitch,HOME_CAMERA.zoom,HOME_CAMERA.panY)}
function markViewButton(id){
 document.querySelectorAll('.viewbtn').forEach(b=>b.classList.toggle('active',b.id===id));
}
function bindViewButton(id,handler){
 const b=$(id); if(!b)return;
 b.type='button';
 b.addEventListener('pointerdown',e=>e.stopPropagation());
 b.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();handler();markViewButton(id)});
}
bindViewButton('frontView',()=>setCamera(0,-Math.PI/2,1.02,0));
bindViewButton('topView',()=>setCamera(0,0,1.02,0));
bindViewButton('angleView',()=>setHomeCamera());
bindViewButton('resetView',()=>setHomeCamera());
bindViewButton('homeView',()=>{setHomeCamera();markViewButton('angleView')});
$('undoBtn').addEventListener('pointerdown',e=>e.stopPropagation());$('undoBtn').addEventListener('click',e=>{e.preventDefault();e.stopPropagation();undoOperation()});updateUndoButton();
markViewButton('angleView');

function normal(a,b,c){const u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;return n.map(x=>x/l)}function stl(mesh=completedMesh()){let s='solid ornament\n';for(const t of mesh){const n=normal(t.a,t.b,t.c);s+=` facet normal ${n[0]} ${n[1]} ${n[2]}\n  outer loop\n`;for(const p of [t.a,t.b,t.c])s+=`   vertex ${p[0]} ${p[1]} ${p[2]}\n`;s+='  endloop\n endfacet\n'}return s+'endsolid ornament\n'}

function drawStlPreview(){
 const c=$('stlCanvas');if(!c)return;if(!fitCanvas(c,boxOf(c.parentElement),4/3,2.5)){if($('stlDialog').open)requestAnimationFrame(drawStlPreview);return}const d=Math.min(devicePixelRatio||1,2.5);const g=c.getContext('2d',{alpha:false});g.fillStyle='#f5fbfe';g.fillRect(0,0,c.width,c.height);const previewMesh=savedExportMesh||completedMesh();if(!previewMesh.length)return;
 const yaw=.65,pitch=-.68,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const rotate=v=>{let [x,y,z]=v;const x1=cy*x-sy*y,y1=sy*x+cy*y;return[x1,cp*y1-sp*z,sp*y1+cp*z]};
 const verts=[];for(const t of previewMesh)for(const p of [t.a,t.b,t.c])verts.push(rotate(p));
 const [minX,maxX]=extentOf(verts,0),[minY,maxY]=extentOf(verts,1);
 const scale=Math.min((c.width-36*d)/(maxX-minX||1),(c.height-36*d)/(maxY-minY||1));
 const proj=v=>{const r=rotate(v);return[18*d+(r[0]-minX)*scale,c.height-18*d-(r[1]-minY)*scale,r[2]]};
 const faces=[];for(const t of previewMesh){const A=proj(t.a),B=proj(t.b),C=proj(t.c);if((B[0]-A[0])*(C[1]-A[1])-(C[0]-A[0])*(B[1]-A[1])>=0)continue;faces.push({A,B,C,z:(A[2]+B[2]+C[2])/3,t})}
 faces.sort((a,b)=>((a.t.layer||0)-(b.t.layer||0))||(a.z-b.z));
 for(const q of faces){g.beginPath();g.moveTo(q.A[0],q.A[1]);g.lineTo(q.B[0],q.B[1]);g.lineTo(q.C[0],q.C[1]);g.closePath();g.fillStyle=shade(q.t.color,q.t.a,q.t.b,q.t.c);g.fill()}
}
function sanitizeStlBaseName(value){let name=String(value||'').trim();name=name.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'_').replace(/[. ]+$/g,'').replace(/\s+/g,'_');name=name.replace(/\.stl$/i,'');if(name.length>50)name=name.slice(0,50);return name}
function makeStlFileName(){const name=sanitizeStlBaseName(state.fileName);return (name||'ornament')+'.stl'}
$('fileNameInput').oninput=e=>{state.fileName=e.target.value};
$('showStlBtn').onclick=async()=>{const btn=$('showStlBtn');btn.disabled=true;const oldLabel=btn.textContent;btn.textContent='立体を一体化中…';try{await new Promise(resolve=>setTimeout(resolve,0));await ensureMeshReady();const exportMesh=completedMesh();savedExportMesh=exportMesh;state.stl=stl(exportMesh);unlockStep(5);state.fileName='';$('fileNameInput').value='';$('stlPreview').textContent=state.stl.slice(0,18000)+(state.stl.length>18000?'\n...（以下省略）':'');$('stlInfo').textContent=`一体化済み：1つの閉じた立体・不整合辺0　｜　三角形：${exportMesh.length.toLocaleString()}個　｜　ASCII STL`;$('stlDialog').showModal();requestAnimationFrame(()=>{$('fileNameInput').focus();drawStlPreview()})}catch(e){state.stl='';savedExportMesh=null;console.error(e);alert(e.message||'STLの一体化に失敗しました。')}finally{btn.disabled=false;btn.textContent=oldLabel}};
$('closeStl').onclick=()=> $('stlDialog').close();
$('saveStl').onclick=()=>{if(!state.stl)return alert('先にSTLを作成してください。');const clean=sanitizeStlBaseName($('fileNameInput').value);if(!clean){alert('保存するファイル名を入力してください。');$('fileNameInput').focus();return}state.fileName=clean;const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([state.stl],{type:'model/stl'}));a.download=makeStlFileName();a.style.display='none';document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove()},1500);unlockStep(5)};

const printSim={running:false,timer:null,progress:0,displayProgress:0,drawLayer:-1,drawnFrac:0,nozzle:25,bed:25,totalLayers:1,currentLayer:0,phase:'待機中',logs:[]};
let filamentFeedAnimationId=0;
let filamentFeedAngle=0;
let filamentFeedLastTime=0;
function animateFilamentFeed(now){
 const dlgOpen=$('printSimDialog')?.open;
 const active=dlgOpen&&printSim.running&&printSim.phase==='印刷中';
 let need=false;
 if(active){
  const dt=filamentFeedLastTime?Math.min(40,now-filamentFeedLastTime):16;
  filamentFeedAngle=(filamentFeedAngle+dt*0.22)%360;
  need=true;
 }
 // 表示用の進行度を、実際の progress へ毎フレームなめらかに追従させる。
 // 実 progress は 90ms ごとに離散的に増えるため、そのまま描くとノズルが
 // 大きくジャンプして残像（2つに見える）が生じる。ここで補間して連続移動にする。
 if(dlgOpen){
  const target=printSim.progress;
  const diff=target-printSim.displayProgress;
  if(Math.abs(diff)>0.01){
   // 1フレームで詰める割合。大きすぎるとジャンプ、小さすぎると遅延するので中庸に。
   printSim.displayProgress+=diff*0.18;
   if(Math.abs(target-printSim.displayProgress)<0.01)printSim.displayProgress=target;
   need=true;
  }else if(printSim.displayProgress!==target){
   printSim.displayProgress=target;need=true;
  }
 }
 if(need)drawPrintSim();
 filamentFeedLastTime=now;
 filamentFeedAnimationId=requestAnimationFrame(animateFilamentFeed);
}
filamentFeedAnimationId=requestAnimationFrame(animateFilamentFeed);
let printMeshSnapshot=[],printPrisms=[];
function printBounds(mesh=printMeshSnapshot){
 if(!mesh.length)return{minX:-30,maxX:30,minY:-15,maxY:15,minZ:0,maxZ:3};
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const t of mesh)for(const p of [t.a,t.b,t.c])for(let i=0;i<3;i++){if(p[i]<lo[i])lo[i]=p[i];if(p[i]>hi[i])hi[i]=p[i]}
 return{minX:lo[0],maxX:hi[0],minY:lo[1],maxY:hi[1],minZ:lo[2],maxZ:hi[2]};
}
function addPrintLog(line){printSim.logs.push(line);if(printSim.logs.length>7)printSim.logs.shift();$('printGcode').innerHTML=printSim.logs.map(x=>`<div>${x}</div>`).join('')}
function resizePrintCanvas(){
 const c=$('printCanvas');if(!c)return;
 if(!fitCanvas(c,boxOf(c.parentElement),4/3,2.5)){if($('printSimDialog').open)requestAnimationFrame(resizePrintCanvas);return}
 buildPrintLayers();drawPrintSim();
}
// ---- 1層ごとの断面を作る -------------------------------------------------
// 本体の層は「上面の三角形（穴は最初から抜けている）」、文字の高さの層は
// 「文字上面の三角形」をその層の高さで投影したもの。これを下から順に塗ることで
// 穴も文字もふくめて一層ずつ積み上がる様子になる。画面座標なので一度だけ作る。
let printLayers=null;
function buildPrintLayers(){
 printLayers=null;
 const c=$('printCanvas');
 const printMesh=printMeshSnapshot.length?printMeshSnapshot:completedMesh();
 if(!c||!c.width||!printMesh.length)return null;
 const W=c.width,H=c.height,d=W/(c.clientWidth||W),b=printBounds(printMesh);
 const PRINT_VIEW_YAW=0,PRINT_VIEW_PITCH=-1.12; // 長辺を水平に保ち、正面の少し上から見る視点
 const yaw=PRINT_VIEW_YAW,pitch=PRINT_VIEW_PITCH,cy=Math.cos(yaw),sy=Math.sin(yaw),cp=Math.cos(pitch),sp=Math.sin(pitch);
 const rot=p=>{const x=p[0],y=p[1],z=p[2]-b.minZ,x1=cy*x-sy*y,y1=sy*x+cy*y;return[x1,cp*y1-sp*z,sp*y1+cp*z]};
 let mnX=Infinity,mxX=-Infinity,mnY=Infinity,mxY=-Infinity;
 for(const t of printMesh)for(const q of [t.a,t.b,t.c]){const r=rot(q);
  if(r[0]<mnX)mnX=r[0];if(r[0]>mxX)mxX=r[0];if(r[1]<mnY)mnY=r[1];if(r[1]>mxY)mxY=r[1]}
 // 画面サイズに応じて造形物の表示領域を決める。スマートフォンの小さい
 // キャンバスでも負の倍率や過大な拡大にならないよう、固定余白ではなく
 // 実際の幅・高さから安全な描画領域を算出する。
 const bedY=H-58*d;
 const baseY=bedY-38*d;
 const centerX=W/2;
 const spanX=(mxX-mnX)||1,spanY=(mxY-mnY)||1;
 const sideReserve=Math.min(118*d,W*.28);
 const topReserve=Math.min(150*d,H*.42);
 const bottomReserve=Math.min(105*d,H*.30);
 const usableW=Math.max(90*d,W-sideReserve*2);
 const usableH=Math.max(55*d,H-topReserve-bottomReserve);
 const scale=Math.max(.1*d,Math.min(usableW/spanX,usableH/spanY)*.82);
 const modelCenterY=topReserve+usableH*.56;
 const proj=q=>{const r=rot(q);return[
  centerX+(r[0]-(mnX+mxX)/2)*scale,
  modelCenterY-(r[1]-(mnY+mxY)/2)*scale
 ]};
 // Slice the validated united mesh. Directed section contours preserve holes.
 const bodyZ1=state.thickness/2,layerH=.2;
 const n=Math.max(1,Math.ceil((b.maxZ-b.minZ)/layerH)),layers=[];
 for(let i=0;i<n;i++){
  const zBottom=b.minZ+i*layerH,zTop=Math.min(b.maxZ,zBottom+layerH),zMid=(zBottom+zTop)/2;
  const loops=TsukurinSolid.sectionLoops(printMesh,zMid);if(!loops.length)continue;
  const fill=new Path2D(),edge=new Path2D();let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
  for(const loop of loops){
   loop.forEach((p,j)=>{const q=proj([p[0],p[1],zTop]);if(j){fill.lineTo(q[0],q[1]);edge.lineTo(q[0],q[1]);}else{fill.moveTo(q[0],q[1]);edge.moveTo(q[0],q[1]);}
    x0=Math.min(x0,q[0]);x1=Math.max(x1,q[0]);y0=Math.min(y0,q[1]);y1=Math.max(y1,q[1]);});
   fill.closePath();edge.closePath();
  }
  layers.push({fill,edge,isText:zMid>bodyZ1,z:zTop,bounds:{minX:x0,maxX:x1,minY:y0,maxY:y1}});
 }
 // 造形物の底面（画面上で最も下＝Y最大）を求める。これをステージ面に合わせて
 // 造形物が宙に浮かず、ステージ直上に乗って見えるようにする。
 let objBottomY=-Infinity;for(const l of layers)if(l.bounds.maxY>objBottomY)objBottomY=l.bounds.maxY;
 if(layers.length)printLayers={layers,d,bedY,stageY:baseY,objBottomY};
 return printLayers;
}
// ノズルの往復経路（1層ぶん）
function makeSnakePath(bounds,spacing,pad){
 const xL=bounds.minX+pad,xR=bounds.maxX-pad,top=bounds.minY+pad,bottom=bounds.maxY-pad;
 const ys=[];for(let y=bottom;y>=top;y-=spacing)ys.push(y);if(!ys.length)ys.push((top+bottom)/2);
 const path=[];let forward=true;
 ys.forEach(y=>{
  const startX=forward?xL:xR,endX=forward?xR:xL;
  if(!path.length)path.push([startX,y]);
  else path.push([path[path.length-1][0],y],[startX,y]);
  path.push([endX,y]);
  forward=!forward;
 });
 return path;
}
// 経路のうち frac の割合だけ描き、先端（=ノズル位置）を返す
function drawPartialPolyline(g,path,frac,stroke,width){
 if(path.length<2)return path[0]||[0,0];
 const segLens=[];let total=0;
 for(let i=1;i<path.length;i++){const len=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);segLens.push(len);total+=len}
 let remain=Math.max(0,Math.min(1,frac))*total;const start=path[0];let tip=start;
 g.strokeStyle=stroke;g.lineWidth=width;g.lineCap='round';g.lineJoin='round';
 g.beginPath();g.moveTo(start[0],start[1]);
 for(let i=1;i<path.length;i++){
  const p0=path[i-1],p1=path[i],len=segLens[i-1];
  if(remain>=len){g.lineTo(p1[0],p1[1]);tip=p1;remain-=len;continue}
  const t=len?remain/len:0;tip=[p0[0]+(p1[0]-p0[0])*t,p0[1]+(p1[1]-p0[1])*t];g.lineTo(tip[0],tip[1]);remain=0;break;
 }
 g.stroke();
 return tip;
}
// drawPartialPolyline と同じ計算で、描画はせずに frac 位置の先端座標だけを返す。
// ステージのY方向オフセット（stageDy）を先に決めるために使う。
function peekPartialPolylineTip(path,frac){
 if(path.length<2)return path[0]||[0,0];
 const segLens=[];let total=0;
 for(let i=1;i<path.length;i++){const len=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);segLens.push(len);total+=len}
 let remain=Math.max(0,Math.min(1,frac))*total;let tip=path[0];
 for(let i=1;i<path.length;i++){
  const p0=path[i-1],p1=path[i],len=segLens[i-1];
  if(remain>=len){tip=p1;remain-=len;continue}
  const t=len?remain/len:0;tip=[p0[0]+(p1[0]-p0[0])*t,p0[1]+(p1[1]-p0[1])*t];remain=0;break;
 }
 return tip;
}
// フィラメント供給の表示。リールは中央上部に固定、送り出し装置はエクストルーダ
// （ヘッド）と一体で左右に動く。リール→送り出し装置→ノズルの順につながる。
function drawFilamentFeed(g,W,H,d,nx,railY,feeding){
 // リールは画面中央・上部に固定。
 const reelX=W/2,reelY=88*d,reelR=31*d;
 // 送り出し装置はヘッド（nx）に追従。ヘッドの水平バーのすぐ上に置く。
 const feederX=nx,feederY=railY-40*d,feederW=68*d,feederH=44*d;
 const feederTopY=feederY-feederH/2,feederBottomY=feederY+feederH/2;
 const angle=(printSim.progress*8+(feeding?filamentFeedAngle:0))*Math.PI/180;
 // --- リール本体（中央固定） ---
 g.save();g.translate(reelX,reelY);g.rotate(angle*.18);
 g.fillStyle='#ff5722';g.beginPath();g.arc(0,0,reelR,0,Math.PI*2);g.fill();
 g.strokeStyle='#30343a';g.lineWidth=7*d;g.stroke();
 g.strokeStyle='rgba(70,45,35,.45)';g.lineWidth=3*d;
 for(let i=0;i<3;i++){const a=i*Math.PI*2/3;g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(a)*reelR*.82,Math.sin(a)*reelR*.82);g.stroke()}
 g.fillStyle='#fff4df';g.beginPath();g.arc(reelR*.62,0,4.5*d,0,Math.PI*2);g.fill();
 g.fillStyle='#e6e8eb';g.beginPath();g.arc(0,0,7*d,0,Math.PI*2);g.fill();g.restore();
 // 「フィラメント」ラベル（リールの右側）。
 g.fillStyle='#30343a';g.font=`700 ${13*d}px sans-serif`;g.textAlign='left';g.textBaseline='middle';g.fillText('フィラメント',reelX+reelR+12*d,reelY);
 // --- リール下端 → 送り出し装置上端 のフィラメント（移動する送り出し装置へ追従） ---
 g.strokeStyle='#f15b35';g.lineWidth=4*d;g.lineCap='round';
 if(feeding){g.setLineDash([8*d,4*d]);g.lineDashOffset=-(Date.now()/24)%(12*d)}
 g.beginPath();g.moveTo(reelX,reelY+reelR);g.lineTo(feederX,feederTopY);g.stroke();g.setLineDash([]);g.lineDashOffset=0;
 // --- 送り出し装置本体（ヘッドと一体で移動）と回転ギア ---
 g.fillStyle='#34373b';g.fillRect(feederX-feederW/2,feederTopY,feederW,feederH);
 for(const [gx,dir,markerX] of [[feederX-17*d,1,8*d],[feederX+17*d,-1,-8*d]]){
  g.save();g.translate(gx,feederY);g.rotate(angle*dir);
  g.fillStyle='#787d82';g.beginPath();g.arc(0,0,13*d,0,Math.PI*2);g.fill();
  g.strokeStyle='#4b4f53';g.lineWidth=4*d;g.setLineDash([3*d,3*d]);g.stroke();g.setLineDash([]);
  g.strokeStyle='#35393d';g.lineWidth=2*d;
  for(let i=0;i<3;i++){const a=i*Math.PI*2/3;g.beginPath();g.moveTo(0,0);g.lineTo(Math.cos(a)*9*d,Math.sin(a)*9*d);g.stroke()}
  g.fillStyle='#fff4df';g.beginPath();g.arc(markerX,0,3*d,0,Math.PI*2);g.fill();
  g.restore();
 }
 g.fillStyle='rgba(255,255,255,.94)';g.fillRect(feederX-35*d,feederTopY-19*d,70*d,16*d);
 g.fillStyle='#30343a';g.font=`700 ${10*d}px sans-serif`;g.textAlign='center';g.textBaseline='middle';g.fillText('送り出し装置',feederX,feederTopY-11*d);
 // --- 送り出し装置下端 → ノズル へ短くつなぐフィラメント ---
 g.strokeStyle='#f15b35';g.lineWidth=4*d;
 if(feeding){g.setLineDash([8*d,4*d]);g.lineDashOffset=-(Date.now()/20)%(12*d)}
 g.beginPath();g.moveTo(feederX,feederBottomY);g.lineTo(nx,railY-13*d);g.stroke();g.setLineDash([]);g.lineDashOffset=0;
}
// エクストルーダ（先端は必ず tip の位置＝造形面／ステージ上に接する）
function drawPrintHead(g,W,H,d,tip,extruding){
 const nx=Math.max(72*d,Math.min(W-72*d,tip[0]));
 const tipY=Math.max(104*d,Math.min(H-60*d,tip[1]));
 // 実機と同様に、水平バー・エクストルーダ・ノズルを一体で上下させる。
 const railY=tipY-38*d;
 drawFilamentFeed(g,W,H,d,nx,railY,extruding&&printSim.running);
 // 水平バーは左右のフレーム縦材まで届かせる。
 g.strokeStyle='#657887';g.lineWidth=8*d;g.beginPath();g.moveTo(40*d,railY);g.lineTo(W-40*d,railY);g.stroke();
 g.fillStyle='#4a5765';g.fillRect(nx-19*d,railY-11*d,38*d,22*d);
 g.fillStyle='#414d59';g.fillRect(nx-25*d,railY-14*d,50*d,28*d);
 g.fillStyle='#d49327';g.beginPath();g.moveTo(nx-9*d,tipY-10*d);g.lineTo(nx+9*d,tipY-10*d);g.lineTo(nx+3*d,tipY);g.lineTo(nx-3*d,tipY);g.closePath();g.fill();
 if(extruding){g.strokeStyle='#ff6b35';g.lineWidth=3*d;g.beginPath();g.moveTo(nx,tipY-1*d);g.lineTo(nx,tipY+6*d);g.stroke()}
}
function drawPrinterStage(g,W,H,d,stageY){
 const left=13*d,right=W-13*d,backY=stageY-112*d,frontY=stageY+66*d,backInset=76*d;
 const p0=[left,frontY],p1=[right,frontY],p2=[right-backInset,backY],p3=[left+backInset,backY];
 const lerp=(a,b,t)=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
 g.fillStyle='#dce8ef';g.beginPath();g.moveTo(...p0);g.lineTo(...p1);g.lineTo(...p2);g.lineTo(...p3);g.closePath();g.fill();
 g.strokeStyle='#617789';g.lineWidth=2*d;g.stroke();
 g.save();g.beginPath();g.moveTo(...p0);g.lineTo(...p1);g.lineTo(...p2);g.lineTo(...p3);g.closePath();g.clip();
 for(let i=0;i<=12;i++){const t=i/12,a=lerp(p0,p3,t),b=lerp(p1,p2,t);g.strokeStyle=i%3===0?'rgba(48,116,153,.55)':'rgba(75,139,170,.25)';g.lineWidth=(i%3===0?1.4:.7)*d;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()}
 for(let i=0;i<=16;i++){const t=i/16,a=lerp(p0,p1,t),b=lerp(p3,p2,t);g.strokeStyle=i%4===0?'rgba(48,116,153,.55)':'rgba(75,139,170,.25)';g.lineWidth=(i%4===0?1.4:.7)*d;g.beginPath();g.moveTo(...a);g.lineTo(...b);g.stroke()}
 g.restore();
 g.strokeStyle='#26313d';g.lineWidth=8*d;g.beginPath();g.moveTo(left-3*d,frontY+4*d);g.lineTo(right+3*d,frontY+4*d);g.stroke();
}
function drawPrintSim(){
 const c=$('printCanvas');if(!c||!c.width)return;
 const g=c.getContext('2d',{alpha:false}),W=c.width,H=c.height,d=W/(c.clientWidth||W);
 g.globalAlpha=1;g.fillStyle='#f7fbfd';g.fillRect(0,0,W,H);
 g.strokeStyle='#6b7d8c';g.lineWidth=5*d;g.strokeRect(40*d,32*d,W-80*d,H-72*d);
 const bedY=H-70*d;
 const L=printLayers||buildPrintLayers();
 const stageHomeY=L&&L.stageY?L.stageY:bedY-38*d;
 let tip=[W/2,stageHomeY],extruding=false;
 if(L){
  const layers=L.layers,total=layers.length;
  // 描画は補間済みの displayProgress を使う（ノズルがなめらかに動き残像が出ない）。
  // displayProgress が未設定の環境では実 progress にフォールバック。
  const dProg=(printSim.displayProgress!=null)?printSim.displayProgress:printSim.progress;
  const raw=(dProg/100)*total;
  const done=Math.max(0,Math.min(total,Math.floor(raw+1e-9)));
  const frac=dProg>=100?1:raw-done;
  // 実機は左右（X）はヘッドが、前後（Y）はステージ（＝ステージ上の造形物）が動く。
  // 造形物とノズルを、ステージ台形の遠近（奥ほど上・横は中心へ収束）に沿って
  // 前後シフトさせる。単純な縦移動だと「上下」に見えてしまうため、
  // 奥行き量に応じて縦移動＋横方向の遠近スケールをかけて「前後」に見せる。
  let depth=0,headX=W/2; // depth: 0=基準, 正=奥へ, 負=手前へ（層内の相対値）
  // 走査線（ノズルの往復経路）の間隔。層の縦幅を一定本数で割り、層の大小に
  // よらずノズル速度をほぼ一定に保つ。細かすぎると往復が速く残像化するので、
  // 追える速さになる本数に抑える。
  const SNAKE_ROWS=6;
  const activeLay=(done<total)?layers[done]:null;
  const snakeSpacing=activeLay?Math.max(6*d,((activeLay.bounds.maxY-activeLay.bounds.minY)||1)/SNAKE_ROWS):3.4*d;
  if(done<total&&printSim.progress>0){
   const lay=layers[done];
   const path=makeSnakePath(lay.bounds,snakeSpacing,2*d);
   const previewTip=peekPartialPolylineTip(path,Math.max(.012,frac));
   const layerMidY=(lay.bounds.minY+lay.bounds.maxY)/2,layerSpanY=(lay.bounds.maxY-lay.bounds.minY)||1;
   // ノズルが層の奥（画面上=y小）にいるほど depth を正に。-1〜+1程度に正規化。
   depth=(layerMidY-previewTip[1])/(layerSpanY*.5);
   depth=Math.max(-1,Math.min(1,depth));
   headX=previewTip[0];
  }
  // ステージ台形の遠近量。奥へ動くとき、造形物は「上へ」かつ「やや縮む」。
  const depthRiseY=26*d;   // 奥へ最大移動したときに造形物が持ち上がる画面量
  const depthShrink=0.14;  // 奥へ最大移動したときの遠近縮小率
  const objDy=-depth*depthRiseY;      // depth>0(奥)で上（負方向）へ
  const objScale=1-depth*depthShrink; // depth>0(奥)で縮小
  // スケールの中心は造形物のだいたいの中心（画面中央X・造形物中心Y）。
  const b0=layers[0].bounds;
  const objCx=W/2, objCy=stageHomeY;
  // 着地補正：造形物の底面（objBottomY）をステージ面（stageHomeY）に合わせる。
  // これで造形物が宙に浮かず、ステージ直上に乗って見える。ステージ台には掛けない。
  const seatDy=(L.objBottomY!=null)?(stageHomeY-L.objBottomY):0;
  // 遠近変換：中心 (objCx,objCy) まわりに objScale 倍し、objDy だけ縦にずらす。
  // これを「ステージ台・造形物・積層物・造形中の線」すべてに一括で適用する。
  // ステージ（造形テーブル）も同じ変換の中で描くので、造形物と一体で前後移動する。
  g.save();
  g.translate(objCx,objCy+objDy);g.scale(objScale,objScale);g.translate(-objCx,-objCy);
  // 造形物の点を、遠近変換＋着地補正(seatDy)を通して画面実座標に写す関数。
  const toScreen=p=>[objCx+(p[0]-objCx)*objScale, objCy+objDy+(p[1]-objCy+seatDy)*objScale];
  // ステージ台（造形テーブル）を変換内で描く＝造形物と一緒に前後スライドする。
  // 着地補正 seatDy は掛けない（台はステージ面そのもの）。
  drawPrinterStage(g,W,H,d,stageHomeY);
  // ここから先の造形物・積層物・造形中の線には、着地補正 seatDy を追加で掛ける。
  g.translate(0,seatDy);
  g.fillStyle='rgba(0,0,0,.07)';g.beginPath();
  g.ellipse((b0.minX+b0.maxX)/2,stageHomeY-seatDy+5*d,(b0.maxX-b0.minX)*.46,9*d,0,0,Math.PI*2);g.fill();
  for(let i=0;i<done;i++){
   const lay=layers[i],t=total>1?i/(total-1):0;
   g.fillStyle=lay.isText?`rgb(255,${(142+20*t)|0},${(66+16*t)|0})`:`rgb(${(226+16*t)|0},${(94+18*t)|0},${(50+10*t)|0})`;
   g.fill(lay.fill);
   if(lay.edge){g.strokeStyle='rgba(120,44,20,.35)';g.lineWidth=1*d;g.stroke(lay.edge)}
  }
  if(done<total&&printSim.progress>0){
   const lay=layers[done];
   if(lay.edge){g.strokeStyle='rgba(255,168,64,.9)';g.lineWidth=1.8*d;g.stroke(lay.edge)}
   g.save();g.clip(lay.fill);
   const path=makeSnakePath(lay.bounds,snakeSpacing,2*d);
   g.strokeStyle='rgba(170,76,34,.14)';g.lineWidth=2.2*d;g.lineCap='round';g.lineJoin='round';
   g.beginPath();path.forEach((q,i)=>i?g.lineTo(q[0],q[1]):g.moveTo(q[0],q[1]));g.stroke();
   // ノズルの走査は経路上を高速に往復するため、frac をそのまま使うとノズルが
   // 瞬間移動して残像（2つに見える）になる。そこで描画用の drawnFrac を、
   // 経路の総距離に対する一定速度で目標 frac へ寄せ、ノズルも線もなめらかに進める。
   // 線は drawnFrac まで描き、その先端をノズル位置にするので両者は常に一致する。
   const targetFrac=Math.max(.012,frac);
   const smooth=printSim.running&&printSim.phase==='印刷中';
   // 層が変わったら描画進捗をリセット。
   if(printSim.drawLayer!==done){printSim.drawLayer=done;printSim.drawnFrac=smooth?0:targetFrac;}
   if(smooth&&printSim.drawnFrac!=null){
    // 経路総距離を求め、1フレームに進める最大割合を「画面幅の約2.2%」相当にする。
    let pathLen=0;for(let i=1;i<path.length;i++)pathLen+=Math.hypot(path[i][0]-path[i-1][0],path[i][1]-path[i-1][1]);
    const maxFracStep=(pathLen>0)?(W*0.022)/pathLen:1;
    const cur=printSim.drawnFrac;
    printSim.drawnFrac=(targetFrac>cur)?Math.min(targetFrac,cur+maxFracStep):targetFrac;
   }else{
    printSim.drawnFrac=targetFrac;
   }
   const drawFrac=(printSim.drawnFrac!=null)?printSim.drawnFrac:targetFrac;
   const localTip=drawPartialPolyline(g,path,drawFrac,lay.isText?'#ff9a4d':'#ff7f32',3.4*d);
   g.restore();
   extruding=true;
   // ノズル先端は造形物と同じ遠近変換を通した実座標に置く（線の先端＝ノズル）。
   tip=toScreen(localTip);
  }else if(done>=total){
   // 印刷完了：造形物から少しだけ持ち上げ、右側の送り出し装置より下で停止する。
   const topY=layers[total-1]&&layers[total-1].bounds?layers[total-1].bounds.minY:stageHomeY-90*d;
   tip=[W*.72,Math.max(205*d,topY-20*d)];
  }
  g.restore();
  printSim.totalLayers=total;
 }else{
  // レイヤー未構築時でも、ステージ台だけは基準位置に描いておく。
  drawPrinterStage(g,W,H,d,stageHomeY);
 }
 drawPrintHead(g,W,H,d,tip,extruding);
}
function updatePrintUi(){ $('nozzleTemp').textContent=Math.round(printSim.nozzle)+'°C';$('bedTemp').textContent=Math.round(printSim.bed)+'°C';$('printPercent').textContent=Math.round(printSim.progress)+'%';$('printProgressSlider').value=Math.round(printSim.progress);$('printPhase').textContent=printSim.phase;$('printerStatus').textContent=printSim.phase;$('printLayer').textContent=`${printSim.currentLayer} / ${printSim.totalLayers}`;$('printStartBtn').textContent=printSim.running?'一時停止':(printSim.progress>=100?'もう一度':'スタート');$('printFinished').classList.toggle('show',printSim.progress>=100);drawPrintSim()}
function resetPrintSim(){clearInterval(printSim.timer);filamentFeedAngle=0;printSim.drawLayer=-1;printSim.drawnFrac=0;Object.assign(printSim,{running:false,progress:0,displayProgress:0,nozzle:25,bed:25,currentLayer:0,phase:'待機中',logs:[]});const L=buildPrintLayers();printSim.totalLayers=L?L.layers.length:1;addPrintLog(`; STL loaded: ${printMeshSnapshot.length} triangles`);addPrintLog(`; Text triangles: ${printMeshSnapshot.filter(t=>t.kind==='text').length}`);addPrintLog('; Slice layer height = 0.2mm');updatePrintUi()}
function togglePrint(){if(printSim.running){printSim.running=false;clearInterval(printSim.timer);printSim.phase='一時停止';updatePrintUi();return}if(printSim.progress>=100)resetPrintSim();printSim.running=true;printSim.phase=(printSim.nozzle<209||printSim.bed<59)?'加熱中':'印刷中';printSim.timer=setInterval(()=>{if(printSim.phase==='加熱中'){printSim.nozzle=Math.min(210,printSim.nozzle+5);printSim.bed=Math.min(60,printSim.bed+1.4);if(printSim.nozzle>=210&&printSim.bed>=60){printSim.phase='印刷中';addPrintLog('M104 S210 ; nozzle ready');addPrintLog('M140 S60 ; bed ready');addPrintLog('G28 ; home axes')}}else{const prevLayer=printSim.currentLayer;printSim.progress=Math.min(100,printSim.progress+.8);printSim.currentLayer=Math.min(printSim.totalLayers,Math.ceil(printSim.totalLayers*printSim.progress/100));if(printSim.currentLayer!==prevLayer)addPrintLog(`G1 Z${(printSim.currentLayer*.2).toFixed(2)} ; layer ${printSim.currentLayer}/${printSim.totalLayers}`);else if(Math.round(printSim.progress)%4===0)addPrintLog(`G1 X${(25+Math.sin(printSim.progress)*20).toFixed(1)} Y${(15+Math.cos(printSim.progress)*8).toFixed(1)} E${(printSim.progress*.12).toFixed(2)}`);if(printSim.progress>=100){printSim.running=false;clearInterval(printSim.timer);printSim.phase='印刷完了';addPrintLog('M104 S0 ; heater off');addPrintLog('M84 ; motors off')}}updatePrintUi()},90);updatePrintUi()}
async function openPrintSimulator(){try{const fromDialog=$('stlDialog').open&&savedExportMesh;if(!fromDialog&&(!solidExportCache||meshBuildCompleted!==meshBuildRequested))await ensureMeshReady();printLayers=null;printMeshSnapshot=fromDialog||completedMesh();if(!fromDialog||!state.stl)state.stl=stl(printMeshSnapshot);unlockStep(5);$('stlDialog').open&&$('stlDialog').close();$('printSimDialog').showModal();requestAnimationFrame(()=>{resizePrintCanvas();resetPrintSim()})}catch(e){console.error(e);alert(e.message||'立体の一体化に失敗しました。')}}
$('printProgressSlider').oninput=e=>{printSim.running=false;clearInterval(printSim.timer);const prevLayer=printSim.currentLayer;printSim.progress=Number(e.target.value);printSim.displayProgress=printSim.progress;printSim.drawLayer=-1;printSim.nozzle=210;printSim.bed=60;printSim.phase=printSim.progress>=100?'印刷完了':'手動確認';printSim.currentLayer=Math.min(printSim.totalLayers,Math.ceil(printSim.totalLayers*printSim.progress/100));if(printSim.currentLayer!==prevLayer)addPrintLog(`; Manual layer ${printSim.currentLayer}/${printSim.totalLayers}`);updatePrintUi()};
$('stlToPrint').onclick=openPrintSimulator;$('printStartBtn').onclick=togglePrint;$('printResetBtn').onclick=resetPrintSim;$('closePrintSim').onclick=()=>{printSim.running=false;clearInterval(printSim.timer);$('printSimDialog').close()};$('printSimDialog').addEventListener('cancel',e=>{e.preventDefault();printSim.running=false;clearInterval(printSim.timer);$('printSimDialog').close()});


const printVideo=$('printVideo');
let printVideoLoaded=false;
function preparePrintVideo(){
 if(printVideoLoaded||!printVideo)return;
 const source=printVideo.querySelector('source[data-src]');
 if(source){source.src=source.dataset.src;source.removeAttribute('data-src')}
 printVideo.load();
 printVideoLoaded=true;
}
function openPrintVideo(){
 if(!state.stl)state.stl=stl();
 unlockStep(5);
 if($('stlDialog').open)$('stlDialog').close();
 $('printDialog').showModal();
 preparePrintVideo();
}
function closePrintVideo(){
 if(printVideo){printVideo.pause();}
 $('printDialog').close();
}
if(printVideo){
 const loading=$('videoLoading');
 printVideo.addEventListener('loadstart',()=>{if(loading)loading.hidden=false});
 printVideo.addEventListener('canplay',()=>{if(loading)loading.hidden=true});
 printVideo.addEventListener('playing',()=>{if(loading)loading.hidden=true});
 printVideo.addEventListener('waiting',()=>{if(loading)loading.hidden=false});
 printVideo.addEventListener('error',()=>{if(loading){loading.hidden=false;loading.textContent='動画を読み込めませんでした。通信環境を確認してください。'}});
}
$('openPrintBtn').onclick=openPrintVideo;
$('closePrint').onclick=closePrintVideo;
$('printDialog').addEventListener('cancel',e=>{e.preventDefault();closePrintVideo()});

function openStageFromUser(n){
 if(n>state.maxStep)return;
 setStep(n);
 explain(n);
}
document.querySelectorAll('.stage-card .stage-head').forEach((h,i)=>h.addEventListener('click',()=>openStageFromUser(i+1)));
document.querySelectorAll('.step-chip').forEach((b,i)=>b.addEventListener('click',()=>openStageFromUser(i+1)));
$('helpBtn').onclick=()=>explain(state.step);
$('resetBtn').onclick=()=>{if(confirm('作業中の作品と入力内容を消去します。保存済みのSTLは残ります。よろしいですか？')){document.querySelectorAll('input[type=text]').forEach(el=>{el.value=el.defaultValue});location.reload()}};
window.addEventListener('resize',()=>{resize();if($('printSimDialog').open)resizePrintCanvas()});
window.addEventListener('orientationchange',()=>{setTimeout(()=>{resize();if($('printSimDialog').open)resizePrintCanvas()},250);setTimeout(resize,700)});
new ResizeObserver(resize).observe($('canvasWrap'));
// iPad Safari は user-scalable=no を無視するため、2本指/ダブルタップによる
// ページ全体の拡大をここで止める（3D表示のピンチ操作は canvas 側で処理）。
document.addEventListener('gesturestart',e=>e.preventDefault(),{passive:false});
document.addEventListener('gesturechange',e=>e.preventDefault(),{passive:false});
document.addEventListener('dblclick',e=>{if(!e.target.closest('input,textarea,.stlbox'))e.preventDefault()},{passive:false});
if(window.visualViewport)window.visualViewport.addEventListener('resize',()=>resize());
document.fonts.ready.then(()=>{textRunCache.clear();setStep(1);resize();$('startDialog').showModal()});setStep(1);resize();
