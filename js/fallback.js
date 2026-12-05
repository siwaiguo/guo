// WebGL 2.0 不可用时的兼容预览。正式渲染仍由 renderer.js 完成，
// 这里主要保证低配置电脑也能打开页面、查看交互并导出说明截图。
export class FallbackRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.settings = {
      ambientOn: true, diffuseOn: true, specularOn: true,
      shadowOn: true, blinn: false, animate: true,
      pointIntensity: 1.25, shadowArea: 9, shadowBias: 0.0025, lightAngle: 42
    };
    this.camera = { yaw: -0.55, pitch: 0.28, distance: 13.5, target: [0, 1.5, -0.4] };
    this.objects = [
      item(1, "floor", "纹理地面", [0.72,0.72,0.70], 0.19, 0.12, 18),
      item(2, "backWall", "后墙", [0.39,0.43,0.52], 0.23, 0.08, 10),
      item(3, "leftWall", "左墙", [0.31,0.36,0.44], 0.23, 0.08, 10),
      item(4, "table", "展示台", [0.22,0.24,0.28], 0.18, 0.55, 54),
      item(5, "crate", "木箱", [0.66,0.36,0.16], 0.20, 0.28, 24),
      item(6, "blueBox", "蓝色方块", [0.16,0.39,0.72], 0.20, 0.65, 70),
      item(7, "vase", "红色花瓶", [0.68,0.12,0.12], 0.20, 0.90, 90),
      item(8, "mirror", "环境反射球", [0.24,0.29,0.34], 0.11, 1.20, 110),
      item(9, "pedestal", "反射球底座", [0.12,0.14,0.18], 0.16, 0.50, 45),
      item(10, "lampStand", "灯架", [0.13,0.14,0.17], 0.20, 0.80, 80),
      item(11, "lamp", "点光源灯罩", [1.0,0.42,0.19], 0.95, 0.55, 40),
      item(12, "seat", "长凳", [0.28,0.48,0.35], 0.20, 0.20, 20)
    ];
    this.selectedId = 5;
    this.hitAreas = [];
  }

  get selectedObject() { return this.objects.find(o => o.id === this.selectedId); }
  resetCamera() { Object.assign(this.camera, { yaw:-0.55, pitch:0.28, distance:13.5 }); }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(this.canvas.clientWidth * dpr));
    const h = Math.max(1, Math.floor(this.canvas.clientHeight * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
  }

  render(time = 0) {
    this.resize();
    const ctx = this.ctx, w = this.canvas.width, h = this.canvas.height;
    ctx.clearRect(0,0,w,h);
    const s = w / 1100, sy = h / 720;
    ctx.save();
    ctx.scale(s, sy);
    this.drawBackground(ctx);
    this.hitAreas = [];

    // 墙面和地面
    this.polygon(ctx, [[0,0],[1100,0],[1100,520],[0,520]], "#273044");
    this.polygon(ctx, [[0,520],[1100,520],[930,720],[120,720]], this.surface("#8e8068",0.78));
    this.polygon(ctx, [[0,0],[165,75],[165,565],[0,650]], this.surface("#303b50",0.82));
    this.drawFloorGrid(ctx);

    if (this.settings.shadowOn && this.settings.diffuseOn) {
      ctx.save(); ctx.globalAlpha=.28; ctx.fillStyle="#05070b";
      this.ellipse(ctx,352,590,190,34); this.ellipse(ctx,810,603,105,25); this.ellipse(ctx,210,632,100,22);
      ctx.restore();
    }

    // 长凳、展示台和展品
    this.box(ctx, 110,520,215,62,42, "seat", "#456f58");
    this.box(ctx, 330,430,430,115,42, "table", "#343a46");
    this.box(ctx, 375,350,105,92,80, "crate", colorOf(this.objects,5));
    this.box(ctx, 520,374,86,70,68, "blueBox", colorOf(this.objects,6));
    this.vase(ctx, 654,332,72,116, "vase", colorOf(this.objects,7));
    this.box(ctx, 790,525,142,56,35, "pedestal", "#242934");
    this.sphere(ctx, 860,434 + (this.settings.animate ? Math.sin(time*.0012)*5 : 0), 79, "mirror", "mirror");
    this.lamp(ctx);

    // 方向光束与标题角标
    if (this.settings.diffuseOn) {
      const beam=ctx.createLinearGradient(850,0,520,520);
      beam.addColorStop(0,"rgba(255,224,166,.16)"); beam.addColorStop(1,"rgba(255,224,166,0)");
      ctx.fillStyle=beam; ctx.beginPath(); ctx.moveTo(760,0); ctx.lineTo(1040,0); ctx.lineTo(675,560); ctx.lineTo(500,520); ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle="rgba(8,12,20,.60)"; roundRect(ctx,24,22,250,36,9); ctx.fill();
    ctx.fillStyle="#dce6f7"; ctx.font="600 15px Segoe UI, sans-serif";
    ctx.fillText(this.modeName(),42,46);
    ctx.restore();
  }

  drawBackground(ctx) {
    const g=ctx.createLinearGradient(0,0,0,720);
    g.addColorStop(0,"#101827"); g.addColorStop(1,"#070b12");
    ctx.fillStyle=g; ctx.fillRect(0,0,1100,720);
  }

  drawFloorGrid(ctx) {
    ctx.save(); ctx.strokeStyle="rgba(42,34,27,.30)"; ctx.lineWidth=1;
    for(let i=0;i<9;i++) { const x=120+i*102; ctx.beginPath(); ctx.moveTo(550+(x-550)*.68,520); ctx.lineTo(x,720); ctx.stroke(); }
    for(let y=0;y<5;y++) { const yy=535+y*y*8; ctx.beginPath(); ctx.moveTo(0,yy); ctx.lineTo(1100,yy); ctx.stroke(); }
    ctx.restore();
  }

  surface(hex, factor) { return shade(hex, this.settings.ambientOn ? factor : factor*.42); }

  box(ctx,x,y,w,h,d,key,base) {
    const o=this.objects.find(v=>v.key===key), selected=o && o.id===this.selectedId;
    const front=this.lightColor(base,.74), top=this.lightColor(base,1.18), side=this.lightColor(base,.48);
    this.polygon(ctx,[[x,y],[x+w,y],[x+w,y+h],[x,y+h]],front);
    this.polygon(ctx,[[x,y],[x+d,y-d],[x+w+d,y-d],[x+w,y]],top);
    this.polygon(ctx,[[x+w,y],[x+w+d,y-d],[x+w+d,y+h-d],[x+w,y+h]],side);
    if(selected) this.outline(ctx,[[x-3,y-3],[x+w+d+3,y-d-3],[x+w+d+3,y+h-d+3],[x-3,y+h+3]]);
    if(o) this.hitAreas.push({id:o.id,x:x,y:y-d,w:w+d,h:h+d});
    if(this.settings.specularOn) { ctx.fillStyle="rgba(255,255,255,.18)"; ctx.fillRect(x+10,y+8,Math.max(18,w*.18),4); }
  }

  vase(ctx,x,y,w,h,key,base) {
    const o=this.objects.find(v=>v.key===key), selected=o.id===this.selectedId;
    const g=ctx.createLinearGradient(x,0,x+w);
    g.addColorStop(0,this.lightColor(base,.42)); g.addColorStop(.42,this.lightColor(base,1.12)); g.addColorStop(1,this.lightColor(base,.35));
    ctx.fillStyle=g; ctx.beginPath(); ctx.moveTo(x+w*.35,y); ctx.lineTo(x+w*.65,y); ctx.bezierCurveTo(x+w*.55,y+24,x+w*.95,y+38,x+w*.88,y+h*.7); ctx.bezierCurveTo(x+w*.82,y+h,x+w*.18,y+h,x+w*.12,y+h*.7); ctx.bezierCurveTo(x+w*.05,y+38,x+w*.45,y+24,x+w*.35,y); ctx.fill();
    if(this.settings.specularOn) { ctx.strokeStyle="rgba(255,255,255,.55)"; ctx.lineWidth=5; ctx.beginPath(); ctx.moveTo(x+w*.48,y+25); ctx.bezierCurveTo(x+w*.65,y+45,x+w*.58,y+75,x+w*.56,y+92); ctx.stroke(); }
    if(selected) this.outline(ctx,[[x-5,y-5],[x+w+5,y-5],[x+w+5,y+h+5],[x-5,y+h+5]]);
    this.hitAreas.push({id:o.id,x,y,w,h});
  }

  sphere(ctx,cx,cy,r,key,style) {
    const o=this.objects.find(v=>v.key===key), selected=o.id===this.selectedId;
    const g=ctx.createRadialGradient(cx-r*.38,cy-r*.42,r*.05,cx,cy,r);
    if(style==="mirror") { g.addColorStop(0,"#f8dcaa"); g.addColorStop(.18,"#7ca8d3"); g.addColorStop(.5,"#263d59"); g.addColorStop(.76,"#b06546"); g.addColorStop(1,"#101826"); }
    ctx.fillStyle=g; ctx.beginPath(); ctx.arc(cx,cy,r,0,Math.PI*2); ctx.fill();
    if(this.settings.specularOn) { ctx.fillStyle="rgba(255,255,255,.78)"; this.ellipse(ctx,cx-r*.36,cy-r*.40,r*.14,r*.08); }
    if(selected) { ctx.strokeStyle="#6be3c3"; ctx.lineWidth=6; ctx.beginPath(); ctx.arc(cx,cy,r+5,0,Math.PI*2); ctx.stroke(); }
    this.hitAreas.push({id:o.id,x:cx-r,y:cy-r,w:r*2,h:r*2});
  }

  lamp(ctx) {
    ctx.fillStyle="#171c25"; ctx.fillRect(950,250,13,322); ctx.fillRect(913,560,88,18);
    const intensity=Math.min(1.6,this.settings.pointIntensity);
    const glow=ctx.createRadialGradient(956,221,8,956,221,92);
    glow.addColorStop(0,`rgba(255,235,190,${.75*intensity})`); glow.addColorStop(.25,`rgba(255,133,74,${.35*intensity})`); glow.addColorStop(1,"rgba(255,96,46,0)");
    ctx.fillStyle=glow; ctx.beginPath(); ctx.arc(956,221,92,0,Math.PI*2); ctx.fill();
    ctx.fillStyle="#ee7048"; ctx.beginPath(); ctx.arc(956,221,28,0,Math.PI*2); ctx.fill();
    if(this.settings.specularOn) { ctx.fillStyle="#fff3c8"; ctx.beginPath(); ctx.arc(947,212,8,0,Math.PI*2); ctx.fill(); }
  }

  lightColor(base,factor) {
    if(this.settings.specularOn && !this.settings.ambientOn && !this.settings.diffuseOn) return "#121925";
    let f=factor;
    if(!this.settings.diffuseOn) f=this.settings.ambientOn ? .72 : .18;
    if(!this.settings.ambientOn && this.settings.diffuseOn) f*=.72;
    return shade(base,f);
  }

  polygon(ctx,points,fill) { ctx.fillStyle=fill; ctx.beginPath(); ctx.moveTo(...points[0]); for(const p of points.slice(1)) ctx.lineTo(...p); ctx.closePath(); ctx.fill(); }
  ellipse(ctx,x,y,rx,ry) { ctx.beginPath(); ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2); ctx.fill(); }
  outline(ctx,points) { ctx.save(); ctx.strokeStyle="#62e0bf"; ctx.lineWidth=5; ctx.shadowColor="#62e0bf"; ctx.shadowBlur=12; ctx.beginPath(); ctx.moveTo(...points[0]); for(const p of points.slice(1)) ctx.lineTo(...p); ctx.closePath(); ctx.stroke(); ctx.restore(); }
  modeName() { if(this.settings.ambientOn&&!this.settings.diffuseOn&&!this.settings.specularOn)return"环境光 Ambient"; if(!this.settings.ambientOn&&this.settings.diffuseOn&&!this.settings.specularOn)return"漫反射 Diffuse"; if(!this.settings.ambientOn&&!this.settings.diffuseOn&&this.settings.specularOn)return"镜面反射 Specular"; return"Phong 三分量全开"; }

  pick(clientX,clientY) {
    const rect=this.canvas.getBoundingClientRect(), x=(clientX-rect.left)/rect.width*1100, y=(clientY-rect.top)/rect.height*720;
    const hit=[...this.hitAreas].reverse().find(a=>x>=a.x&&x<=a.x+a.w&&y>=a.y&&y<=a.y+a.h);
    if(hit) this.selectedId=hit.id;
    return this.selectedObject;
  }
}

function item(id,key,name,diffuse,ambient,specularStrength,shininess){return{id,key,name,material:{diffuse,specular:[1,1,1],ambient,specularStrength,shininess}};}
function colorOf(objects,id){const c=objects.find(o=>o.id===id).material.diffuse;return`rgb(${c.map(v=>Math.round(v*255)).join(",")})`;}
function shade(color,f){let r,g,b;if(color.startsWith("#")){const n=parseInt(color.slice(1),16);r=n>>16;g=n>>8&255;b=n&255;}else{[r,g,b]=color.match(/\d+/g).map(Number);}return`rgb(${Math.min(255,Math.round(r*f))},${Math.min(255,Math.round(g*f))},${Math.min(255,Math.round(b*f))})`;}
function roundRect(ctx,x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
