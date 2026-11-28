/* Boolean union of vertical polygonal prisms by planar sweep.
 * Uses oriented side edges, not potentially ambiguous overlapping cap triangles.
 * Coordinates are welded to 0.000001 mm. No external library required. */
(function(root){
'use strict';
const EPS=1e-6,Q=x=>Math.round(x/EPS)*EPS;
const uniq=a=>{a.sort((a,b)=>a-b);return a.filter((v,i)=>i===0||v-a[i-1]>EPS*.51)};
function union(mesh, hole, color){
 const edges=[],zs=[];
 function edge(a,b,z0,z1,cut=false,kind='body'){
  const x=Q(a[0]),y=Q(a[1]),X=Q(b[0]),Y=Q(b[1]);
  if(x===X&&y===Y)return;
  z0=Q(z0);z1=Q(z1);if(z1<=z0)return;
  edges.push({x,y,X,Y,z0,z1,cut,kind,lo:Math.min(x,X),hi:Math.max(x,X),yl:Math.min(y,Y),yh:Math.max(y,Y),d:X>x?1:-1});zs.push(z0,z1);
 }
 for(const t of mesh){
  const p=[t.a,t.b,t.c],z0=Math.min(...p.map(v=>v[2])),z1=Math.max(...p.map(v=>v[2]));
  if(z1-z0<EPS)continue;
  for(let i=0;i<3;i++){const a=p[i],b=p[(i+1)%3];if(Math.abs(a[2]-z0)<EPS*.1&&Math.abs(b[2]-z0)<EPS*.1)edge(a,b,z0,z1,false,t.kind||'body');}
 }
 if(!edges.length)return [];
 const z=uniq(zs),nz=z.length-1;
 // Subtract the hanging hole from every height, including any text crossing it.
 if(hole){const n=48;for(let i=0;i<n;i++){const p=k=>[hole.x+hole.r*Math.cos(2*Math.PI*k/n),hole.y+hole.r*Math.sin(2*Math.PI*k/n)];edge(p(i),p(i+1),z[0],z[nz],true);}}
 const xs=[];for(const e of edges){xs.push(e.x,e.X);e.k0=z.indexOf(e.z0);e.k1=z.indexOf(e.z1);if(e.x!==e.X)e.at=x=>e.y+(x-e.x)*(e.Y-e.y)/(e.X-e.x);}
 // Every crossing is an event: ordering is constant in each open x slab.
 const sloping=edges.filter(e=>e.at).sort((a,b)=>a.lo-b.lo);
 for(let i=0;i<sloping.length;i++){const a=sloping[i];for(let j=i+1;j<sloping.length;j++){const b=sloping[j];if(b.lo>=a.hi)break;if(b.yh<a.yl||b.yl>a.yh)continue;const l=Math.max(a.lo,b.lo),r=Math.min(a.hi,b.hi);if(r-l<1e-12)continue;const dl=a.at(l)-b.at(l),dr=a.at(r)-b.at(r);if(dl*dr<0){const x=l+(r-l)*dl/(dl-dr);if(x>l&&x<r)xs.push(x);}}}
 const X=xs.sort((a,b)=>a-b).filter((v,i,a)=>!i||v-a[i-1]>1e-10),out=[],sections=Array.from({length:nz},(_,k)=>({z0:z[k],z1:z[k+1],edges:[]}));let active=[],next=0,prev=null;
 const key=(x,y,z)=>[Q(x),Q(y),Q(z)];
 function face(a,b,c,kind='body'){
  const u=b.map((v,i)=>v-a[i]),v=c.map((v,i)=>v-a[i]);
  if(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])<1e-14)return;
  out.push({a,b,c,color,kind,face:Math.abs(a[2]-b[2])+Math.abs(a[2]-c[2])<EPS*.1?(u[0]*v[1]-u[1]*v[0]>0?'top':'bottom'):'side'});
 }
 function quad(a,b,c,d,kind){face(a,b,c,kind);face(a,c,d,kind);}
 function band(x0,y0,x1,y1,k,reverse,kind){const a=key(x0,y0,z[k]),b=key(x1,y1,z[k]),c=key(x1,y1,z[k+1]),d=key(x0,y0,z[k+1]);if(a[0]===b[0]&&a[1]===b[1])return;if(reverse){quad(b,a,d,c,kind);sections[k].edges.push([b.slice(0,2),a.slice(0,2)]);}else{quad(a,b,c,d,kind);sections[k].edges.push([a.slice(0,2),b.slice(0,2)]);}}
 function slab(l,r){
  const mid=(l+r)/2;
  while(next<sloping.length&&sloping[next].lo<mid)active.push(sloping[next++]);
  active=active.filter(e=>e.hi>mid);
  const list=active.map(e=>({e,y:e.at(mid)})).sort((a,b)=>a.y-b.y);
  const groups=[];for(const v of list){const g=groups[groups.length-1];if(g&&Math.abs(v.y-g.y)<EPS*.05)g.es.push(v.e);else groups.push({y:v.y,es:[v.e]});}
  const B=new Int32Array(nz),T=new Int32Array(nz),C=new Int32Array(nz),cells=[];
  for(let i=0;i<groups.length;i++){
   const g=groups[i];g.l=Q(g.es[0].at(l));g.r=Q(g.es[0].at(r));
   for(const e of g.es)for(let k=e.k0;k<e.k1;k++)(e.cut?C:e.kind==='text'?T:B)[k]+=e.d;
   if(i+1<groups.length)cells.push({low:g,high:groups[i+1],occ:Array.from(B,(b,k)=>(b>0||T[k]>0)&&C[k]<=0),text:Array.from(T,(t,k)=>t>0)});
  }
  return {l,r,groups,cells};
 }
 // At an x event, use the same y vertices for both neighboring slabs.
 function seam(x,a,b){
  const ys=uniq([...(a?a.groups.map(g=>g.r):[]),...(b?b.groups.map(g=>g.l):[])]);
  // Snap endpoints of crossings within a few millionths to the same vertex.
  const Y=[];for(const y of ys){if(!Y.length||y-Y[Y.length-1]>EPS*3)Y.push(y);}
  const snap=y=>{let lo=0,hi=Y.length;while(lo<hi){const m=(lo+hi)>>1;if(Y[m]<y-EPS*3)lo=m+1;else hi=m;}return lo<Y.length&&Math.abs(Y[lo]-y)<=EPS*3?Y[lo]:y;};
  if(a)for(const g of a.groups)g.r=snap(g.r);
  if(b)for(const g of b.groups)g.l=snap(g.l);
  const occ=(s,side,y)=>{if(s)for(const c of s.cells)if(y>c.low[side]&&y<c.high[side])return c;return null;};
  for(let i=0;i+1<Y.length;i++){const lo=Y[i],hi=Y[i+1],mid=(lo+hi)/2,A=occ(a,'r',mid),B=occ(b,'l',mid);for(let k=0;k<nz;k++){const aa=!!A&&A.occ[k],bb=!!B&&B.occ[k];if(aa!==bb)band(x,lo,x,hi,k,bb,(aa?A:B).text[k]?'text':'body');}}
  return Y;
 }
 function emit(s,L,R){
  const {l,r,cells,groups}=s;
  for(let i=0;i<groups.length;i++){const g=groups[i],a=cells[i-1],b=cells[i];for(let k=0;k<nz;k++){const aa=!!a&&a.occ[k],bb=!!b&&b.occ[k];if(aa!==bb)band(l,g.l,r,g.r,k,aa,(aa?a:b).text[k]?'text':'body');}}
  for(const c of cells){
   const a=c.low,b=c.high;
   if(b.l<a.l||b.r<a.r)throw Error('Crossing boundary '+JSON.stringify([l,r,a.l,a.r,b.l,b.r]));
   if(b.l===a.l&&b.r===a.r)continue;
   // Convex trapezoid with any seam vertices retained. Connect the two
   // vertical chains directly, avoiding extra center vertices and tiny fans.
   const chain=(lo,hi,cuts,x)=>[lo,...cuts.filter(y=>y>lo&&y<hi),...(hi===lo?[]:[hi])].map(y=>[x,y]);
   const ll=chain(a.l,b.l,L,l),rr=chain(a.r,b.r,R,r),tris=[];
   let i=0,j=0;
   while(i+1<ll.length||j+1<rr.length){
    const advanceL=j+1===rr.length||(i+1<ll.length&&(ll[i+1][1]-a.l)/(b.l-a.l)<=(rr[j+1][1]-a.r)/(b.r-a.r));
    if(advanceL){tris.push([ll[i],rr[j],ll[i+1]]);i++;}else{tris.push([ll[i],rr[j],rr[j+1]]);j++;}
   }
   for(let k=0;k<=nz;k++){
    const below=k>0&&c.occ[k-1],above=k<nz&&c.occ[k];if(below===above)continue;
    const kind=c.text[below?k-1:k]?'text':'body';
    for(const t of tris){const [a,b,c]=t.map(p=>key(...p,z[k]));if(below)face(a,b,c,kind);else face(a,c,b,kind);}
   }
  }
 }
 let left=[];
 for(let i=0;i+1<X.length;i++){
  const s=slab(X[i],X[i+1]);const Y=seam(X[i],prev,s);if(prev)emit(prev,left,Y);prev=s;left=Y;
 }
 if(prev)emit(prev,left,seam(X[X.length-1],prev,null));
 out.sections=sections;
 return out;
}
// A closed consistently oriented single connected boundary must use each edge twice.
function validate(mesh){
 const m=new Map(),parent=mesh.map((_,i)=>i);let volume=0;
 const find=x=>{while(parent[x]!==x){parent[x]=parent[parent[x]];x=parent[x];}return x;};
 for(let i=0;i<mesh.length;i++){const t=mesh[i],p=[t.a,t.b,t.c],s=p.map(v=>v.map(x=>Math.round(x/EPS)).join(','));
  volume+=(p[0][0]*(p[1][1]*p[2][2]-p[1][2]*p[2][1])+p[0][1]*(p[1][2]*p[2][0]-p[1][0]*p[2][2])+p[0][2]*(p[1][0]*p[2][1]-p[1][1]*p[2][0]))/6;
  for(let j=0;j<3;j++){let a=s[j],b=s[(j+1)%3],d=a<b?1:-1,k=d===1?a+'|'+b:b+'|'+a;let e=m.get(k);if(!e)m.set(k,{n:1,d,i});else{e.n++;e.d+=d;parent[find(i)]=find(e.i);}}
 }
 let bad=0;const badEdges=[];for(const [k,e] of m)if(e.n!==2||e.d!==0){bad++;if(badEdges.length<10)badEdges.push([k,e.n,e.d]);}
 const components=new Set(parent.map((_,i)=>find(i))).size;
 return {ok:mesh.length>0&&bad===0&&components===1&&volume>0,bad,components,volume,triangles:mesh.length,badEdges};
}
// Repair the rare case of contours touching only at one point: bridge the
// zero-width contact by a 0.004 mm square, far below normal FDM resolution.
function unite(mesh,hole,color){
 let input=mesh.slice(),m=union(input,hole,color),report=validate(m),repairs=0;
 for(let pass=0;!report.ok&&pass<2&&report.bad>0&&report.bad<=10;pass++){
  const patches=new Map();let valid=true;
  for(const [key,n,d] of report.badEdges){
   const [a,b]=key.split('|').map(v=>v.split(',').map(x=>Number(x)*EPS));
   if(n!==4||d!==0||Math.abs(a[0]-b[0])>EPS||Math.abs(a[1]-b[1])>EPS){valid=false;break;}
   const id=a.slice(0,2).join(','),lo=Math.min(a[2],b[2]),hi=Math.max(a[2],b[2]),old=patches.get(id);
   if(old){old.lo=Math.min(old.lo,lo);old.hi=Math.max(old.hi,hi);}else patches.set(id,{x:a[0],y:a[1],lo,hi});
  }
  if(!valid||!patches.size)break;
  for(const {x,y,lo,hi} of patches.values()){
   const r=.002*(pass+1),p=[[x-r,y-r],[x+r,y-r],[x+r,y+r],[x-r,y+r]];
   for(let i=0;i<4;i++){const j=(i+1)%4,a=[...p[i],lo],b=[...p[j],lo],c=[...p[j],hi],d=[...p[i],hi];input.push({a,b,c,kind:'body'},{a,b:c,c:d,kind:'body'});}
   repairs++;
  }
  m=union(input,hole,color);report=validate(m);
 }
 report.repairs=repairs;m.report=report;
 return m;
}
function sectionLoops(mesh,z){
 const s=(mesh.sections||[]).find(s=>z>=s.z0&&z<s.z1);if(!s)return [];
 if(s.loops)return s.loops;
 const id=p=>p.map(x=>Math.round(x/EPS)).join(','),map=new Map();
 const edges=s.edges.map(e=>({a:e[0],b:e[1],used:false}));
 for(const e of edges){const k=id(e.a);if(!map.has(k))map.set(k,[]);map.get(k).push(e);}
 const loops=[];
 for(const e of edges){if(e.used)continue;const loop=[e.a],start=id(e.a);let cur=e;
  while(cur&&!cur.used){cur.used=true;const k=id(cur.b);if(k===start){if(loop.length>=3)loops.push(loop);break;}loop.push(cur.b);cur=(map.get(k)||[]).find(q=>!q.used);}
 }
 s.loops=loops;return loops;
}
root.TsukurinSolid={union,validate,unite,sectionLoops};
})(typeof window!=='undefined'?window:globalThis);
