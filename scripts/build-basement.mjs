// Regenerate Pixel Forge source from the project root, then export the level and props.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { CENTER, LANE } from '../src/combat/basementRing.js';
const json=(p,o)=>writeFileSync(p, JSON.stringify(o,null,1)+'\n');
const palette={K:'outline',N:'night',D:'dark_slate',S:'slate',G:'gray',L:'light_gray',W:'white',B:'navy',U:'blue',C:'cyan',P:'plum',M:'magenta',H:'hot_pink',R:'salmon',A:'amber',Y:'yellow',X:'crimson'};
let grid;
function canvas(w,h){grid=Array.from({length:h},()=>Array(w).fill('.'))}
function box(x,y,w,h,c){for(let j=y;j<y+h;j++)grid[j]?.fill(c,x,x+w)}
function save(name,at,options={}){
 const dir='sprites/'+name;
 mkdirSync(dir+'/frames',{recursive:true});
 const used=new Set(grid.flat());
 json(dir+'/sprite.json',{name,type:'prop',view:'topdown',size:[grid[0].length,grid.length],origin:[0,0],solid:false,ysort:false,...options,
 palette:Object.fromEntries(Object.entries(palette).filter(([k])=>used.has(k))),animations:{idle:{frames:['idle']}}});
 writeFileSync(dir+'/frames/idle.txt',grid.map(r=>r.join('')).join('\n')+'\n');
 level.objects.list.push({prop:name,at});
}
const file='levels/brock_basement.json',level=JSON.parse(readFileSync(file));
level.objects.list=level.objects.list.filter(o=>!o.prop?.startsWith('brawl_'));
level.objects.list.find(o=>o.type==='spawn').at=[840,376];
level.objects.list.find(o=>o.type==='stairs').at=[920,168];
const rows=level.layers[0].rows=Array.from({length:46},(_,i)=>{
 const mid=i===2?'A'+'B'.repeat(66)+'D':i===3?'I'+'F'.repeat(66)+'I':i===43?'I'+'C'.repeat(66)+'I':
 i>=4&&i<=9?'I'+'k'.repeat(51)+'ISSSSSI'+'k'.repeat(8)+'I':'I'+'k'.repeat(66)+'I';
 return i<2||i>43?' '.repeat(72):'  '+mid+'  ';
});
if(rows.some(r=>r.length!==72))throw Error('bad row');

// Steel floor with recessed joints, perimeter lights and hazard stripes.
canvas(1056,624);
for(let y=0;y<624;y+=48)for(let x=0;x<1056;x+=48){
 box(x,y,48,48,'N');box(x+1,y+1,47,47,'D');
 box(x+2,y+1,45,1,'S');
 for(const i of [4,43])for(const j of [4,43])box(x+i,y+j,2,1,'N');
}
for(let x of [6,1037]){
 box(x,0,13,624,'K');
 for(let y=10;y<614;y+=52){
 box(x+1,y,11,40,'N');box(x+4,y+5,5,30,x<100?'B':'P');
 box(x+5,y+7,3,26,x<100?'C':'H');box(x+6,y+9,1,22,'W');
 }
}
box(816,0,112,128,'.');
box(32,0,288,202,'.');
box(336,0,384,74,'.');
save('brawl_floor',[48,64]);

// Hand-cut five by seven lettering. Each tube gets a pool of colored light and a white core.
const font={A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',E:'1f10101e10101f',K:'11121418141211',L:'1010101010101f',M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',W:'1111111515150a'};
function letters(word,cx,y,s,pal,lean=0){
 const cells=[];
 [...word].forEach((c,i)=>font[c]?.match(/../g).forEach((v,j)=>{
 for(let k=0;k<5;k++)if(parseInt(v,16)&(16>>k))cells.push([Math.floor(cx-(word.length*6-1)*s/2)+(6*i+k)*s+(6-j)*lean,y+j*s]);
 }));
 [...pal].forEach((c,i)=>{let d=pal.length-i-1;for(const [x,y] of cells)box(x-d,y-d,s+2*d,s+2*d,c)});
}
canvas(384,96);
box(0,0,384,96,'K');
for(let y=4;y<94;y+=6)box(3,y,378,4,'N');
for(let y of [5,89]){box(7,y,370,2,'B');box(12,y,360,1,'C')}
for(let x of [5,377])box(x,7,2,82,'U');
for(let i=0;i<3;i++)for(let j=0;j<22;j++)for(let x of [24,334]){
 const a=x+i*9+(x===24?1:-1)*Math.floor(Math.abs(11-j)*0.8);
 box(a,48+j,5,1,'B');box(a+1,48+j,3,1,'C');
}
letters('BROCK BASEMENT',192,13,3,'BUC');
letters('BRAWLERS',189,41,6,'PMHRW',1);
save('brawl_neon',[CENTER-192,42]);
// The art carries the labels in Pixel Forge. Phaser draws live player names and digits.
Object.assign(font,{
 P:'1e11111e101010',D:'1e11111111111e',F:'1f10101e101010',G:'0f10101711110f',H:'1111111f111111',
 I:'1f04040404041f',J:'0702020212120c',U:'1111111111110e',Y:'11110a04040404',0:'0e11111111110e',
});
canvas(288,224);
box(0,0,288,224,'K');
for(let y=4;y<42;y+=6)box(4,y,280,4,'N');
for(const y of [4,217]){box(6,y,276,3,'B');box(6,y+1,276,1,'C')}
for(const x of [4,281]){box(x,6,3,212,'B');box(x+1,6,1,212,'C')}
letters('SCOREBOARD',142,12,3,'PMHRW',1);
for(const x of [20,231])for(let i=0;i<3;i++)box(x+i*13,20,8,4,'C');
letters('PLAYER',68,41,2,'BC');
letters('KOS',171,41,2,'BC');
letters('DEATHS',237,41,2,'PR');
for(let i=0;i<8;i++){
 const y=60+19*i;
 box(12,y,264,18,i%2?'N':'D');
 box(14,y+2,3,14,i%2?'U':'H');
 for(const x of [171,237]){
  box(x-29,y+1,58,16,'K');
 }
}
save('brawl_scoreboard',[80,42],{solid:true,footprint:[0,0,288,224]});


// Raised ring, colored turnbuckles, three tensioned ropes, canvas and apron.
canvas(416,304);
box(6,44,404,246,'N');box(10,35,396,250,'K');
box(14,40,388,238,'N');
box(16,40,384,224,'S');
box(20,44,376,216,'G');
box(25,49,366,206,'L');
for(let x=26;x<390;x+=8)for(let y of [54,249])box(x,y,4,1,'G');
for(let y=56;y<248;y+=8)for(let x of [30,385])box(x,y,1,4,'G');
for(let j=-70;j<=70;j++)for(let i=-70;i<=70;i++){
 const r=i*i+j*j;
 if((r<4900&&r>4450)||(r<4100&&r>3900))box(208+i,152+j,1,1,'G');
}
letters('BBB',205,131,6,'GS',1);
for(let side of [0,1]){
 const col=side?'U':'H',dark=side?'B':'X',shine=side?'C':'R';
 for(let j=0;j<50;j++)for(let y of [45,258-j])box(side?396-50+j:20,y+(y===45?j:0),50-j,1,col);
 for(let x=side?216:17;x<(side?395:198);x+=13)for(let j=0;j<10;j++)box(x+9-j,268+j,6,1,dark);
 for(let n=0;n<3;n++){
 const x=(side?399:15)+n*3-3;
 box(x,28,3,220,'K');box(x+1,28,1,220,[col,'W',shine][n]);
 }
}
for(let base of [7,230])for(let n=0;n<3;n++)for(let x=16;x<400;x++){
 const y=base+n*12+Math.round(4*Math.sin(Math.PI*(x-16)/384));
 box(x,y,1,5,'K');box(x,y+1,1,3,['H','L','U'][n]);box(x,y+1,1,1,['R','W','C'][n]);
}
for(let x of [16,400])for(let y of [0,222]){
 const [dark,col,hi]=x===16?'XHR':'BUC';
 box(x-10,y,21,50,'K');box(x-8,y+2,17,45,dark);box(x-6,y+2,11,42,col);
 box(x-6,y+3,3,40,hi);box(x-6,y+2,12,2,'W');
 for(let j of [11,23,35]){box(x-9,y+j,19,3,'K');box(x-6,y+j,13,1,hi)}
 box(x-11,y+46,23,5,'K');box(x-9,y+46,19,2,'S');
}
for(let y=0;y<3;y++){
 box(167-y*5,264+y*10,82+y*10,12,'K');
 box(169-y*5,265+y*10,78+y*10,6,'S');
 box(169-y*5,270+y*10,78+y*10,1,'L');
 for(let x=174;x<244;x+=8)box(x,267+y*10,4,1,'N');
}
save('brawl_ring',[CENTER-208,LANE-152]);
// Two inward-facing benches per side. Each has two padded seats and a steel frame.
for (const west of [true, false]) {
 const name = west ? 'brawl_bench_west' : 'brawl_bench_east';
 const x = west ? CENTER-308 : CENTER+264;
 const [dark, mid, light] = west ? 'XHR' : 'BUC';
 canvas(44,90);
 const slat = (x,y,w,h,c) => box(west ? x : 44-x-w, y, w, h, c);
 slat(4,6,39,83,'N');
 for (const y of [4,73]) {
  slat(3,y,37,14,'K'); slat(6,y+2,31,9,'S'); slat(6,y+2,31,2,'L');
  for (const foot of [6,30]) { slat(foot,y+6,7,6,'K'); slat(foot+1,y+6,5,2,'G'); }
 }
 slat(5,2,32,80,'K'); slat(6,3,30,77,'D');
 for (const y of [4,43]) {
  slat(10,y,26,37,'K'); slat(11,y+1,24,34,dark);
  slat(13,y+2,20,29,mid); slat(14,y+2,18,2,light);
  slat(30,y+5,2,24,light); slat(11,y+34,23,1,'S');
  for (const k of [11,20]) slat(14,y+k,16,1,dark);
  slat(2,y-1,10,39,'K'); slat(3,y,8,36,dark);
  slat(4,y+1,5,31,mid); slat(4,y+1,2,30,light);
 }
 for (const y of [0,39,78]) {
  slat(1,y,39,6,'K'); slat(2,y+1,37,3,'S'); slat(2,y+1,37,1,'L');
  slat(5,y+2,2,2,'K'); slat(34,y+2,2,2,'K');
 }
 save(name,[x,LANE-116]);
 level.objects.list.push({prop:name,at:[x,LANE+34]});
}
json(file,level);
