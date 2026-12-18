export default async function init(THREE,DATA,jacket,entrySound,resume){
 const breathe=p=>new Promise(resolve=>{
   document.getElementById('stageWait')?.style.setProperty('--progress',p+'%');
   requestAnimationFrame(()=>setTimeout(resolve,0))
 });
let refresh=true;
async function createOffice(THREE,data,canvas){
  'use strict';
  const smallDevice=matchMedia("(pointer:coarse)").matches;const T=THREE, pi=Math.PI, scene=new T.Scene(), nodes=Object.create(null);
  const renderer=new T.WebGLRenderer({canvas,antialias:!smallDevice||devicePixelRatio<2,alpha:false,powerPreference:'high-performance'});
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  scene.background=new T.Color('#31242a');
  let seed=549182;
  const random=()=>((seed=seed*16807%2147483647)/2147483647);
  const image=(w,h)=>{
    const el=document.createElement('canvas'); el.width=w; el.height=h;
    return el.getContext('2d');
  };
  const stamp=(ctx,repeat=true)=>{
    const t=new T.CanvasTexture(ctx.canvas);
    t.colorSpace=T.SRGBColorSpace;
    if(repeat)t.wrapS=t.wrapT=T.RepeatWrapping;
    t.anisotropy=Math.min(smallDevice?4:8,renderer.capabilities.getMaxAnisotropy());
    return t;
  };
  // Tiled multi-scale grain. All furniture uses local coordinates so surfaces
  // keep their texture while moving and adjacent planks cut different slices.
  function grain(wood){
    const w=wood?1024:smallDevice?256:512, h=w, ctx=image(w,h), pixels=ctx.createImageData(w,h);
    const table=Float32Array.from({length:65536},()=>random()-.5);
    const noise=(a,b,n,m)=>{
      const x=a*n,y=b*m,i=Math.floor(x),j=Math.floor(y);
      const u=x-i,v=y-j,s=u*u*(3-2*u),t=v*v*(3-2*v);
      const l=i&(n-1),r=(i+1)&(n-1),top=(j&(m-1))*256,down=((j+1)&(m-1))*256;
      return (1-t)*((1-s)*table[top+l]+s*table[top+r])+t*((1-s)*table[down+l]+s*table[down+r]);
    };
    for(let j=0;j<h;j++)for(let i=0;i<w;i++){
      const x=i/w,y=j/h;
      let a;
      if(wood){
        const warp=noise(x,y,2,4),y1=y+.033*warp+.012*noise(x,y,4,8)+.004*noise(x,y,8,16)+.0012*noise(x,y,16,64);
        const ring=y1*21+noise(x,y1,2,16)*.58+.7*noise(x,y1,4,8);
        const late=Math.pow(.5+.5*Math.cos(ring*2*pi),8),grain=noise(x,y1,32,256);
        const pores=Math.max(0,grain+.34*noise(x,y1,64,256)-.20);
        a=232+30*noise(x,y1,4,16)+23*noise(x,y1,8,128)+19*noise(x,y1,16,256)
          +9*grain+12*(random()-.5)-16*late-103*pores-8*Math.pow(.5+.5*Math.cos(ring*7*pi+grain),5);
      }else{
        a=241+11*noise(x,y,8,8)+8*noise(x,y,32,32)+11*noise(x,y,128,128)+18*(random()-.5);
      }
      const p=(j*w+i)*4;
      pixels.data[p]=pixels.data[p+1]=pixels.data[p+2]=a;pixels.data[p+3]=255;
    }
    ctx.putImageData(pixels,0,0);
    return stamp(ctx);
  }
  const fleckMap=grain(false);
  const scan=(url)=>{
    const tx=new T.TextureLoader().load(url);
    tx.wrapS=tx.wrapT=T.RepeatWrapping;
    tx.anisotropy=Math.min(smallDevice?4:8,renderer.capabilities.getMaxAnisotropy());
    return tx;
  }
  const woodMap=scan('assets/d68da31655bf47024af8.jpg'),woodGL=scan('assets/c42541f1bda0a14b39f1.jpg'),woodGloss=scan('assets/47ea12dbf649109b02ea.jpg');
  const atlas=image(2048,2048), glyphs=new Map();
  const glyph=(str)=>{
    if(glyphs.has(str))return glyphs.get(str);
    const col=glyphs.size%8,row=Math.floor(glyphs.size/8);
    const ox=col*256,oy=row*96;
    atlas.save();
    atlas.font='bold 72px StageSong,StageInput';
    atlas.fillStyle='#fff';
    const b=atlas.measureText(str);
    atlas.translate(ox+128,oy+48);
    atlas.scale(244/Math.max(1,b.width),86/Math.max(1,b.actualBoundingBoxAscent+b.actualBoundingBoxDescent));
    atlas.fillText(str,-b.width*.5,(b.actualBoundingBoxAscent-b.actualBoundingBoxDescent)*.5);
    atlas.restore();
    glyphs.set(str,[ox,oy]); return [ox,oy];
  };
  const night={value:0}, day={value:1}, lampValue={value:1}, wallValue={value:1};
  function paintedSurface(code){
    return new T.ShaderMaterial({
      uniforms:{day,lampValue,wallValue,night},
      vertexShader:`
        varying vec3 wPos;
        void main(){
          vec4 p=modelMatrix*vec4(position,1.);
          wPos=p.xyz;
          gl_Position=projectionMatrix*viewMatrix*p;
        }`,
      fragmentShader:`
        uniform float night, day, lampValue, wallValue, surface, appear, share, memoryShade; uniform sampler2D roomView;
        varying vec3 wPos;
        void main(){
          vec3 col;
          ${code}
          gl_FragColor=vec4(pow(max(col,vec3(0.)),vec3(2.2)),1.);
          #include <colorspace_fragment>
        }`
    });
  }
  const sky=paintedSurface(`    // Angular rather than screen-space light keeps the sun at infinity.
    vec3 sight = normalize(wPos - cameraPosition);
    vec2 harbour = vec2(atan(sight.x,sight.y),asin(clamp(sight.z,-1.,1.))) * 10.84;
    float a = harbour.x;
    float h = harbour.y;
    vec2 diskUV = harbour - vec2(1.47,.81);
    float rSun = length(diskUV);
    float glow = exp(-rSun*.72);
    float rim = exp(-rSun*2.55);
    float aaSky = clamp(fwidth(h),.001,.04);
    float dusk = smoothstep(-.32,2.92,h);
    col = mix(vec3(1.,.644,.329),vec3(.858,.504,.387),dusk);
    col = mix(col,vec3(.376,.431,.549),smoothstep(1.47,5.4,h));
    col = mix(col,vec3(.169,.245,.367),smoothstep(6.,11.,h));
    col += vec3(.218,.259,.133)*exp(-max(h,.03)*.44)*exp(-abs(diskUV.x)*.48);
    col += glow*vec3(.256,.181,.186);
    // Stratified high clouds. Each octave samples a different stretch.
    vec2 field = vec2(a*.46+.58,h*1.42+4.01);
    field.y += .10*sin(a*1.35)+.17*cos(3.33*h+.61*a);
    float air = 0., persistence=.526;
    for(int oct=0;oct<5;oct++){
      vec2 i=floor(field), f=fract(field);f=f*f*(3.-2.*f);
      vec4 q=fract((dot(i,vec2(1.,79.))+vec4(0.,1.,79.,80.))*.1031);
      q*=q+33.33; q*=q+q; q=fract(q);
      air+=mix(mix(q.x,q.y,f.x),mix(q.z,q.w,f.x),f.y)*persistence;
      persistence*=.50;
      field=mat2(1.93,.37,-.31,2.17)*field+vec2(18.42,8.23);
    }
    float cirrus = smoothstep(.33,.77,air);
    vec3 bank = mix(vec3(.942,.431,.213),vec3(.408,.281,.372),smoothstep(.27,4.4,h));
    bank += vec3(.402,.329,.137)*glow;
    col=mix(col,bank,cirrus*.69*smoothstep(-.15,.96,h));
    col+=vec3(.117,.087,.046)*max(0.,1.-abs(air-.52)*13.)*smoothstep(.19,1.,h);
    col+=vec3(.124,.235,.363)*rim + vec3(.227,.184,.31)*exp(-rSun*5.2);
    float sunEdge = smoothstep(.139-aaSky,.146+aaSky,rSun);
    col=mix(vec3(1.07,1.07,1.002),col,sunEdge);
    // Two mountain folds on the opposite side of the harbour.
    for(int layer=0;layer<2;layer++){
      float t=float(layer), s=a+8.12*t;
      float crest=.28+.216*sin(.76*s+2.68)+.080*sin(2.22*s+4.29)+.048*cos(5.48*s)+.025*sin(9.72*s)+.009*sin(39.7*s+.2)+.004*sin(91.*s)-.20*t;
      float behind=1.-smoothstep(crest-aaSky,crest+aaSky,h);
      vec3 hill=mix(vec3(.74,.416,.355),vec3(.545,.33,.355),t);
      col=mix(col,hill+vec3(.365,.206,.083)*glow,behind*(.57+t*.13));
    }
    // Dense blocks of distant housing, diffused in the horizon haze.
    if(h<1.12){
      for(int layer=0;layer<3;layer++){
        float t=float(layer);
        vec2 xy = vec2(a,h)*vec2(5.12,19.)/(1.+.31*t)+vec2(t*5.81,1.25*t);
        float building=floor(xy.x);
        float freq=fract((building+t*173.)*.1031);
        freq*=freq+33.33;freq=fract(freq*(freq+freq));
        float localX=fract(xy.x);
        float typ=fract(freq*309.);
        float crown=-.06-.185*t+pow(freq,3.)*(.60+.24*cos(building*1.47))*.85;
        crown+=step(.37,typ)*.063*step(abs(localX-.462),.26);
        crown+=step(.73,typ)*.049*step(abs(localX-.57),.115);
        crown+=step(.64,freq)*.154*step(abs(localX-.66),.021);
        crown-=step(.913,localX)*.18;
        
        crown-=step(.76,localX)*(.023+.073*typ);
        float roofLine=1.-smoothstep(crown-aaSky,crown+aaSky,h);
        vec2 panes=xy*vec2(3.+floor(4.*typ),1.02+.44*typ);
        float randPane=fract(dot(floor(panes),vec2(2.1763,8.8459)));
        float tiny=step(.35,fract(panes.x))*step(.43,fract(panes.y));
        float trim=step(.847,localX)+step(localX,.054);
        
        vec3 flatColor = mix(vec3(.749,.427,.321),vec3(.261,.204,.248),t*.46);
        flatColor+=vec3(.252,.136,.058)*glow;
        flatColor+=.095*freq-.059*step(.76,localX)-.017*trim;
        flatColor+=tiny*(randPane>.93?vec3(.12,.061,.021):-vec3(.021+.065*randPane));
        flatColor +=.027*step(.22,typ)*step(.875,fract(panes.y));
        
        col=mix(col,flatColor,roofLine*(.8+.05*t));
      }
    }
    col*=.91+.09*day;
    float haze=clamp(dot(col,vec3(.38,.49,.13)),0.,1.);
    col=mix(col,vec3(.018,.04,.102)+vec3(.095,.17,.25)*haze,night);
`);
  const mirror=paintedSurface(`
    vec2 uv=vec2((wPos.x+2.185)/.80+.5,wPos.z-1.04);
    vec2 rayUV=vec2(1.-uv.x,uv.y);
    vec3 r=texture2D(roomView,rayUV).rgb*.52;
    vec2 px=vec2(1.0)/vec2(textureSize(roomView,0));
    r+=.12*(texture2D(roomView,rayUV+px).rgb+texture2D(roomView,rayUV-px).rgb+texture2D(roomView,rayUV+vec2(-px.x,px.y)).rgb+texture2D(roomView,rayUV+vec2(px.x,-px.y)).rgb);
    vec3 reflection=pow(max(r,vec3(0.)),vec3(.45455));
    vec3 cool=mix(vec3(.35,.32,.38),vec3(.74,.72,.73),uv.y);
    vec3 warm=mix(vec3(.47,.27,.19),vec3(1.,.83,.62),uv.y);
    float bright=surface*.89+.09;
    col=mix(reflection,mix(cool,warm,bright),.36-.19*surface);
    float d=length(uv-.50);
    float shade=1.-smoothstep(.32,.68,d)*.215;
    float line=1.-smoothstep(.32,.44,abs(fract(uv.y*8.25+.99*uv.x-.145*share)-.5));
    float gap=smoothstep(.055,.086,abs(fract(uv.x*2.15+.034*uv.y+.10)-.5));
    float sun=.58+.42*smoothstep(-.1,.6,uv.x-uv.y*.23);
    col+=sun*(.13+.87*surface)*day*(line*gap*vec3(.164,.098,.042)+vec3(.055,.016,.0));
    col+=vec3(.18,.116,.05)*appear*pow(max(0.,1.-length(uv-vec2(.8-.18*share,.78))),2.6);
    col+=vec3(.043,.036,.022)*max(0.,1.-abs(uv.x+uv.y*.39-.55)*7.);
    col*=shade;
    col+=wallValue*vec3(.28,.136,.036)*exp(-length((wPos.xz-vec2(-2.185,1.94))*vec2(7.,5.)));
    col*=.94+.06*day;
    vec2 beam=(uv-vec2(.5,.62))*vec2(1.24,1.);
    col+=night*vec3(.44,.343,.207)*(1.-smoothstep(.04,.87,length(beam)));
    col=mix(col,vec3(.033,.023,.026)+.06*col,memoryShade);

  `);
  const flat=(a={})=>new T.MeshBasicMaterial({vertexColors:true,...a});
  const lit=(shine,spec,a={})=>new T.MeshStandardMaterial({vertexColors:true,roughness:({48:.285,36:.39,21:.55,7:.81,70:.218,72:.18})[shine]||.48,metalness:shine===48?.62:0,...a});
  /* Hangers and Long Sleeve Shirt by dudecon, CC BY 4.0. Refitted and tailored for the stage. */
  const cottonShell=new T.TextureLoader().load('assets/9b79709806511b62567f.jpg');
  cottonShell.wrapS=cottonShell.wrapT=T.RepeatWrapping;
  const materials={
    jacket:lit(7,0x181b21,{side:T.DoubleSide,normalMap:cottonShell,normalScale:new T.Vector2(.26,.26),roughness:.88}),
    amberGlass:lit(48,0x583d2f,{metalness:.18,roughness:.15}),plain:lit(21,0x171616),
    timber:lit(36,0x281e18,{map:woodMap,normalMap:woodGL,normalScale:new T.Vector2(.38,.38),roughnessMap:woodGloss,roughness:.63}),
    textured:lit(7,0x101012,{map:fleckMap}),
    metal:lit(48,0x9c8b6d),
    smoke:lit(72,0x7d7268,{opacity:.62,transparent:true,depthWrite:false}),
    lettering:flat({map:stamp(atlas,false),alphaTest:.35,polygonOffset:true,polygonOffsetFactor:-.5,polygonOffsetUnits:-1}),
    city:flat(),sky,mirror,
    deskBulb:lit(24,0x555555),wallBulb:lit(24,0x555555),
    greenGlass:lit(70,0xaaa68d)
  };

  // Light transport baked in object-space charts. Specular view directions
  // still follow the player. Moving props use the free-field approximation.
  const indirect = new T.TextureLoader().load("assets/3cfcc652efd3aed2ccbc.png");
  indirect.flipY=false;
  indirect.generateMipmaps=false;
  indirect.magFilter=indirect.minFilter=T.LinearFilter;
  const common='varying vec2 vBake; varying vec3 vOffice;\n';
  for(const [family,mat] of Object.entries(materials)){
    if(!mat.isMeshStandardMaterial) continue;
    mat.onBeforeCompile=sh=>{
      sh.uniforms.uIrradiance={value:indirect};
      sh.uniforms.uNight=night;sh.uniforms.uWindows=day;sh.uniforms.uWork=lampValue;sh.uniforms.uWall=wallValue;
      sh.uniforms.uFinish={value:({timber:1,metal:2,greenGlass:3,smoke:4,textured:5,amberGlass:6})[family]||0};
      sh.vertexShader=common+'attribute vec2 uvBake;\n'+sh.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nvBake=uvBake;vOffice=(modelMatrix*vec4(position,1.)).xyz;');
      if(family==='timber'){
        sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>',`
            vec3 oakScan=texture2D(map,vMapUv).rgb;
            float value=dot(oakScan,vec3(1.38,2.64,.72));
            float sat=.856+.93*(value-.972);
            diffuseColor.rgb*=max(.36,min(1.57,sat))*vec3(1.028,1.,.975);
        `);
      }
      sh.fragmentShader=common+'uniform sampler2D uIrradiance; uniform float uNight,uFinish,uWindows,uWall,uWork;\n'+sh.fragmentShader.replace('#include <opaque_fragment>',`
        vec3 normW=inverseTransformDirection(normal,viewMatrix);
        vec3 eyeW=normalize(cameraPosition-vOffice);
        vec3 reflW=reflect(-eyeW,normW);
        float glazing=1.0-saturate(dot(eyeW,normW));
        float grazing=glazing*glazing*glazing*glazing;
        vec3 wash=texture2D(uIrradiance,vBake).rgb;
        if(vBake.x<0.) {
          wash=vec3(.78,.14+.15*max(0.,normW.y),.8*max(0.,dot(normW,normalize(vec3(-.8,-4.4,3.69)-vOffice))));
        }
        float contact=saturate(wash.r*1.025);
        float access=contact*contact;
        float skyFlux=(.31*wash.g+.69*wash.g*wash.g)*uWindows;
        vec3 gi=vec3(.114,.157,.194)*access+wash.b*vec3(.345,.330,.314);
        gi+=vec3(2.02,1.11,.487)*skyFlux;
        gi+=vec3(.059,.031,.018)*contact*(1.-.68*normW.z);
        gi*=.72+.28*uWindows;
        outgoingLight*=.13+.87*contact;
        outgoingLight+=gi*diffuseColor.rgb*(1.-.64*metalnessFactor);
        if(uFinish!=5.){
          float sheen=(uFinish==1.) ? .53 : (uFinish==2.)?2.6:(uFinish==3.||uFinish==4.)?1.9:.26;
          float backD=max(.001,reflW.y);
          vec2 backUV=(vOffice.xz-vOffice.y*reflW.xz/backD-vec2(.52,1.89))/vec2(1.21,.95);
          vec2 sideUV=(vOffice.yz+(3.-vOffice.x)*reflW.yz/max(.001,reflW.x)-vec2(-1.85,1.9))/vec2(1.56,1.0);
          float smear=(.15+roughnessFactor*.79);
          float backMask=(1.-smoothstep(1.-smear,1.+smear,max(abs(backUV.x),abs(backUV.y))))*smoothstep(.025,.16,reflW.y);
          float sideMask=(1.-smoothstep(1.-smear,1.+smear,max(abs(sideUV.x),abs(sideUV.y))))*smoothstep(.025,.16,reflW.x);
          float slats=.865+.135*cos(clamp(backUV.y,-1.8,1.8)*73.);
          vec3 amber=vec3(1.,.505,.199);
          vec3 gloss=(uWindows*(backMask*slats+sideMask*.66))*amber*(.093+.38*grazing);
          float specStrip=dot(reflW,normalize(vec3(-.82,-4.4,3.69)-vOffice));
          gloss+=vec3(.91,.855,.79)*(.037+.21*grazing)*smoothstep(.77,.97,specStrip);
          gloss+=vec3(.08,.096,.122)*(.23+.46*grazing)*smoothstep(-.1,.5,reflW.z);
          gloss+=vec3(.91,.442,.16)*.18*uWork*smoothstep(.968,.999,dot(reflW,normalize(vec3(2.109,-1.685,1.062)-vOffice)))/(1.+distance(vOffice,vec3(2.109,-1.685,1.062)));
          if(uFinish==2.)gloss*=.56+diffuseColor.rgb;
          if(uFinish==1.){
            float grain=texture2D_grain;
            gloss*=(.17+.71*grain)*(.5+smoothstep(.15,.8,grain));
          }
          if(uFinish==3.)outgoingLight+=vec3(.16,.269,.041)*uWork*(.35+.8*glazing);
          outgoingLight+=gloss*sheen*(.16+.84*access);
          if(uFinish==3.){
            vec2 rel=vOffice.xy-vec2(2.109,-1.685);
            float xx=dot(rel,vec2(.974,.228));
            float curve=clamp((vOffice.z-1.1)/.067,0.,1.);
            float edge=1.-smoothstep(.085,.116,abs(xx));
            float transmit=(1.-.9*curve*curve)*(.34+.66*edge)*smoothstep(1.086,1.113,vOffice.z);
            vec3 jade=mix(vec3(.002,.037,.016),vec3(.011,.081,.022),curve);
            float stripe=smoothstep(.96,.995,dot(reflW,normalize(vec3(-.08,-.86,.49))));
            float strip2=1.-smoothstep(.018,.078,abs(reflW.z-.36));
            outgoingLight=jade+.18*gloss+uWork*(vec3(.039,.44,.031)*transmit+vec3(.004,.068,.013)*edge)+.19*stripe+vec3(.31,.25,.163)*strip2*edge;
          }
          if(uFinish==6.){
            float edgeLux=pow(max(0.,dot(reflW,normalize(vec3(-.53,-.69,.49)))),18.);
            vec3 trim=vec3(.31,.198,.11)*smoothstep(.82,.997,abs(dot(reflW,normalize(vec3(.43,.85,.31)))));
            outgoingLight=diffuseColor.rgb*vec3(.52,.28,.11)+.164*outgoingLight+.8*gloss+trim+vec3(.614,.541,.488)*edgeLux;
          }
        }
        // Gentle photographic highlight shoulder for the lamp and sun.
        if(uFinish==1.&&vOffice.z<.01&&normW.z>.5)outgoingLight*=.74+.28*wash.b;
        outgoingLight*=mix(.6,1.,smoothstep(0.,.74,contact));
        // Feathered light on the mirror surround, in room coordinates.
        if(uNight>0.){
          outgoingLight*=mix(vec3(1.),vec3(.55,.64,.8),uNight);
          vec3 offset=(vOffice-vec3(-2.185,-1.25,1.565))*vec3(1.41,2.5,1.13);
          float pool=1.-smoothstep(.015,1.04,dot(offset,offset));
          outgoingLight+=uNight*pool*vec3(1.,.676,.322)*(.084+diffuseColor.rgb*1.28);
        }
        vec3 brightTail=max(outgoingLight-.51,0.);
        outgoingLight=min(outgoingLight,vec3(.51))+.49*brightTail/(brightTail+.49);
        #include <opaque_fragment>
      `.replace('texture2D_grain',family==='timber'?'oakScan.r*1.75':'0.'));
    };
    mat.customProgramCacheKey=()=>family==='timber'?'grain':'bake';
  }


  const wood=new Set(['walnut','oak','mahogany','teak','rail','blind','floor']);
  function family(item,branch){
    const m=item.m;
    if(item.t==='l')return 'lettering';
    if(['玻璃药瓶','药瓶厚底','瓶肩','瓶颈圆角','瓶颈','玻璃螺纹'].includes(item.n))return 'amberGlass';
    if(m==='sky'||m==='mirror'||m==='greenGlass'||m==='smoke')return m;
    if(m==='sun'||m==='neon'||branch===2)return 'city';
    if(m==='bulb')return branch===7?'wallBulb':'deskBulb';
    if(m==='brass'||m==='steel')return 'metal';
    if(wood.has(m))return 'timber';
    if(m==='plaster'||m==='jade'||m==='paper'||m==='kraft')return 'textured';
    return 'plain';
  }

  // Six inset faces with a one-segment rounded bevel. Shared, indexed
  // templates avoid repeated allocations for the thousands of thin boards.
  const cube=new T.BoxGeometry(1,1,1), rounded=new T.BoxGeometry(1,1,1,3,3,3),fine=new T.BoxGeometry(1,1,1,5,5,5);
  const sphere=new T.SphereGeometry(1,smallDevice?14:18,smallDevice?9:12), sheet=new T.PlaneGeometry(1,1);
  const C=new Map();
  function geometry(item,f){
    const d=item.d;
    if(item.t==='cloth'){
      let g=new T.BufferGeometry();
      g.setAttribute('position',new T.Float32BufferAttribute(item.verts,3));g.setAttribute('uv',new T.Float32BufferAttribute(new Float32Array(item.verts.length/3*2),2));
      g.setIndex(item.faces);g.computeVertexNormals();return g;
    }
    if(item.t==='l')return sheet;
    if(item.t==='s')return sphere;
    if(item.t==='b')return d[3]>.0006&&Math.min(d[0],d[1],d[2])>.003&&f!=='city'?(d[3]>.004&&Math.max(d[0],d[1],d[2])>.1?fine:rounded):cube;
    const key=item.t+'_'+d.join('_');
    if(!C.has(key)){
      C.set(key,item.t==='c'?
        new T.CylinderGeometry(d[3],d[0],d[1],Math.max(d[2],d[0]>.055?56:d[0]>.01?28:10),1,false).rotateX(pi/2):
        new T.TorusGeometry(d[0],d[1],smallDevice?6:8,d[0]>.1?60:d[0]>.02?36:18));
    }
    return C.get(key);
  }
  const v=new T.Vector3(), normal=new T.Vector3(), q=new T.Quaternion(), euler=new T.Euler(0,0,0,'ZYX');
  const xyz=[0,1,2], color=new T.Color(), world=new T.Vector3();
  const floorContacts=[], deskContacts=[];
  const ext=new T.Box3(),aabb=new T.Box3(),worldMat=new T.Matrix4();
  function contact(item,mat,p){
    if(item.t==='l'||item.t==='t')return;
    const d=item.d;
    if(item.t==='c') ext.max.set(Math.max(d[0],d[3]),Math.max(d[0],d[3]),d[1]*.5);
    else ext.max.fromArray(d).multiplyScalar(item.t==='s'?1:.5);
    ext.min.copy(ext.max).negate();
    worldMat.makeRotationFromQuaternion(q).setPosition(...p).premultiply(mat);
    aabb.copy(ext).applyMatrix4(worldMat);
    const lo=aabb.min, hi=aabb.max;
    if(hi.z<.0001||hi.x-lo.x<.006||hi.y-lo.y<.006)return;
    const r=[lo.x,lo.y,hi.x-lo.x,hi.y-lo.y];
    if(lo.z<.11)floorContacts.push(r.concat(Math.max(0,lo.z)));
    else if(lo.z>=.789&&lo.z<.815&&lo.x>1.12&&hi.x<2.39&&lo.y>-2.01&&hi.y<-1.30)
      deskContacts.push(r.concat(lo.z-.79));
  }
  function append(buf,item,f,branch,mat,local){
    const d=item.d, geo=geometry(item,f), attr=geo.attributes;
    const P=attr.position,N=attr.normal,U=attr.uv,start=buf.p.length/3;
    const p=local?[0,0,0]:item.p;
    q.setFromEuler(euler.set(...(local?[0,0,0]:item.r),'ZYX'));
    if(branch>2&&branch!==7&&branch<9)contact(item,mat,p);
    const label=item.t==='l'?glyph(item.n):null;
    const grain=f==='timber'||f==='textured',b=geo===rounded||geo===fine?Math.min(d[3],Math.min(d[0],d[1],d[2])*.48):0;
    const shiftU=random(), shiftV=random(), grainAxes=grain?xyz.slice().sort((a,b)=>d[b]-d[a]):null;
    color.set(data.mats[item.m]||item.m);
    if(grain)color.multiplyScalar(f==='timber'?(item.m==='floor'?.99+.26*random():1.12+.11*random()):1.12);
    for(let i=0;i<P.count;i++){
      v.fromBufferAttribute(P,i); normal.fromBufferAttribute(N,i);
      let u=U.getX(i),t=U.getY(i),lu=-1,lv=-1;
      if(item.t==='b'){
        const face=Math.abs(normal.x)>.5?0:Math.abs(normal.y)>.5?1:2;
        const chart=4*(2*face+(normal.getComponent(face)<0?1:0));
        if(b){
          const x=v.x,y=v.y,z=v.z;
          if(geo===fine)normal.set(Math.sign(x)*Math.max(0,Math.abs(x)-.10001),Math.sign(y)*Math.max(0,Math.abs(y)-.10001),Math.sign(z)*Math.max(0,Math.abs(z)-.10001)).normalize();else
          normal.set(Math.abs(x)>.45?Math.sign(x):0,Math.abs(y)>.45?Math.sign(y):0,
                     Math.abs(z)>.45?Math.sign(z):0).normalize();
          v.set(Math.sign(x)*(.5*d[0]-b)+b*normal.x,Math.sign(y)*(.5*d[1]-b)+b*normal.y,
                Math.sign(z)*(.5*d[2]-b)+b*normal.z);
        }else{v.x*=d[0];v.y*=d[1];v.z*=d[2];}
        const lm=item.lm;
        if(lm&&lm[chart+2]){
          const s=(face+1)%3,g=(face+2)%3;
          lu=(lm[chart]+(v.getComponent(s)/d[s]+.5)*lm[chart+2])/data.lightSize[0];
          lv=(lm[chart+1]+(v.getComponent(g)/d[g]+.5)*lm[chart+3])/data.lightSize[1];
        }
        if(grain){
          const a=grainAxes[0]===face?grainAxes[1]:grainAxes[0];
          u=shiftU+v.getComponent(a)/(f==='timber'?.89:.72);
          t=shiftV+v.getComponent(3-face-a)/(f==='timber'?.67:.72);
        }
      }else if(item.t==='s'){
        v.x*=d[0];v.y*=d[1];v.z*=d[2];
        normal.set(normal.x/d[0],normal.y/d[1],normal.z/d[2]).normalize();
      }else if(label){
        v.x*=d[0];v.y*=d[1];
        u=(label[0]+u*256)/2048;t=1-(label[1]+(1-t)*96)/2048;
      }
      v.applyQuaternion(q);v.x+=p[0];v.y+=p[1];v.z+=p[2];
      normal.applyQuaternion(q);
      buf.p.push(v.x,v.y,v.z);buf.n.push(normal.x,normal.y,normal.z);buf.uv.push(u,t);buf.lm.push(lu,lv);
      world.copy(v).applyMatrix4(mat);
      const occl=1;
      buf.c.push(color.r*occl,color.g*occl,color.b*occl);
    }
    const idx=geo.index.array;
    for(let j=0;j<idx.length;j++)buf.i.push(start+idx[j]);
  }
  function record(parent,item,branch){
    const g=new T.Group();
    g.name=item.n;g.userData.n=item.n;nodes[item.n]=g;
    g.position.set(...item.p);g.rotation.set(...item.r,'ZYX');
    parent.add(g);g.updateMatrixWorld();
    const bins=new Map(),isSlat=item.t!=='g';
    for(const child of (isSlat?[item]:item.children)){
      if(!isSlat&&(child.t==='g'||/^Slat\d+$/.test(child.n))){record(g,child,branch);continue;}
      if(child.n==='祖母绿弧罩'||child.n==='灯罩侧壁')continue;
      const f=family(child,branch),ceiling=child.m==='plaster'&&child.p[2]>4;
      const key=ceiling?'ceiling':f;
      if(!bins.has(key))bins.set(key,{p:[],n:[],uv:[],lm:[],i:[],c:[],f,name:child.n,ceiling});
      append(bins.get(key),child,f,branch,g.matrixWorld,isSlat);
    }
    for(const bin of bins.values()){
      const geo=new T.BufferGeometry();
      for(const [id,arr,n] of [['position',bin.p,3],['normal',bin.n,3],['uv',bin.uv,2],['uvBake',bin.lm,2],['color',bin.c,3]])
        geo.setAttribute(id,new T.Float32BufferAttribute(arr,n));
      geo.setIndex(bin.i);geo.computeBoundingSphere();
      const mesh=new T.Mesh(geo,materials[bin.f]);
      mesh.name=bin.name; mesh.userData.n=bin.name;
      mesh.castShadow=branch!==2&&branch<8&&!['sky','smoke','lettering','city'].includes(bin.f)&&
        !/^FanBlade|^FanRotor/.test(item.n);
      mesh.receiveShadow=branch!==2&&branch<9;
      g.add(mesh);
    }
  }
  let lastYield=performance.now();
  for(let i=0;i<data.root.length;i++){
    record(scene,data.root[i],i+1);
    if(performance.now()-lastYield>36){
      await breathe(89+4*(i+1)/data.root.length);
      lastYield=performance.now()
    }
  }
  // Bind the static spines and folders by shelf and finish. Picking and the
  // shadow pass keep using the same triangles, and moving pieces stay separate.
  const batchable=/^(牛皮纸卷宗|硬皮本|档案柜·上排 · |柜内·旧账簿 · |内刊 · |窗边柜·账册 · |窗口·卷宗 · |边柜·卷宗 · |待装订材料 · |Dossier |资料夹 · )\d*$/;
  function batchShelves(parent){
    const bins=new Map(),volume=[];
    for(const ch of parent.children){
      if(!ch.isGroup)continue;
      if(!batchable.test(ch.name)||ch.children.some(o=>!o.isMesh||o.material.transparent||!o.geometry.index||o.geometry.groups.length)){
        batchShelves(ch);continue;
      }
      ch.updateMatrix();volume.push(ch);
      const cell=Math.floor(ch.position.x/1.35)+'/'+Math.floor(ch.position.y/1.25);
      for(const o of ch.children){
        const key=[o.material.id,o.castShadow,o.receiveShadow,cell].join(':');
        if(!bins.has(key))bins.set(key,[]);
        bins.get(key).push(o)
      }
    }
    if(volume.length<2)return;
    const move=new T.Matrix4(),v=new T.Vector3();
    for(const meshes of bins.values()){
      let nv=0,ni=0;
      for(const ob of meshes){nv+=ob.geometry.attributes.position.count;ni+=ob.geometry.index.count}
      const first=meshes[0],g=new T.BufferGeometry(),idx=nv>=65535?new Uint32Array(ni):new Uint16Array(ni);
      for(const [k,attr] of Object.entries(first.geometry.attributes))
        g.setAttribute(k,new T.BufferAttribute(new Float32Array(nv*attr.itemSize),attr.itemSize));
      let at=0,it=0;
      for(const ob of meshes){
        const src=ob.geometry;
        ob.updateMatrix();move.multiplyMatrices(ob.parent.matrix,ob.matrix);
        for(const [k,attr] of Object.entries(src.attributes)){
          const a=g.attributes[k].array;
          if(k==='position'||k==='normal'){
            for(let i=0;i<attr.count;i++){
              v.fromBufferAttribute(attr,i);
              if(k==='position')v.applyMatrix4(move);else v.transformDirection(move);
              v.toArray(a,(at+i)*3);
            }
          }else a.set(attr.array,at*attr.itemSize)
        }
        for(let j=0;j<src.index.count;j++)idx[it++]=src.index.array[j]+at;
        at+=src.attributes.position.count;
      }
      g.setIndex(new T.BufferAttribute(idx,1));g.computeBoundingBox();g.computeBoundingSphere();
      const mesh=new T.Mesh(g,first.material);mesh.name='Shelved papers';
      mesh.castShadow=first.castShadow;mesh.receiveShadow=first.receiveShadow;
      parent.add(mesh);
    }
    for(const ch of volume){parent.remove(ch);if(nodes[ch.name]===ch)delete nodes[ch.name]}
  }
  batchShelves(scene);
  await breathe(94);

  {
    const root=scene.getObjectByName('挂在门后的外套');
    const bin=new Uint8Array(jacket);
    const n=new Uint32Array(bin.buffer,0,1)[0],xyz=new Int16Array(bin.buffer,8,n*3),c=new Uint8Array(bin.buffer,8+6*n,n*4);
    const idx=new Uint16Array(bin.buffer,8+10*n),pos=new Float32Array(n*3),rgb=new Float32Array(n*3),tex=new Float32Array(n*2);
    const linear=new T.Color(),fabric=[],buttons=[];
    for(let k=0;k<n;k++){
      const x=pos[k*3]=xyz[k*3]/32000,y=pos[k*3+1]=xyz[k*3+1]/32000,z=pos[k*3+2]=xyz[k*3+2]/32000;
      tex[k*2]=(y-.21*x)/.265;tex[k*2+1]=(z+.08*x)/.265;
      linear.setRGB(c[4*k]/255,c[4*k+1]/255,c[4*k+2]/255,T.SRGBColorSpace).toArray(rgb,k*3);
    }
    for(let k=0;k<idx.length;k+=3)(c[4*idx[k]+3]?buttons:fabric).push(idx[k],idx[k+1],idx[k+2]);
    const geo=new T.BufferGeometry();
    for(const [id,arr,d] of [['position',pos,3],['uv',tex,2],['color',rgb,3],['uvBake',new Float32Array(n*2).fill(-1),2]])geo.setAttribute(id,new T.BufferAttribute(arr,d));
    geo.setIndex(new T.BufferAttribute(new Uint16Array(fabric.concat(buttons)),1));
    geo.addGroup(0,fabric.length,0);geo.addGroup(fabric.length,buttons.length,1);
    geo.computeVertexNormals();geo.computeBoundingSphere();
    const shirt=new T.Mesh(geo,[materials.jacket,materials.metal]);
    shirt.name='藏蓝制服';shirt.castShadow=shirt.receiveShadow=true;
    root.add(shirt);
  }

  // A continuous pressed shade with radiused shoulders, inner liner and
  // closed end caps. The pivot and shade share the lamp's local space.
  {
    function shade(inner){
      const p=[],n=[],ix=[],seg=56,sign=inner?-1:1,
        radius=inner?.0615:.066,span=inner?.101:.106;
      const shells=[];
      for(let i=0;i<=8;i++){
        const a=1.570796327*(1-i/8);shells.push([-span-.006*Math.sin(a),radius-.006+.006*Math.cos(a),-a]);
      }
      for(let i=0;i<=8;i++){
        const a=1.570796327*i/8;shells.push([span+.006*Math.sin(a),radius-.006+.006*Math.cos(a),a]);
      }
      const tri=(a,b,c)=>{if(inner)ix.push(a,c,b);else ix.push(a,b,c)};
      for(const [i,[x,r,b]] of shells.entries()){
        for(let j=0;j<=seg;j++){
          let a=pi*j/seg,k=p.length/3;
          p.push(x,r*Math.cos(a),.311+r*Math.sin(a));n.push(Math.sin(b)*sign,Math.cos(a)*Math.cos(b)*sign,Math.sin(a)*Math.cos(b)*sign);
          if(i&&j){tri(k-seg-2,k-seg-1,k);tri(k-seg-2,k,k-1)}
        }
      }
      for(const dir of [-1,1]){
        let start=dir<0?0:(shells.length-1)*(seg+1),c=p.length/3;
        p.push(dir*(span+.006),0,.311);n.push(dir*sign,0,0);
        for(let i=0;i<seg;i++)tri(c,start+i+(dir<0?1:0),start+i+(dir<0?0:1));
      }
      const g=new T.BufferGeometry();
      for(const [attr,arr,no] of [['position',p,3],['normal',n,3],['uvBake',new Float32Array(p.length/3*2).fill(-1),2],['color',new Float32Array(p.length).fill(1),3]])g.setAttribute(attr,new T.Float32BufferAttribute(arr,no));
      g.setIndex(ix);const shadeMesh=new T.Mesh(g,inner?materials.deskBulb:materials.greenGlass);shadeMesh.name='Lamp shell';shadeMesh.castShadow=true;nodes.Lamp.add(shadeMesh);
    }
    shade(false);shade(true);
  }
  // Diffusion in warm window glass, drawn in room space ahead of the slats.
  function diffusion(parent,x,y,z,w,h,rgb,alpha){
    const g=new T.PlaneGeometry(w,h);
    const mat=new T.ShaderMaterial({
      transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide,
      uniforms:{power:alpha},
      vertexShader:'varying vec2 st; void main(){st=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader:'uniform float power; varying vec2 st; void main(){float f=max(0.,1.-length(st));gl_FragColor=vec4(vec3('+rgb+'),power*f*f*f);}'
    });
    const quad=new T.Mesh(g,mat);quad.name='Contact';quad.raycast=()=>{};quad.renderOrder=5;quad.position.set(x,y,z);quad.rotation.x=pi*.5;parent.add(quad);
  }
  diffusion(scene,.76,-.36,1.99,3.3,2.7,'0.33,0.16,0.052',day);
  diffusion(scene,-2.185,-1.425,1.935,.63,.69,'0.44,0.24,0.076',wallValue);
  diffusion(scene,2.109,-1.787,1.081,.61,.38,'0.16,0.088,0.008',lampValue);


  // Bake a small two-radius contact pass. It adds broad, soft occlusion
  // beneath the feet and stationery, independent of either movable light.
  function contactLayer(rects,x,y,z,w,h,k,spread){
    const W=Math.round(k*w),H=Math.round(k*h), ctx=image(W,H), mask=image(W,H);
    for(const [radius,strength] of [[.15,.48],[1,.32]]){
      mask.clearRect(0,0,W,H);
      for(const [a,b,r,s,gap] of rects){
        const pad=spread*radius*.30;
        mask.globalAlpha=Math.max(.09,1-gap/(.01+spread*radius*1.7));
        mask.fillRect((a-x+w/2-pad)*k,(y+h/2-b-s-pad)*k,(r+2*pad)*k,(s+2*pad)*k);
      }
      ctx.filter='blur('+Math.max(1,k*spread*radius)+'px)';
      ctx.globalAlpha=strength*.53;ctx.drawImage(mask.canvas,0,0);
    }
    const obj=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({
      map:stamp(ctx,false),transparent:true,color:0x220d17,depthWrite:false
    }));
    obj.name='Contact';obj.position.set(x,y,z);obj.raycast=()=>{};obj.renderOrder=-1;scene.add(obj);
  }
  contactLayer(floorContacts,0,-3.05,.00056,6.06,6.1,150,.082);
  contactLayer(deskContacts,1.755,-1.655,.79025,1.245,.682,540,.016);
  function contactPatch(x,y,z,w,h,rot,opacity){
    const g=new T.PlaneGeometry(w,h),m=new T.ShaderMaterial({transparent:true,depthWrite:false,
      vertexShader:'varying vec2 a; void main(){ a=uv*2.-1.; gl_Position=projectionMatrix * modelViewMatrix * vec4(position,1.);}',
      fragmentShader:'varying vec2 a; void main(){vec2 p=abs(a);float f=1.-smoothstep(.26,.99,pow(p.x*p.x*p.x+p.y*p.y*p.y,.333));gl_FragColor=vec4(.068,.025,.011,f*'+opacity+');}'});
    let ob=new T.Mesh(g,m);ob.raycast=()=>{};ob.name='Contact';ob.position.set(x,y,z);ob.rotation.z=rot;scene.add(ob);
  }
  contactPatch(-1.580,-1.582,.7793,.111,.078,.24,.83);
  contactPatch(2.264,-1.890,.7904,.148,.123,-.26,.86);
  const ambient=new T.HemisphereLight(0xfff6ed,0xcfc8da,2.24);
  ambient.position.set(0,0,1);scene.add(ambient);
  function directional(rgb,energy,pos,target,size,res){
    const l=new T.DirectionalLight(rgb,energy);
    l.position.set(...pos);l.target.position.set(...target);
    l.castShadow=true;
    l.shadow.mapSize.set(res,res);
    Object.assign(l.shadow.camera,{left:-size,right:size,bottom:-size*.8,top:size*.8,near:.1,far:16});
    l.shadow.camera.updateProjectionMatrix();
    l.shadow.bias=-.00011;l.shadow.normalBias=.0018;
    scene.add(l,l.target);
    return l;
  }
  const keyLight=directional(0xffc988,1.38,[6.,-2.46,2.98],[0,-1.91,1.54],3.7,smallDevice?1536:2048);
  const sun=directional(0xffbf7c,4.65,[3.77,5.24,5.38],[.08,-1.5,1.11],4.3,smallDevice?1536:2048);
  const point=(hex,p,d,fall)=>{
    const l=new T.PointLight(hex,1,d,fall);l.position.set(...p);scene.add(l);return l;
  };
  point(0xffd5a7,[.74,-4.71,2.64],1.1,4.1,1.27);const banker=point(0xffce74,[2.109,-1.685,1.062],1.36,1.8);
  const sconce=point(0xffb95a,[-2.185,-1.35,1.913],1.04,1.5);
  const bounce=point(0xff963d,[1.11,-1.20,2.09],3.52,1.05);
  function updateLights(lamp=1,wall=1,shut=0,dark=0){
    night.value=dark;
    materials.city.color.setRGB(1-dark*.94,1-dark*.84,1-dark*.60);
    shut+=dark*(1-shut);
    wallValue.value=wall; lampValue.value=lamp; day.value=1-shut;
    ambient.intensity=.24-.046*shut;
    ambient.color.set(0xfff8f1).lerp(new T.Color(0xced9f1),shut);
    sun.intensity=9.9*(1-shut);
    keyLight.intensity=3.15-.94*shut;
    banker.intensity=lamp*.32;sconce.intensity=wall*.27;
    bounce.intensity=1.15*(1-shut);
    materials.greenGlass.emissive.set(0x65bc30).multiplyScalar(.4*lamp);
    materials.deskBulb.emissive.set(0xffdb8a).multiplyScalar(lamp*1.22);
    materials.wallBulb.emissive.set(0xffd583).multiplyScalar(wall*1.22);
  }
  updateLights();
  let prevShadowState='';
  scene.onBeforeRender=()=>{
    const state=[nodes.Slat100?.rotation.x,nodes.Slat00?.rotation.x,nodes.Drawer?.position.y,nodes.ArchiveDoorL?.rotation.z,
      nodes.ArchiveDoorR?.rotation.z].join('/');
    if(state!==prevShadowState){
      const ms=performance.now();
      const animating=touch&&(Math.abs(controls.drawer-anim.drawer)>.001||Math.abs(controls.files-anim.files)>.001||Math.abs(controls.blinds-anim.blinds)>.001||(amount>0&&amount<1));
      if(!animating||ms-shadowTime>=94){shadowTime=ms;renderer.shadowMap.needsUpdate=true;prevShadowState=state;}
    }
  };
  return {renderer,scene,nodes,updateLights};
}




// 每个物件对应一个独立的阅读点。pos 为物件在房间里的坐标，单位为米。
// 后续可继续加入新的物件，无需预设阅读顺序、总数或结局。
const memories=[

 {"id": "plant", "title": "盆栽", "objects": ["Flowerpot"], "pos": [2.715, -2.241, 0.804], "size": 0.143, "paragraphs": ["这盆东西是张呈花了五块钱从花墟捎回来的，买的时候摊主信誓旦旦地同他保证，只消有水有太阳，便是养上十年八年也死不了。", "起初你二人养得颇为殷勤，一人早上浇过一回，另一人晚上回来，唯恐它渴着，又要补上半杯。如此精心照料了不到半个月，险些将人家活活淹死，这才有了这张煞有介事的值班表。", "后来你一个人接了两个人的班，倒也渐渐摸出了些门道。", "今年开春，它好像又抽了两片新叶子。"]},
 {id:'oil',title:'红花油',objects:['Oil'],pos:[-1.58,-1.597,.845],size:.061,paragraphs:['你素来闻不得红花油的味道，偏生张叔近来又格外爱往你这间办公室里跑。每每进得门来，也不急着同你讲正事，先是慢条斯理地挽起两管袖子，往左右胳膊肘上各搽一遍，见你埋头批阅公文，佯作不察，便又颤颤巍巍地弯下腰去，作势要卷裤腿。','“张叔，张叔！”你忙不迭地搁下钢笔，三两步上前将人搀住，讨饶道，“我错了，我真知道错了，您说您都五十三了，跟我一小孩儿置什么气呢？”','张叔闻言大为惶恐，扶着桌沿便要起身敬礼。','“雷队长这是说的哪里话，小张今年才五十二。”']},
 {id:'radio',title:'对讲机',objects:['Radio'],pos:[2.26,-1.903,.891],size:.075,paragraphs:[]},
 {id:'clock',title:'挂钟',objects:['Clock'],pos:[-2.2,-1.302,2.49],size:.178,
 paragraphs:["时针将将走过四点，窗外日头西斜，斑驳的树影映在墙面上，随风晃荡着。你百无聊赖地仰起脑袋，学着张呈从前的模样，试图将手里的圆珠笔夹在人中上，一连试了七八回，摔得笔尖都不大出水了，也没能成功。", "张呈从前每逢将笔夹稳了，必要拿胳膊肘碰碰你。倘若你忙着手里的差事，无暇理会，他便能顶着那支笔，一路挪到你眼皮子底下来，非得等你瞧上一眼，骂他一句幼稚，才肯心满意足地坐回去。"]},
 {id:'hook',title:'衣钩',objects:['挂在门后的外套'],pos:[-2.798,-1.86,1.774],size:.113,
 paragraphs:['这枚衣钩歪成这样，倒也不能全怪张呈。当年张呈踩着椅子，举着把小榔头，扭过脑袋三番五次地问你歪没歪，你正忙着吃手里的菠萝包，头也不抬地敷衍他，正着呢，正着呢。警帽才挂上去，就骨碌碌滚到了地上。张呈气急败坏地回过头来，你手里恰巧还剩最后一口，眼疾手快地塞进了他嘴里。']},
 {id:'fan',title:'电风扇',objects:['FanYaw','FanMount'],pos:[2.438,-1.839,2.188],size:.22,
 paragraphs:['香港的暑气一向难捱，尤其是七八月份，往往一场大雨倾盆而下，天地间的溽热便尽数蒸腾起来，连带着那身妥帖的制服也湿漉漉地黏在脊背上。往年到了这个时候，你同张呈少不得要为着这台破风扇争执一番，谁多吹了些，谁少吹了些，两个二十好几的大男人，竟也能为此计较上半天。','如今整间办公室的凉风都归了你，你却由着它吱吱呀呀地转过头去，朝着那把空椅子吹上好一会儿。']},
 {id:'cctv',title:'摄像头',objects:['CCTV'],pos:[-1.12,-1.241,2.23],size:.117,
 paragraphs:['你曾同刑侦科的张叔打听过，局里的监控录像最长能留存多久。张叔以为你又要查什么棘手的案子，推了推鼻梁上的老花镜，问你要找哪一天的。','其实哪一天都好，最好是个阴雨连绵的礼拜日，局里没什么人来，张呈便能心安理得地将两条长腿往你桌上一架，天南海北地同你胡侃。没有声音倒也无妨，他这人讲话向来手舞足蹈的，你想你大抵看得懂。']}
];
memories.push(
 {id:'badge',title:'胸章',objects:['Badge'],pos:[-.073,-5.5054,1.2633],size:.04,
 paragraphs:['你垂下眼帘，指腹沿着胸章上凸起的纹路细细摩挲了一圈，这才将它扯下来，凑到唇边，珍重地亲了一口。','念警校时盼着毕业，毕了业又盼着升官，眼瞧着王队长那把椅子，眼馋了也有好些年头。甚至连当上队长以后该办些什么事儿，都私底下琢磨过不下百八十回。','头一桩便是将那张混账排班表改一改。凭什么旁人成双成对地过礼拜天，轮到我同你，便总要留一个在局里呢？']},
 {id:'mirror',title:'镜子',objects:['Mirror'],pos:[-2.185,-1.261,1.54],size:.36,chapters:[[0],[1,2],[3,4],[5]],
 paragraphs:['夕阳穿过百叶窗的缝隙，将满室的昏黄切作细细长长的几道，横亘在你肩头。你凑近镜子，沾了些水，将额前散落的碎发一一捋顺，又低下头去，仔仔细细地抻平了制服上的褶皱，这才退后半步，站直身子，端端正正地敬了个礼。','镜子里便多出一个人来。','张呈仍旧是那副懒怠模样，仗着自己生得高，往你身后松松垮垮地一站，下颌略往前一探，便能轻而易举地搁到你肩上。一双漂亮的眼睛弯弯地望着你。','你原以为，倘若有朝一日当真能再见着张呈，自己大抵是要哭的。可眼下你隔着镜子同他两相对望，心头竟生不出半分悲戚来，只觉得欢喜，怎么会这样欢喜。','你舍不得回头，便稍稍侧过身去，将本就不甚宽敞的镜面匀了大半给他。','“往我这边站站啊，张呈。”']}
);



memories.push({id:'computer',title:'电脑',objects:['Computer','ScreenGlass','Keyboard','Serial mouse'],pos:[2.40994209,-1.2606072,1.061925],size:.152,paragraphs:[
'九龍分局\n警務人員機密檔案\n\n姓名　張呈\n警員編號　9527\n所屬部門　刑事偵緝科\n職級　警員\n檔案狀態　待處理',
'確認刪除檔案\n是否徹底刪除該檔案？\n此操作無法復原。\n【是】　【否】',
'系統錯誤，操作失敗。\n無法取消刪除操作。\n檔案存取權限不足。\n無法讀取原始資料。\n管理員已變更系統設定。\n無法執行當前指令。\n操作遭拒。\n操作遭拒。\n操作遭拒。',
'確認刪除檔案\n是否徹底刪除該檔案？\n此操作無法復原。\n【是】　【是】',
'正在刪除檔案……\nDELETING FILE\n0%—100%',
'檔案已永久刪除\nFILE PERMANENTLY DELETED',
'警員編號　9527\n查無此人\nNO MATCHING RECORD FOUND',
'系統操作日誌\n操作項目　永久刪除警員檔案\n檔案編號　9527\n操作人員　雷淞然\n操作結果　成功'
]});

Object.assign(memories.find(m=>m.id==='badge'),{pos:[2.038,-1.929,.799],size:.043});
memories.push(
{id:'flyer',title:'广告单',objects:['Flyer'],pos:[2.095,-2.149,.644],size:.069,
paragraphs:['雷龙理发店，洗剪吹仅八元。','前些日子你去抓头，围布才将将系上，理发师傅便从镜子里瞧着你，笑呵呵地问，雷生，好久不见你那个高高大大的朋友啦，近来忙些什么呢？','你叫他问得一怔，末了含含糊糊地应了声，忙啊，他那个人嘛，你又不是不知道。师傅闻言颇为赞同地点了点头，手里的剪子咔嚓两下，话头便自然而然地落到了你新蓄的鬓角上。']},
{id:'lampStory',title:'台灯',objects:['Lamp'],pos:[2.109,-1.7,1.13],size:.13,
paragraphs:['警局统一发的台灯。冬日里值夜班，张呈嫌局里配发的制服单薄，便时常将两只手拢在灯罩底下烘着。两只手都烘热了，他才蹑手蹑脚地绕过办公桌，冷不丁往你后颈上一捂。','他自以为做得神不知鬼不觉，殊不知那样高挑的个头，甫一起身，影子便将你面前大半张公文纸遮了个严严实实。也亏得你肯配合他，十回里有九回都要佯装受惊，惹得那人伏在你肩头，笑得浑身直颤。']},
{id:'filesStory',title:'文件柜',objects:['DocumentCabinet','PairFiles'],pos:[2.21,-.49,1.39],size:.39,
paragraphs:['你踮起脚，将手里厚厚一沓卷宗塞进了柜子最上层，顺势腾出只手来，挨个扶正那些被翻得东倒西歪的档案盒。','张呈，雷淞然。','从前这两个名字并排印在一处，密密麻麻地占去了大半面柜子。新案旧案换过几轮，归档的归档，封存的封存。你翻找了好一阵，才在那一众熟悉又陌生的姓名里，寻着一个同他挨在一处的自己。']},
{id:'honor',title:'荣誉证书',objects:['HonorPaper'],pos:[-1.59,-1.255,1.665],size:.146,
paragraphs:['荣誉证书的玻璃蒙了层薄灰，你拿袖口蹭了蹭，底下龙飞凤舞的签名便又清晰起来。','王队长这一手漂亮的字，你惦记了许多年。早在警校时，便私底下寻了本旧簿子，临摹得像模像样。张呈得知此事，大为振奋，连夜便央着你替他签了张外出的假条。','有时候你也想，倘若还能回去一趟就好了——回到闷热逼仄的警校教室里，窗外蝉鸣聒噪，张呈趴在胳膊上昏昏欲睡，师父站在讲台前，意气风发地教你们，做警察的，永远要站在正义的一边。']},
{id:'key',title:'钥匙',objects:['KeyRing'],pos:[2.217,-2.156,.652],size:.048,
paragraphs:['清点张呈遗物那日，你徇了回私，趁着旁人不察，将一把小小的铜钥匙攥进了掌心里。','其实倒也算不得徇私，那本就是你们家的钥匙，连配钥匙的三块钱都是你掏的。张呈拿到手时还颇有些嫌弃，拎着那枚丑得出奇的塑胶钥匙扣，问道，雷淞然，你究竟上哪儿寻摸来这么个玩意儿？','这般嫌弃，倒也一用用了许多年，塑胶小人的眉眼都叫他磨得瞧不分明了。']},
{id:'rightBlind',title:'百叶窗',objects:['侧窗'],pos:[2.885,-1.624,1.78],size:.41,
paragraphs:['你抬手拨开百叶窗，将薄薄的举报信扬手扔了出去。彼时日头正好，白花花的信封叫风托着，在半空中晃晃悠悠地打了几个旋儿，恰巧落进楼下保洁阿姨的簸箕里。','“这垃圾不要了啊？”','“哎，不要了阿姨，辛苦啊，麻烦你了。”','这两年来，这场梦你已做得十分熟稔。梦里的张呈无一例外都要同你大发一通脾气，骂你贪生怕死，骂你见利忘义，十几年的兄弟情谊，竟还抵不过一个小小的队长。','你自知理亏，便亦步亦趋地跟在人家屁股后头，任凭他数落。偶尔梦做得长些，你们能一路吵吵嚷嚷地走回家去。']},
{id:'ledger',title:'值班簿',objects:['Occurrence book'],pos:[1.886,-1.496,.938],size:.151,
paragraphs:['两年前的六月，你与张呈一道值了十一个夜班。','有这么多吗？','你颇有些诧异，沾湿了指尖，将那几页薄纸从头数到尾，又从尾数回头去，确是十一个夜班不假。其间有几日下了大雨，有几日停了电，还有一日，你二人为着楼下那家茶餐厅的云吞究竟是鲜虾的还是猪肉的，争论不休，索性冒着瓢泼大雨，亲自去吃了一碗。','原来你同张呈也曾这般阔绰，有过好些个长得不知如何消磨才好的夜晚。']},
{id:'chair',title:'椅子',objects:['Visitor chair','Clerk chair'],pos:[1.662,-2.37,.836],size:.27,
paragraphs:['你大剌剌地往椅背上一靠，慢条斯理地翘起二郎腿，清了清嗓子，冲着对面矜持地抬了抬下颌。','“怎么了，小呈？”','单是想象一番张呈听闻这声称呼后，眉头如何一蹙，眼睛如何瞪得溜圆，又如何不可置信地伸出根手指来指着自己，你便已然有些忍俊不禁。','“小呈？”','你捏着嗓子学他，学得实在是像，连自己都恍惚了一瞬。']}
);

memories.push({"id":"case","title":"白板","objects":["Board"],"pos":[-0.381,-0.917,1.153],"size":0.51,"paragraphs":["这块白板原先搁在刑侦科，叫张呈软磨硬泡了好些日子，连哄带骗地从张叔手里讨了来。搬上楼那日，恰逢升降机检修，你二人一前一后地抬着这么个庞然大物，磕磕绊绊地爬了三层楼，期间张呈踩了你两脚，你撞了他三回脑袋。谁也没肯同谁道歉。","如今上头密密麻麻地钉满了照片，红线交错纵横，稍有些空当的地方，也叫张呈见缝插针地添上了几笔批注。张呈的字一向写得难看，偌大一个九龙分局，除却他自己，大抵也只剩你认得全了。","你对刘局长的第一印象其实不坏。警校毕业那年，他亲自来给你们授衔，张呈站在你身侧，趁着底下掌声雷动，偷偷凑过脑袋来同你咬耳朵，说雷淞然，你瞧人家这个头抓得多精神，将来咱俩要是也能混到这个份上，多少得问问人家在哪儿做的头发。","后来你倒当真知道了。","雷龙理发店，洗剪吹八元。","张呈这人疑心重，查起案来，恨不能将身边人的祖宗十八代一并翻出来盘问个清楚。唯独到了王队长这里，他连笔尖都未曾停顿一下，便在照片底下端端正正地写了三个大字。","你那时还笑话他，说张警官，办案讲究个证据，你凭什么这么笃定？","张呈闻言颇为诧异地抬起头来。","“那是咱师父啊，雷淞然。”","你从前很不满意刑侦科这套按姓氏笔画排列的规矩，分明是两个人一道出的勤，一道熬的夜，凭什么回回递上去的报告，张呈的名字都要压你一头？","为此张呈很是大度地让过你几回，趁着张叔不留神，偷偷将打印好的报告抽出来，调换了次序，重新打上一份。","现在再看那些报告，谁的名字在前头，倒也不要紧了。","那日师父在会上讲了些什么，你早已记不大清了。只还记得张呈叫师父逮了个正着，情急之下试图将纸条攥作一团塞进嘴里，险些叫你活活笑死。","后来三个人究竟吃了些什么呢？","你捏着那张早已泛黄的便笺纸，颇为认真地回想了一番，依稀记得是去了街角的烧腊铺子。师父嫌店里头的冻柠茶太甜，张呈从你碗里夹走了两块烧鹅，你便不依不饶地要他拿三块叉烧来换。师父实在嫌你二人吵闹，索性又掏了十几块钱，单独斩了半只烧鹅，往你们跟前一搁，这才得了片刻清静。","那时候你与张呈的薪水都不高，师父又是个肯惯着徒弟的人，月底手头拮据了，便一左一右地往他办公室里一坐，等着墙上的时针走到十二点。","你同张呈自然是同事。穿一样的制服，领局里发的薪水，逢年过节也一道留下来加班。","夜里他一翻身，你便晓得他又要踹被子。你也懒得睁眼，摸着被角替他往肩头一掖，接着睡。","警校同期毕业的合影至今还收在你家里。那日照相，张呈仗着个子高，站在最后一排，趁你不备，偷偷在你脑袋顶上比了两根兔子耳朵。照片隔了半个月才洗出来。你这才晓得，自己那天顶着那对耳朵，神情肃穆地宣了半晌的誓。","张呈是个再好不过的搭档，这一点你从不曾否认。局里后来也替你安排过几个得力的年轻人做过你的搭档，勤快，聪明，办起事来比张呈还要周全些。","你同他们相处得都很好，却再没同谁一道下过班。","做兄弟十几年了，这句话你从前讲得极为顺口。求人办事时讲，闯了祸央着人家收拾烂摊子时讲，偶尔张呈当真恼了你，你便腆着张脸凑上前去，揽住他的肩膀，拖长了声调喊他一声好兄弟。","十几年，听起来怪长的。你那时候总以为，往后还有好多个十几年。","你咬着笔帽，颇有些为难地将那几张纸条挨个看了一遍。早年间在警校，教官便时常夸你心思活络，伶牙俐齿，黑的白的到了你嘴里，总能叫你说出一番道理来。","偏偏眼下这么一桩再寻常不过的人物关系，竟叫你搜肠刮肚了半天，也没能寻着一个足够妥帖的词来。","中午吃什麼？","隨便。","雲吞麵？","昨日吃過了。","燒鵝飯？","太膩。","茶餐廳？","吃膩了。","那你到底想吃什麼？","隨便。","我吃叉燒飯，少汁。你們兩個出去商量，商量好了替我帶一份。","九龍分局｜內部調查資料","姓名　劉思維","職務　九龍分局局長","一九七五年　掃黑","一九七八年　掃毒","一九八〇年　掃雷","涉嫌與黑社會組織存在利益往來。","姓名　王○○","職務　刑事偵緝科隊長","備註　因公負傷，留院治療。","自己人","WANTED","通緝令","涉案組織　洪興幫","涉案事項　非法交易、行賄及妨礙司法公正。","案件跟進人員","警員　張呈","警員　雷淞然"]});
memories.push(...[{"id": "portrait", "objects": ["DeskPortrait"], "pos": [1.259, -1.775, 0.911], "size": 0.127, "title": "合照", "paragraphs": ["这张相片照得实在算不上好。彼时你才从雷龙出来，一颗脑袋抓得油光水滑，临到照相还讲究地侧了侧身子。总得将自己最帅的那半张脸留给镜头嘛。偏生张呈在一旁捣乱，嫌你磨磨蹭蹭，长臂一伸，往你肩头上沉甸甸地一搭，连带着大半个身子的重量都压了过来。你叫他压得矮了半截，正欲回过头去骂他，照相师傅却在这当口揿下了快门。", "替张呈挑遗照的时候，你翻遍了家里大大小小的相簿，仍旧觉得这张的他笑得最好看。", "照相馆的老师傅手艺精湛。去取相那天，你捧着那张放大了许多倍的黑白相片，横竖瞧不出半点儿修补过的痕迹。张呈依旧是眉眼含笑的少年模样，端端正正地站在相片正中央。"]}, {"id": "letter", "objects": ["ReportLetter"], "pos": [0.646, -0.4804, 0.832], "size": 0.103, "title": "举报信", "paragraphs": ["你做了这么些年的警察，旁的本事没见长，倒是愈发擅长替两年前的自己出谋划策——", "譬如那日倘若早些察觉张呈的心思，借故将人绊在局里，又或者索性将他铐在暖气管子上，任凭他如何破口大骂，横竖钥匙揣在自己兜里，等过了那阵风头，再好吃好喝地哄他几日，十几年的兄弟，难不成他当真舍得同你绝交？", "诸如此类的法子，夜深人静时你躺在床上，翻来覆去地想过许多。偶尔想到个妥帖的，心头竟也生出几分失而复得的欢喜，恨不能当即掀了被子下床，赶在张呈出门以前将人拦下。", "唯独有一桩事，任凭你如何挖空了心思，始终没能如愿——你想听张呈亲口同你说一句，算了，雷淞然，举报信咱们不交了。", "世界上哪有那么多得偿所愿？你能预知一切发生，也没有阻止一切发生的能力。", "两年过去，除了频繁梦到这些，在梦里见到他再失去他之外，你都无能为力。", "说来也怪，分明是你自己的梦，刘思维肯让你当队长，五十三岁的张叔肯听你的号令，趴在地上匍匐前进，连死了两年的张呈也肯好端端地站在你面前，陪你唱上一首警校时的老歌。偏偏一提起那封举报信，他便又蹙起眉头来，望着你的那双眼睛里满是失望。", "你也曾试着替他答应过一回。可一声“好”才将将出了口，你瞧着眼前这个同张呈生得一模一样的人，忽然便觉得委屈得厉害。", "是了，是了。张呈哪里会是这样的人呢？", "后来你总算想出个两全其美的法子，趁着他心软，将那封信从他手里哄骗过来，当着他的面，扬手扔出了窗外。", "至于张呈肯不肯原谅你，倒也不大要紧。他气上三五日，你便哄他三五日，倘若他当真记仇，记上个三五十年，你也乐意奉陪。", "可是，最后的最后，你也只能在这一场又一场的好梦醒来以后，将张呈没能交上去的那封举报信，一遍又一遍地重新誊抄。", "好像多准备一份，光明就会到来得早一些；写多一个字，你就跟他的距离就会更近一些。于是十封二十封，满满当当塞了一整个抽屉。", "只是死生的距离永远也无法跨越了。而你却渐渐让他活到自己的身上，待到第十封信写罢，你将两张信纸并排放在台灯底下，细细端详了许久，竟还得凭着纸上那几道经年的折痕，才辨认得出，哪一封是张呈亲手写的。"]}]);
const $=s=>document.querySelector(s), can=$('#room'),main=$('main'),stick=$('#stick'),tag=$('#tag'),sheet=$('#memory'),copy=$('#copy'),pins=$('#pins');
window.stageCover=true;const {scene,nodes,renderer,updateLights}=await createOffice(THREE,DATA,can);
await breathe(95);
// The print is the original unmasked photograph. Coordinates are in metres.
(()=>{
 const T=THREE,desk=nodes['06  办公桌  ·  Desk']||scene;
 function node(name,parent,x,y,z,angle,lean){
   const a=new T.Group();a.position.set(x,y,z);a.rotation.set(-lean,0,angle,'ZXY');a.name=name;parent.add(a);nodes[name]=a;return a
 }
 function part(g,geom,m,x=0,y=0,z=0){
   const o=new T.Mesh(geom,m);o.position.set(x,y,z);g.add(o);return o
 }
 function stock(w,h){const a=document.createElement('canvas');a.width=w;a.height=h;return a.getContext('2d')}
 function mapped(map){
   map.colorSpace=T.SRGBColorSpace;map.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
   return new T.MeshBasicMaterial({map})
 }
 function face(g,w,h,m,d){
   const o=part(g,new T.PlaneGeometry(w,h),m,0,d,0);
   o.rotation.x=Math.PI/2;return o
 }
 function rest(x,y,z,w,h,r){
   const c=stock(120,80),grad=c.createRadialGradient(60,40,2,60,40,59);
   grad.addColorStop(0,'#150f0ad5');grad.addColorStop(.62,'#1f0a0690');grad.addColorStop(1,'#180c0200');
   c.setTransform(1,0,0,.6,0,15);c.fillStyle=grad;c.fillRect(0,-20,120,130);
   const p=part(scene,new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({transparent:true,depthWrite:false,map:new T.CanvasTexture(c.canvas)}),x,y,z);
   p.name='Contact';p.rotation.z=r;p.raycast=()=>{}
 }
 const W=.181,H=.233,A=-.268,L=.164;
 const frame=node('DeskPortrait',desk,1.259,-1.775,.9104,A,L);
 // Mitred stepped rails, narrow inner fillet, gilded bevel and paper reveal.
 const rings=[
  [0,.007,0x281815],[0,-.003,0x45201a],[.0013,-.0054,0x915337],
  [.0022,-.0056,0xad7152],[.003,-.0056,0x54271d],[.0038,-.005,0x743922],
  [.0064,-.0042,0x48221c],[.008,-.0041,0x321b16],[.0086,-.0035,0x1e130f],
  [.009,-.0044,0x98693c],[.0096,-.0047,0xe2b878],[.0106,-.0047,0x99673c],
  [.0115,-.0032,0x563119],[.0115,-.0006,0x321b13],[.012,-.0004,0xb6a48a],
  [.014,-.0004,0xe7d8bc],[.018,-.0004,0xf8ecd2]
 ];
 const pos=[],colors=[],indices=[];
 for(let i=0;i<rings.length;i++){
   const [b,d,hex]=rings[i],x=W/2-b,z=H/2-b;
   for(let j=0;j<4;j++){
     const p=[[x,z],[-x,z],[-x,-z],[x,-z]][j];
     const col=new T.Color(hex).multiplyScalar([1,.83,.66,.87][j]);
     pos.push(p[0],d,p[1]);colors.push(col.r,col.g,col.b);
     if(i){const a=(i-1)*4+j,c=(i-1)*4+(j+1)%4;indices.push(a,c,c+4,a,c+4,a+4)}
   }
 }
 const rails=new T.BufferGeometry();
 for(const [n,arr] of [['position',pos],['color',colors]])rails.setAttribute(n,new T.Float32BufferAttribute(arr,3));
 rails.setIndex(indices);rails.computeVertexNormals();
 const rail=part(frame,rails,new T.MeshBasicMaterial({side:T.DoubleSide,vertexColors:true}));rail.castShadow=true;
 const back=new T.MeshBasicMaterial({color:0x3a241b});
 part(frame,new T.BoxGeometry(.176,.006,.228),back,0,.0046,0).castShadow=true;
 // The hinged support reaches the writing pad behind the frame.
 const leg=part(frame,new T.BoxGeometry(.039,.005,.150),back,0,.075,-.052);
 leg.rotation.x=.995;leg.castShadow=true;
 const hinge=part(frame,new T.BoxGeometry(.044,.006,.013),new T.MeshBasicMaterial({color:0xad7642}),0,.012,0);
 rest(1.256,-1.779,.79486,.208,.038,A);
 const print=mapped(new T.TextureLoader().load('assets/4f2150ab966b5d24d604.webp',()=>refresh=true));
 print.color.set(0xfff8ed);
 face(frame,.1455,.194,print,-.00085);
 // A soft highlight catches just the upper edge of the protective glass.
 const gl=stock(128,192),j=gl.createLinearGradient(2,0,73,142);
 [[0,.14],[.3,.04],[.31,.025],[.7,0],[1,.048]].forEach(([x,y])=>j.addColorStop(x,'rgba(255,236,198,'+y+')'));
 gl.fillStyle=j;gl.fillRect(0,0,128,192);
 const varnish=mapped(new T.CanvasTexture(gl.canvas));varnish.transparent=true;varnish.depthWrite=false;
 face(frame,.1455,.194,varnish,-.00125).raycast=()=>{};
 // A folded envelope propped against the files below the back window.
 const letter=node('ReportLetter',nodes.WindowCredenza,.646-.97,-.4804+.265,.832,+.021,.431);
 const sheet=part(letter,new T.BoxGeometry(.224,.0028,.114),new T.MeshBasicMaterial({color:0xcdb792}));
 sheet.castShadow=true;
 const c=stock(1344,684);
 const paper=c.createLinearGradient(160,0,240,684);
 for(const [a,b]of [[0,'#e6d2b2'],[.03,'#fbefd2'],[.46,'#f5e7c8'],[.95,'#e3cfae'],[1,'#b49a79']])paper.addColorStop(a,b);
 c.fillStyle=paper;c.fillRect(0,0,1344,684);
 for(let x=-16,i=0;x<1376;x+=42,i++){
   c.fillStyle=i%2?'#853631':'#2d415a';
   for(const y of [5,651]){
    c.beginPath();c.moveTo(x,y);c.lineTo(x+24,y);c.lineTo(x+4,y+28);c.lineTo(x-20,y+28);c.fill();
   }
 }
 const triangle=(p,q,r,s,fill)=>{
   c.beginPath();c.moveTo(...p);c.lineTo(...q);c.lineTo(...r);c.lineTo(...s);c.closePath();
   c.fillStyle=fill;c.fill()
 };
 triangle([0,638],[655,217],[692,217],[1344,638],'#7647211c');
 triangle([0,647],[655,219],[692,219],[1344,647],'#fff7da90');
 c.save();c.shadowColor='#4a2c17a0';c.shadowBlur=12;c.shadowOffsetY=8;
 c.beginPath();c.moveTo(-4,40);c.lineTo(633,374);c.quadraticCurveTo(673,394,713,373);c.lineTo(1347,40);c.fillStyle=paper;c.fill();c.restore();
 c.fillStyle='#36363b';c.font='500 102px StageInput,StageSong,serif';c.textAlign='center';
 ['舉','報','信'].forEach((t,i)=>{c.save();c.translate(538+133*i,233-4*i);c.rotate([-.06,.056,-.042][i]);c.fillText(t,0,0);c.restore()});
 // Faint creases and fibre in the paper, with the same edge visible at any distance.
 for(const x of [446,892]){
   const fold=c.createLinearGradient(x-10,0,x+12,0);
   fold.addColorStop(0,'#80420d00');fold.addColorStop(.42,'#63422316');fold.addColorStop(.55,'#ffffed55');fold.addColorStop(1,'#f0e4c800');
   c.fillStyle=fold;c.fillRect(x-10,0,22,684)
 }
 const pixels=c.getImageData(0,0,1344,684),d=pixels.data;
 for(let i=0,v=37;i<d.length;i+=4){v=Math.imul(16807,v);const n=(v>>>28)-8;d[i]+=n;d[i+1]+=n;d[i+2]+=n}
 c.putImageData(pixels,0,0);
 face(letter,.224,.114,mapped(new T.CanvasTexture(c.canvas)),-.00145);
 rest(.646,-.502,.7803,.226,.017,.021);
})();

// Ceramic pot, capillary soil, petioles, individually cupped leaves and paper label.
const plant3d=(()=>{
 const T=THREE,root=nodes.Flowerpot, V=(...v)=>new T.Vector3(...v),
  {sin,cos,PI:p,pow,sqrt,max,min,abs}=Math;
 let seed=23844;
 const rand=()=>((seed=seed*16807%2147483647)/2147483647),
  lim=x=>Math.max(0,Math.min(1,x)),S=x=>lim(x)**2*(3-2*lim(x));
 function sheet(size,h=size){const cv=document.createElement('canvas');cv.width=size;cv.height=h;return cv.getContext('2d')}
 function tex(ctx){const t=new T.CanvasTexture(ctx.canvas);t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t}
 function grit(ctx,n){
  let img=ctx.getImageData(0,0,ctx.canvas.width,ctx.canvas.height),d=img.data;
  for(let i=0;i<d.length;i+=4){let m=n*(rand()+rand()-1);d[i]+=m;d[i+1]+=m;d[i+2]+=m}
  ctx.putImageData(img,0,0)
 }
 function satin(color,roughness,options={}){
  const q=new T.MeshStandardMaterial({color,roughness,...options});
  // local bounced light and the elongated reflection off the window
  q.onBeforeCompile=h=>{
   h.fragmentShader=h.fragmentShader.replace('#include <opaque_fragment>',`
    vec3 Np=inverseTransformDirection(normal,viewMatrix);
    vec3 Rp=inverseTransformDirection(reflect(-normalize(vViewPosition),normal),viewMatrix);
    vec3 hemi=vec3(.247,.268,.263)+vec3(.138,.112,.093)*Np.z;
    outgoingLight+=diffuseColor.rgb*hemi;
    float gloss=1.-roughnessFactor;
    float sidelight=pow(max(0.,dot(Rp,normalize(vec3(-.65,-.58,.59)))),24.);
    float square=smoothstep(.92,.98,dot(Rp,normalize(vec3(.635,-.687,.337))));
    outgoingLight+=vec3(.79,.91,1.)*gloss*gloss*gloss*(.21*sidelight+.086*square);
    vec3 upper=max(outgoingLight-.69,0.);
    outgoingLight=min(outgoingLight,vec3(.69))+.31*upper/(upper+.31);
    #include <opaque_fragment>`)
  };
  return q
 }
 function mesh(g,m,name,parent=root){
  let o=new T.Mesh(g,m);o.name=o.userData.n=name;
  o.castShadow=o.receiveShadow=true;parent.add(o);return o
 }
 function patch(u,v,f){
  const g=new T.BufferGeometry(),P=[],U=[],I=[],C=[];
  for(let j=0;j<=v;j++)for(let i=0;i<=u;i++){
   const [pt,c]=f(i/u,j/v);P.push(...pt.toArray());U.push(i/u,j/v);if(c)C.push(c.r,c.g,c.b);
   if(i<u&&j<v){let k=i+j*(u+1);I.push(k,k+1,k+1+u,k+1,k+2+u,k+1+u)}
  }
  g.setAttribute('position',new T.Float32BufferAttribute(P,3));g.setAttribute('uv',new T.Float32BufferAttribute(U,2));
  if(C.length)g.setAttribute('color',new T.Float32BufferAttribute(C,3));
  g.setIndex(I);g.computeVertexNormals();return g
 }
 function merge(gs){
  let g=new T.BufferGeometry(),ix=[],k=0;
  for(let item of gs){for(const i of item.index.array)ix.push(i+k);k+=item.attributes.position.count}
  g.setIndex(ix);
  for(const key of Object.keys(gs[0].attributes)){
   let a=new Float32Array(k*gs[0].attributes[key].itemSize),start=0;
   for(const item of gs){const d=item.attributes[key].array;a.set(d,start);start+=d.length}
   g.setAttribute(key,new T.BufferAttribute(a,gs[0].attributes[key].itemSize))
  }
  return g
 }
 function turned(profile,res=72){
  return new T.LatheGeometry(profile.map(([r,z])=>new T.Vector2(r*.001,z*.001)),res).rotateX(p/2)
 }
 const pot=turned([[0,9],[42,9],[46,9.5],[48,10],[48.4,11],[49,13],[51.4,15],[52,16.5],
    [52.6,21],[58,66],[63.4,111],[63.8,113],[65.7,114],[66,115],[66,117],[65.8,118],
    [64,118.8],[64.2,120],[66,121],[67,122.2],[67.2,127.2],[66.9,128.8],[66.2,129.4],[64.4,130.2],[61,130.2],
    [59.5,129.7],[58.6,128.7],[58.15,126],[57.8,114],[49,28],[47,23],[0,23]]);
 const dish=turned([[0,1],[44,1],[45,0],[51,0],[52,1],[53,3],[61,4],[64,5],[66,9],[66.8,12],
    [66.5,13],[65,14],[63,14],[62,13],[61,10.7],[57,9],[0,9]]);
 const glaze=sheet(1024,256),grad=glaze.createLinearGradient(0,0,0,256);
 grad.addColorStop(0,'#768c81');grad.addColorStop(.17,'#ced6c3');grad.addColorStop(.72,'#b1c5ae');grad.addColorStop(1,'#87a090');
 glaze.fillStyle=grad;glaze.fillRect(0,0,1024,256);
 for(let j=0;j<19500;j++){
  glaze.fillStyle=j%4?'rgba(32,81,70,.091)':'rgba(255,255,234,.21)';
  glaze.fillRect(rand()*1024,rand()*256,.6+pow(rand(),9)*2.35,.4+rand()*1.3)
 }
 for(const [y,w] of [[31,2],[34,5.25],[39,1],[51,1.2],[213,1.25],[217,3.9],[241,1]]){
  glaze.fillStyle='#214d4a';glaze.fillRect(0,y,1024,w)
 }
 grit(glaze,8);const gm=satin(0xffffff,.26,{map:tex(glaze)});
 for(let g of [pot,dish]){
  const {position,uv}=g.attributes;
  for(let i=0;i<position.count;i++)uv.setY(i,g===pot?position.getZ(i)/.143:position.getZ(i)/.026+.2)
 }
 mesh(merge([pot,dish]),gm,'青瓷 · 双弦纹与托盘');
 // Narrow curved paper follows the top taper, ink is retained on both quality settings.
 const paper=sheet(1024),ink=tex(paper);
 function roster(){
  const c=paper,px=1024,bg=c.createLinearGradient(0,30,px,980);
  bg.addColorStop(0,'#d7bf8c');bg.addColorStop(.17,'#ffeebe');bg.addColorStop(.84,'#fff2cb');bg.addColorStop(1,'#dcc595');
  c.fillStyle=bg;c.fillRect(0,0,px,px);
  c.strokeStyle='#836441';c.lineWidth=4;c.strokeRect(61,52,902,918);
  c.lineWidth=2;c.strokeRect(70,61,884,900);
  c.beginPath();c.moveTo(71,202);c.lineTo(953,202);c.moveTo(478,202);c.lineTo(478,960);
  for(let j=1;j<7;j++){c.moveTo(70,202+j*108);c.lineTo(954,202+j*108)}
  c.stroke();c.fillStyle='#5b381f';c.textAlign='center';c.textBaseline='middle';c.font='91px PlantKai, KaiTi, serif';
  [...'澆水值班表'].forEach((a,i)=>c.fillText(a,277+i*117,136));
  c.font='83px PlantKai, KaiTi, serif';
  for(let j=0;j<7;j++){
   c.fillStyle='#3d382b';c.fillText('星期'+'一二三四五六日'[j],275,260+j*108);
   c.fillStyle='#19365a';c.save();c.translate(710,259+j*108);c.rotate([-.017,.008,.002,-.012,-.009,.006,-.021][j]);
   c.fillText(j==6?'歇歇':j%2?'張呈':'雷淞然',0,0);c.restore()
  }
  grit(paper,10);ink.needsUpdate=true
 }
 roster();document.fonts?.load('65px PlantKai').then(r=>{if(r.length)roster()}).catch(()=>{});
 const slip=patch(48,12,(u,v)=>{
  const z=.023+.086*v+.0006*(u-.5),a=(u-.5)*1.59;
  const r=.05855+.12*(z-.066)+.00175*pow(u,6)*pow(1-v,4);
  return [V(-sin(a)*r,cos(a)*r,z)]
 });
 mesh(slip,satin(0xffffff,.83,{map:ink,side:T.DoubleSide,emissive:0x66615a,emissiveMap:ink}),'澆水值班表');
 const soilmat=satin(0xffffff,.97,{vertexColors:true}),earth=[],pebble=new T.IcosahedronGeometry(1,0);
 for(let i=0;i<375;i++){
  const a=i*2.3999632,d=.0548*sqrt(rand()),r=.001+rand()**1.5*.0045;
  const g=pebble.clone().scale(r,r*(.4+.6*rand()),r*.80).rotateY(rand()).rotateZ(a*.3).translate(cos(a)*d,sin(a)*d,.118+rand()*.0014);
  let col=new T.Color(i%21===0?'#bfaa83':i%4===0?'#7b5734':'#553824').multiplyScalar(.35+.82*rand());
  const tint=new Float32Array(3*g.attributes.position.count);for(let j=0;j<tint.length;j+=3)col.toArray(tint,j);g.setAttribute('color',new T.BufferAttribute(tint,3));
  g.setIndex(Array.from({length:g.attributes.position.count},(_,i)=>i));earth.push(g)
 }
 const soilBase=new T.CylinderGeometry(.0582,.058,.004,56).rotateX(p/2).translate(0,0,.116);
 soilBase.setAttribute('color',new T.Float32BufferAttribute(Array.from({length:soilBase.attributes.position.count},()=>new T.Color('#392c23').toArray()).flat(),3));
 earth.push(soilBase);mesh(merge(earth),soilmat,'泥土 · 砂砾');
 // The fine secondary veins follow the longitudinal UVs. Each blade has its
 // own midrib, cant and pitch, and is gently folded down from the midrib.
 const leafInk=sheet(256,512),l=leafInk;
 l.fillStyle='#ebeedd';l.fillRect(0,0,256,512);
 for(const a of [-1,1]){
   for(let i=0;i<=45;i++){
    let y=9+i*12+rand()*3;
    l.beginPath();l.moveTo(128,y);l.bezierCurveTo(128+a*48,y-7,128+a*54,y-52,128+125*a,y-66);
    l.strokeStyle=i%4?'#4b582112':'#39491025';l.lineWidth=i%4?1.1:4;l.stroke();
    if(i%4===0){l.translate(0,-3);l.strokeStyle='rgba(255,255,233,.85)';l.lineWidth=2.1;l.stroke();l.translate(0,3)}
   }
 }
 l.strokeStyle='#899954';l.lineWidth=1.3;l.strokeRect(123,0,10,512);
 l.fillStyle='#ffffde';l.fillRect(124,0,8,512);grit(l,12);
 const blades=[],stems=[],foliage=satin(0xffffff,.425,{map:tex(l),side:T.DoubleSide,vertexColors:true});
 const shoots=[
  // azimuth, crown radius, branch height, horizontal span, lift, droop, width, roll
  [-18,40,193,62,24,36,56,-.14],[75,33,178,69,39,31,53,-.25],
  [146,29,216,74,47,28,48,.35],[-116,18,267,44,38,26,55,-.04],
  [207,36,210,56,26,32,49,-.21],[-73,27,255,60,40,19,48,-.28],
  [129,32,252,50,41,15,54,.25],[20,35,206,60,18,58,57,.14],
  [29,23,260,72,26,26,49,-.47],[80,33,218,67,44,17,54,-.3],
  [-50,19,271,49,41,36,48,.15],[146,22,282,47,40,5,47,.30],
  [254,16,161,52,24,30,40,.16],[-6,20,270,25,20,29,50,-.29],
  [51,24,300,66,40,9,42,-.49],[-53,14,289,51,29,-35,43,-.50]
 ];
 let wipePath;
 for(let [i,args] of shoots.entries()){
  let [a,d,h,b,r,drop,w,tw]=args;
  a*=p/180;let ang=a+(.5-rand())*.72;
  const e=V(sin(a),-cos(a),0),f=V(cos(a),sin(a),0),z=V(0,0,1),
    base=e.clone().multiplyScalar(.006+rand()*.018).addScaledVector(z,.116),
    tip=V(d*sin(ang)*.001,-d*cos(ang)*.001,h*.001),
    stalk=new T.CubicBezierCurve3(base,base.clone().addScaledVector(z,.036),tip.clone().addScaledVector(e,-.019).addScaledVector(z,-.027),tip);
  const stem=new T.TubeGeometry(stalk,12,.00142+i%4*.00014,6,false);
  stems.push(stem);
  const paths=t=>tip.clone().addScaledVector(e,.001*b*t).addScaledVector(z,.001*(r*(2.5*t-2.12*t*t)-drop*(t**1.74)));
  let tint=new T.Color(i===14?'#b5d95b':i===15?'#c2dc62':['#7da344','#418649','#699d3d','#4a8540','#779e38','#5c943e'][i%6]);
  if(i===0) wipePath=paths;
  const g=patch(16,26,(u,t)=>{
   let q=2*u-1, width=(.008+pow(max(0,sin(p*pow(t,.78))),.66))*(1-.22*t),
     x=paths(t),bladeWidth=width*w*.0005,
     fold=bladeWidth*(tw*q+q*(t-.5)*.46-.36*q*q-.077*abs(q)+.031*cos(t*35+q*a));
   x.addScaledVector(f,bladeWidth*q).addScaledVector(z,fold);
   let c=tint.clone().multiplyScalar((.81+.15*t-.19*q*q+.23*(q===0)+.13*sin(9*t+2*q)+.06*rand())*(.75+.25*S((h-170)/89)));
   if(abs(q)>.91)c.lerp(new T.Color('#bdc25a'),.18);
   if(!q)c.lerp(new T.Color('#d5db88'),.24);
   return [x,c]
  });
  if(i>13){
   const c=g.attributes.color;
   for(let j=0;j<c.count;j++)c.setXYZ(j,1.65*c.getX(j)+.085,c.getY(j)*1.48+.08,c.getZ(j)*1.27)
  }
  blades.push(g)
 }
 mesh(merge(stems),satin(0x61924c,.66),'叶柄');
 const canopy=mesh(merge(blades),foliage,'常青叶与春梢');
 // Contact shadow lives on the pedestal. Its bounds never affect selection.
 const sh=sheet(128),a=sh.createRadialGradient(64,64,22,64,64,64);
 a.addColorStop(0,'rgba(25,10,4,.94)');a.addColorStop(.24,'rgba(25,10,4,.68)');a.addColorStop(.95,'rgba(25,10,4,0)');
 sh.fillStyle=a;sh.fillRect(0,0,128,128);
 const shadow=mesh(new T.PlaneGeometry(.166,.192),new T.MeshBasicMaterial({map:tex(sh),transparent:true,depthWrite:false}),'Contact',root.parent);
 shadow.position.copy(root.position).add(V(-.010,-.005,.0004));
 shadow.raycast=()=>{};shadow.castShadow=shadow.receiveShadow=false;
 const effects=new T.Group();effects.name='Care';effects.position.copy(root.position);root.parent.add(effects);
 const spout=new T.Group(),towel=new T.Group();effects.add(spout,towel);spout.scale.setScalar(.78);
 // Brass goose-neck, fine stream, dampening earth and a few droplets.
 const brass=satin(0xac7739,.3,{metalness:.46,emissive:0x432b12}), enamel=satin(0x286c64,.3,{emissive:0x0c2822});
 const neck=new T.CubicBezierCurve3(V(0,0,0),V(.018,0,.040),V(.067,0,-.010),V(.123,0,-.076)),
  nozzle=new T.TubeGeometry(neck,32,.0051,16,false);
 const cap=turned([[5,0],[5.8,0],[6.2,1],[6.2,2],[5.35,3],[5.35,10],[5,10]],32).rotateY(.46);
 mesh(merge([nozzle,cap]),brass,'长嘴铜壶 · 壶嘴',spout);
 const can=turned([[0,0],[40,0],[44,2],[46,8],[46,81],[45,86],[35,92],[31,93],[31,96],[33,97],[33,99],[31,100],[29,99],[29,88],[0,86]],48).translate(.153,0,-.106);
 mesh(can,enamel,'长嘴铜壶 · 搪瓷',spout);
 const stripe=turned([[46,0],[46.8,1],[46.8,4],[46,5]],48).translate(.153,0,-.10);
 const grip=new T.TubeGeometry(new T.CubicBezierCurve3(V(.194,0,-.027),V(.247,-.01,.012),V(.242,-.01,-.097),V(.193,0,-.088)),24,.0042,10,false);
 const mouth=turned([[31,0],[33.8,1],[33.8,4.2],[31,4.8],[28.8,4.2],[28.8,1]],40).translate(.153,0,-.011);
 mesh(merge([stripe,mouth,grip]),brass,'铜边与壶柄',spout);
 const aqua=satin(0xc7e6f0,.12,{transparent:true,opacity:.72,depthWrite:false,emissive:0x598293,side:T.DoubleSide});
 const stream=mesh(patch(8,28,(a,t)=>[V(a,t,0)]),aqua,'水流',effects);stream.frustumCulled=false;
 const pearl=new T.SphereGeometry(1,8,6),drops=new T.InstancedMesh(pearl,aqua,19);drops.frustumCulled=false;effects.add(drops);
 const dummy=new T.Object3D();
 const weave=sheet(128),plain=weave;
 plain.fillStyle='#efdfbe';plain.fillRect(0,0,128,128);plain.fillStyle='#466264';
 for(let y of [9,11,16,114,118,120])plain.fillRect(0,y,128,y==16?3:1.5);grit(plain,17);
 const napkin=patch(22,20,(u,v)=>{
  const x=u-.5,z=v-.5,edge=max(abs(x),abs(z));
  return [V(x*(.049-.046*z*z),.005*sin(7*x+3*z)-.008*edge+.0022*sin(16*z),z*(.05-.038*x*x))]
 });
 const fabric=satin(0xf6ead6,.91,{map:tex(plain),side:T.DoubleSide,emissive:0x564432});
 const layer2=napkin.clone().rotateY(.16).translate(-.003,-.003,-.0023),layer3=napkin.clone().rotateY(-.12).translate(.002,-.005,-.0032);
 mesh(merge([napkin,layer2,layer3]),fabric,'软布',towel);
 effects.traverse(o=>{if(o.isMesh){o.raycast=()=>{};o.castShadow=false}});
 const startEarth=soilmat.color.clone(),endEarth=new T.Color(0x877a6a);
 function pour(t,k){
  stream.visible=drops.visible=true;
  const flow=S((t-.19)/.092)*S((.803-t)/.12);
  const origin=V(.057+.35*(1-k)+.006*sin(3*p*t),-.114-.264*(1-k),.273+.192*(1-k)-.018*k);
  spout.position.copy(origin);spout.rotation.set(.008,.14-.66*k,-1.318,'ZYX');
  const at=u=>origin.clone().add(V(-.015*u,.086*u,-(origin.z-.118)*(.14*u+.86*u*u)));
  const a=stream.geometry.attributes.position;
  for(let j=0;j<=28;j++){
   const u=j/28,center=at(u),rad=flow*(.0037-.002*u+.00025*cos(u*39-t*86));
   for(let i=0;i<=8;i++){
    const angle=p*i*.25;a.setXYZ(j*9+i,center.x+rad*cos(angle),center.y+rad*sin(angle),center.z)
   }
  }
  a.needsUpdate=true;stream.geometry.computeVertexNormals();
  for(let i=0;i<19;i++){
   const f=(t*6.1+i*.2371)%1;dummy.position.copy(at(i<10?f:1));
   let s=flow*(.0008+.00069*sin(i*4.11));
   if(i>=10)dummy.position.add(V(.018*cos(i*1.4)*f,.015*sin(i*1.4)*f,.019*4*f*(1-f)+.004));
   else dummy.position.x+=.0037*cos(i*5);
   dummy.scale.set(s,s,s*(i<10?2.65:1.1));dummy.updateMatrix();drops.setMatrixAt(i,dummy.matrix)
  }
  drops.instanceMatrix.needsUpdate=true;
  if(t>.22)soilmat.color.lerpColors(startEarth,endEarth,S((t-.22)/.47));
  if(t>.7)startEarth.copy(soilmat.color)
 }
 function wipe(t,k){
  drops.visible=stream.visible=false;
  const f=.52-.36*cos(4*p*(t-.17)/.68),q=wipePath(f);
  towel.position.set(q.x+.285*(1-k),q.y-.046-(1-k)*.09,q.z+.078*(1-k)+.012);
  towel.rotation.set(.47*cos(4*p*t),-.45+.24*sin(8*p*t),-.24);
  foliage.roughness=.425-.104*S(t/.85)
 }

 let spin=0,target=0,start=0,age=2,action='',seconds=0;
 function update(dt){
  if(age<1){age+=dt;spin=start+(target-start)*S(age);root.rotation.z=spin*p;
   if(age>=1)renderer.shadowMap.needsUpdate=true}
  if(!action)return;
  seconds+=dt;
  const t=lim(seconds/2.35),level=S(t/.24)*S((1-t)/.22);
  canopy.rotation.x=.022*level*sin(5*p*t);
  if(action==='water')pour(t,level);else wipe(t,level);
  if(seconds>=2.35){action='';spout.visible=towel.visible=false;effects.visible=false;canopy.rotation.x=0}
 }
 effects.visible=false;
 function doAction(k){action=k;seconds=0;effects.visible=true;spout.visible=k==='water';towel.visible=k==='wipe';update(0)}
 root.updateMatrixWorld(true);
 return {root,turn(back){target=back?1:0;start=spin;age=0},water(){doAction('water')},wipe(){doAction('wipe')},tick:update}
})();


await breathe(96);
const V=THREE.Vector3, camera=new THREE.PerspectiveCamera(54,1,.017,50),ray=new THREE.Raycaster(),mouse=new THREE.Vector2();
camera.up.set(0,0,1);
const PI=Math.PI,rad=PI/180,clamp=THREE.MathUtils.clamp, TAU=PI*2, short=a=>Math.atan2(Math.sin(a),Math.cos(a)), reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
let touch=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
main.classList.toggle('touch',touch);
let width,height,aspect,fov,frame=0,lastTime=0,lastRender=0,observed=null,focal=null,amount=0,guideTime,toaster,mode='walk',gesture=null,joy=null,hover=null,aimed=null,locked=false,seenFan=false;
let t=0,track=0,freeZoom=1;
const pos=new V(),keys=new Set(),speed={x:0,y:0},joystick={x:0,y:0};
const actuators={blinds:['窗架','百叶窗'],wall:['Sconce','壁灯'],drawer:['Drawer','抽屉'],lamp:['Lamp','台灯'],files:['DocumentCabinet','档案柜']};
const controls={lamp:1,wall:1,blinds:0,drawer:0,files:0},anim={...controls};
memories.push({id:'drawer',objects:['Drawer'],pos:[2.153,-2.025,.654],size:.125,title:'拉开抽屉',helper:true});
const index=new Map(),aimFor=new Map();
for(const [k,[obj]] of Object.entries(actuators))index.set(obj,k);
for(const entry of memories){
 entry.v=new V(...entry.pos);entry.p=new V();entry.seen=false;entry.show=false;
 const el=document.createElement('button');el.className='pin';el.dataset.id=entry.id;el.setAttribute('aria-label',entry.title);el.innerHTML='<i></i>';entry.el=el;
 el.addEventListener('click',e=>{if(e.detail===0)act(entry.id)});
 el.addEventListener('focus',()=>{if(!observed)label(entry.id,entry.u,entry.w)});
 el.addEventListener('blur',hideLabel);pins.append(el);
 aimFor.set(entry.id,entry);
 for(const obj of entry.objects)index.set(obj,entry.id)
}
// Off-axis camera mirroring the player's eye across the glass. Draw only what is behind it.
const glass=nodes.Mirror.children.find(item=>item.material?.uniforms?.wallValue).material.uniforms;
const mirrorTarget=new THREE.WebGLRenderTarget(touch?320:360,touch?400:450,{depthBuffer:true});
const backCamera=new THREE.PerspectiveCamera(45,.8,.01,28);
backCamera.up.set(0,0,1);
Object.assign(glass,{roomView:{value:mirrorTarget.texture},surface:{value:0},appear:{value:0},share:{value:0},memoryShade:{value:0}});
const mirrorSummerText=["一下午的工夫，你将这间办公室里大大小小的物件挨个儿瞧了个遍，末了，兜兜转转，还是回到了那面镜子跟前。","你伸出手指，在镜面上又轻轻点了一下。","张呈便真往你这边站了站。","许是今日的夕阳实在好，你忽而想起警校毕业那年，也是这么个晴好的夏日。","彼时分配的名单才刚贴出来，布告栏前乌泱泱地挤满了人。你不爱凑这份热闹，便寻了棵枝繁叶茂的大树，舒舒服服地往底下一坐，等着张呈去瞧。","夏风吹得人好生惬意，头顶上蝉鸣阵阵，远处还有几个低年级的师弟在踢球。你将警帽往脸上一扣，正昏昏欲睡，便听见老远有人扯着嗓子喊你的名字。","张呈一路跑得飞快，临到跟前也不晓得收一收，两手往你肩头上一撑，险些将你连人带帽地掀进身后的花坛里去。","“雷淞然，你猜猜我分哪儿了？”","你存心使坏，将平日里叫得上名号的警署挨个儿猜了一遍。他起先还颇有耐心地摇头，待到你一本正经地问他是不是要去守水塘了，终于忍无可忍，笑骂着踹了你一脚。","“九龙分局啊！笨死你得了！”","“嚯，九龙分局，这么好啊？”","他弯下腰来，双手撑在膝头，满脑门子亮晶晶的汗，一张脸叫太阳晒得通红。","“雷淞然，咱俩还在一块儿！”","……","窗外不知谁家的孩子放了学，三五成群地追逐着跑过楼下，清脆的车铃响了一路。晚风将百叶窗吹得轻轻作响，九龙分局又过完了寻寻常常的一日。","你看着镜子，想起那年夏天的张呈，忍不住也跟着笑了起来。"];
const mirrorDuskEnd=mirrorSummerText.indexOf('……');
const mirrorSummer={...aimFor.get('mirror'),title:'镜子 · 尾声',summer:true,
  paragraphs:mirrorSummerText,chapters:mirrorSummerText.map((_,i)=>[i])};
let stage=0,lastEye=null;
function reflectOffice(){
 const {x,y,z}=camera.position,d=-1.2545-y;
 if(d<.048||pitch<-.87&&amount===0)return;
 const probe=new V(-2.185,-1.2545,1.54).project(camera);
 if(Math.abs(probe.x)>1.36||Math.abs(probe.y)>1.36||probe.z<0||probe.z>1)return;
 const next=[x,y,z,anim.blinds,anim.lamp,anim.wall,anim.files,anim.drawer,Math.round(glass.night.value*8)].map(n=>Math.round(n*240)).join('/');
 if(next===lastEye)return;
 const moment=performance.now();
 if(touch){
   const close=focal?.id==='mirror'||playhouse.quality===1;
   if(!close&&lastEye&&Math.hypot(speed.x,speed.y)>.04&&moment-lastReflection<176)return;
   if(mirrorTarget.width!==(close?448:320))mirrorTarget.setSize(close?448:320,close?560:400)
 }
 lastReflection=moment;
 lastEye=next;
 backCamera.position.set(x,y+2*d,z);
 backCamera.lookAt(x,y,z);
 const n=d+.004,s=n/d;
 backCamera.projectionMatrix.makePerspective((x+1.785)*s,(x+2.585)*s,(2.04-z)*s,(1.04-z)*s,n,18);
 backCamera.projectionMatrixInverse.copy(backCamera.projectionMatrix).invert();
 nodes.Mirror.visible=false;
 renderer.setRenderTarget(mirrorTarget);renderer.render(scene,backCamera);renderer.setRenderTarget(null);
 nodes.Mirror.visible=true;
}
const engTitle={portrait:'PHOTOGRAPH',letter:'LETTER',plant:"POTTED PLANT",oil:'MEDICATED OIL',radio:'RADIO',clock:'WALL CLOCK',hook:'COAT HOOK',cctv:'SECURITY CAMERA',fan:'WALL FAN',badge:'BADGE',mirror:'MIRROR',lampStory:'DESK LAMP',ledger:'DUTY LOG',rightBlind:'VENETIAN BLINDS',flyer:'BARBER SHOP',key:'BRASS KEY',chair:'CHAIR',honor:'CERTIFICATE',filesStory:'FILING CABINET'};
for(const m of memories)if(!['computer','case','drawer'].includes(m.id))m.chapters=m.paragraphs.map((_,i)=>[i]);
function writeChapter(tail=false){
 const m=observed;
 sheet.classList.toggle('deskReading',m.id==='letter'||m.id==='portrait');
 $('#objectEnglish').textContent=m.summer?'EPILOGUE':engTitle[m.id]||'';
 const line=m.paragraphs[stage];
 $('#prose').classList.toggle('spoken',line.startsWith('[')||(m.id==='mirror'&&line==='“往我这边站站啊，张呈。”'));
 $('#advance').style.display='flex';$('#advance').textContent=stage===m.chapters.length-1?'收起　◇':'继续　▸';
 copy.scrollTop=0;copy.focus({preventScroll:true});
 window.inkRead($('#prose'),line,m.title,tail);copy.kStart?.();
}
function previousLeaf(){
 if(!observed?.chapters||window.inkTurn($('#prose'),-1))return;
 if(stage>0){stage--;writeChapter(true)}
}
function advance(){
 if(!observed?.chapters||window.inkTurn($('#prose')))return;
 if(stage+1<observed.chapters.length){stage++;writeChapter()}else closeMemory()
}
// A mobile synthetic click can land on the newly opened page at the coordinates of the 3D object.
let pageDown=false;
window.addEventListener('pointerdown',e=>{pageDown=sheet.contains(e.target)},true);
sheet.addEventListener('click',e=>{
 if((e.detail!==0||e.pointerType==='touch'||e.pointerType==='pen')&&!pageDown){e.preventDefault();e.stopImmediatePropagation()}
 pageDown=false;
},true);
copy.onclick=advance;
 (()=>{
   const prose=$('#prose'),header=copy.querySelector('header');
   if(!header.querySelector('.flClip'))header.insertAdjacentHTML('beforeend',"<svg class=\"flClip\" viewBox=\"0 0 32 86\" aria-hidden=\"true\"><path d=\"M8 15V62Q8 75 17 75T26 62V11Q26 3 20 3T14 11V58Q14 64 17 64T20 58V17\" fill=\"none\" stroke=\"#584731\" stroke-width=\"3.4\" stroke-linecap=\"round\"/><path d=\"M7 14V62Q7 74 16 74T25 62V10Q25 2 19 2T13 10V58Q13 63 16 63T19 58V17\" fill=\"none\" stroke=\"#d8be8f\" stroke-width=\"1.4\"/></svg>");
   let gesture=null;
   const halt=()=>{prose.dataset.hand='1'};
   const noteOverflow=()=>copy.classList.toggle('kRoomMore',prose.scrollHeight>prose.scrollTop+prose.clientHeight+3);
   if('ResizeObserver' in window)new ResizeObserver(noteOverflow).observe(prose);
   prose.addEventListener('scroll',noteOverflow,{passive:true});
   prose.addEventListener('wheel',halt,{passive:true});
   copy.addEventListener('touchstart',e=>{
     const touch=e.touches[0];gesture=e.touches.length===1?[touch.clientX,touch.clientY]:null;
   },{passive:true});
   copy.addEventListener('touchmove',e=>{
     if(gesture&&Math.abs(gesture[1]-e.touches[0].clientY)>9)halt();
   },{passive:true});
   copy.addEventListener('touchcancel',()=>{gesture=null},{passive:true});
   copy.addEventListener('touchend',e=>{
     if(!gesture||!e.changedTouches.length)return;
     const [x,y]=gesture,t=e.changedTouches[0],dx=t.clientX-x,dy=t.clientY-y;gesture=null;
     if(Math.abs(dx)<60||Math.abs(dx)<Math.abs(dy)*1.8||!observed?.chapters)return;
     pageDown=false;
     if(dx<0)advance();else previousLeaf()
   },{passive:true});
   copy.addEventListener('keydown',e=>{
     if(!['PageDown','PageUp','ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
     halt();e.preventDefault();
     if(e.key==='Home'||e.key==='End')prose.scrollTop=e.key==='Home'?0:prose.scrollHeight;
     else prose.scrollTop+=(e.key.endsWith('Down')?1:-1)*(e.key.startsWith('Page')?prose.clientHeight*.83:54);
   });
   copy.kStart=()=>{
     prose.dataset.hand='';prose.scrollTop=0;
     requestAnimationFrame(noteOverflow)
   }
 })();


function updateGlass(dt){
 const active=focal?.id==='mirror',summer=!!focal?.summer;
 for(const [name,val,rate] of [['surface',active?clamp((amount-.23)*1.5,0,1):0,6],['appear',active&&(summer||stage>=1)?1:0,1.85],['share',active&&stage>=(summer?2:3)?1:0,2.35],['memoryShade',summer&&stage>=3&&stage<mirrorDuskEnd?1:0,2.2]]){
   let diff=val-glass[name].value;
   if(!diff)continue;glass[name].value=Math.abs(diff)<.002||reduced?val:glass[name].value+diff*(1-Math.exp(-dt*rate));refresh=true
 }
}
// Distances are measured across the floor, including the depth of furniture.

const reach={portrait:5.62,letter:6.17,plant:6.22,radio:5.6,oil:5.6,case:5.95,clock:5.78,hook:5.48,fan:5.9,cctv:5.8,mirror:5.8,honor:5.53,computer:5.7,
 badge:5.1,drawer:5.36,flyer:1.46,key:1.46,lampStory:5.46,ledger:5.41,filesStory:5.99,rightBlind:5.94,
 chair:5.33,wall:5.48,blinds:5.96};
let drawerMode=false,drawerBlend=0;
const drawerBack=$('#drawerBack'),lampSwitch=$('#lampSwitch');
const controlsAt={wall:[-2.18,-1.317],blinds:[.51,-.12]};
function inReach(k){
 if(!k||!(k in reach))return false;
 if(k==='flyer'||k==='key'){
   return drawerMode&&drawerBlend>=.93&&anim.drawer>=.93
 }else if(drawerMode||drawerBlend>.04)return false;
 const m=aimFor.get(k),[x,y]=m?m.pos:controlsAt[k];
 const dist=Math.hypot(pos.x-x,pos.y-y);
 if(dist>reach[k]+.62)return false;
 if(['clock','mirror','honor','wall'].includes(k)&&pos.y>-1.31)return false;
 if(k==='hook'&&pos.x<-2.797)return false;
 if(['drawer','badge','ledger','lampStory'].includes(k)&&pos.y>-1.79)return false;
 
 return true
}
function openDrawer(on){
 if(on&&!inReach('drawer'))return;
 if(observed)return;
 guide(false);releaseAll();hideLabel();hover=null;
 if(document.pointerLockElement)document.exitPointerLock();
 drawerMode=on;drawerBack.hidden=!on;main.classList.toggle('drawn',on);controls.drawer=+on;refresh=true;
 noise(on?230:155,.07,.18);can.focus({preventScroll:true})
}
drawerBack.onclick=()=>openDrawer(false);
function switchLight(){
 controls.lamp=1-controls.lamp;lampSwitch.textContent=controls.lamp?'关灯':'开灯';noise(640,.052,.091);refresh=true
}
lampSwitch.onclick=switchLight;
const detail={
 portrait:[[1.141,-2.204,.989],[1.259,-1.775,.911],.374],
 letter:[[.634,-.960,1.058],[.646,-.4804,.832],.217],
 plant:[[2.715,-2.87,1.07],[2.715,-2.241,.886],.492],oil:[[-1.497,-1.931,.902],[-1.58,-1.582,.846],.264],case:[[-.308,-2.12,1.125],[-.38,-.909,1.124],1.081],
 badge:[[2.038,-1.975,1.086],[2.038,-1.929,.795],.17],
 flyer:[[2.095,-2.162,.974],[2.095,-2.149,.644],.283],
 key:[[2.217,-2.181,.919],[2.217,-2.156,.650],.209],
 ledger:[[1.885,-1.558,1.47],[1.886,-1.493,.939],.46],
 filesStory:[[2.422,-1.066,1.406],[2.422,-.445,1.387],.472],
 lampStory:[[2.033,-2.345,1.235],[2.109,-1.685,1.024],.65],
 rightBlind:[[1.62,-2.157,1.65],[2.918,-1.47,1.744],1.31],
 chair:[[1.22,-3.19,1.151],[1.659,-2.225,.548],1.4],
 honor:[[-1.59,-1.873,1.668],[-1.59,-1.256,1.666],.505],
 clock:[[-2.20,-2.13,2.421],[-2.20,-1.295,2.49],.723],
 hook:[[-1.51,-2.203,1.595],[-2.86,-1.985,1.485],1.14],
 cctv:[[-.54,-2.03,2.257],[-1.163,-1.218,2.209],.68],
 fan:[[1.47,-2.66,1.984],[2.49,-1.858,2.166],.86]
};
// All three actions happen on the same model that stands on the small return.
const plantCare=(()=>{
 const area=$('#plantCare'),group=$('#plantTools'),keys=[...group.querySelectorAll('button')];
 const turn=keys[1],memory=()=>observed?.id==='plant';
 const startPose=detail.plant;
 let back=false,reading=false,close=0,active='',play=0,queued='',restoring=0;
 let audio=null,lastCare=0;
 function hush(){if(audio){audio.onended=null;try{audio.stop()}catch{}audio.disconnect();audio=null}}
 function rustle(kind){
  hush();if(!sound?.enabled||document.hidden)return;
  const {a,master}=sound,rate=24000,len=kind==='turn'?.97:2.32;
  const clip=a.createBuffer(1,Math.floor(len*rate),rate),track=clip.getChannelData(0);
  let low=0,mid=0;
  for(let i=0;i<track.length;i++){
   const t=i/rate,r=Math.random()*2-1,u=t/len;
   low+=.084*(r-low);mid+=.49*(r-mid);
   if(kind==='water'){
    const run=clamp((t-.18)*3.8,0,1)*clamp((1.99-t)*3.9,0,1);
    track[i]=(.03*(mid-low)+.066*low)*run*(.91+.09*Math.cos(61*t))
   }else if(kind==='turn'){
    track[i]=(.058*low+.014*(mid-low))*Math.pow(Math.sin(u*PI),1.6)*(.67+.33*Math.sin(39*t));
   }else{
    const run=clamp((t-.15)*3.1,0,1)*clamp((2.09-t)*3.3,0,1);
    track[i]=(.043*(mid-low)+.041*low)*run*(.55+.45*Math.sin(11*t))
   }
  }
  function droplet(at,freq,tone,length){
   let phase=0;
   for(let i=0,j=Math.round(rate*at);i<length*rate&&j<track.length;i++,j++){
    const u=i/(length*rate);
    phase+=TAU*freq*(1+u*1.215)/rate;
    track[j]+=tone*clamp(71*u,0,1)*Math.exp(-6*u)*Math.sin(phase)
   }
  }
  if(kind==='water'){
   for(let i=.4;i<1.78;i+=.022+Math.random()*.11)droplet(i,430+Math.random()*1100,.022+Math.random()*.015,.041);
   droplet(1.87,810,.043,.085);droplet(2.15,1280,.027,.061)
  }else if(kind==='turn'){droplet(.077,254,.039,.04);droplet(.85,312,.034,.056)}
  audio=a.createBufferSource();audio.buffer=clip;audio.connect(master);audio.start()
 }
 function showStory(){
  if(!memory()||reading)return;
  sheet.classList.add('plantStory');reading=true;stage=0;writeChapter()
 }
 function open(){
  active=queued='';play=close=0;back=reading=false;
  area.hidden=false;sheet.classList.add('plantSession');
  $('#prose').replaceChildren();$('#objectEnglish').textContent='POTTED PLANT';
  turn.setAttribute('aria-pressed','false');keys[0].focus({preventScroll:true})
 }
 function leave(){
  hush();area.hidden=true;sheet.classList.remove('plantSession','plantStory');
  if(back){plant3d.turn(false);restoring=1.04}
  if(active)restoring=Math.max(restoring,play);
  keys.forEach(k=>k.classList.remove('on'));active=queued='';back=reading=false;play=0
 }
 function start(kind){
  lastCare=performance.now();active=kind;
  if(kind==='turn'){
   play=1.01;back=!back;turn.setAttribute('aria-pressed',String(back));plant3d.turn(back);if(reduced){plant3d.tick(1);play=.003}
  }else{
   play=2.36;plant3d[kind]()
  }
  rustle(kind);keys.forEach(k=>k.classList.toggle('on',k.dataset.plant===kind));refresh=true
 }
 function choose(kind){
  if(!memory())return;
  // Finish approaching before performing a gesture. A tap meanwhile is remembered.
  if(play>0||restoring>0||amount<.96){queued=kind===active?'':kind;return}
  if(kind!=='turn'&&back){queued=kind;start('turn');return}
  start(kind)
 }
 group.addEventListener('click',e=>{const hit=e.target.closest('[data-plant]');if(hit)choose(hit.dataset.plant)});
 function step(dt){
  if(!memory()&&!restoring&&focal?.id!=='plant')return;
  const now=performance.now();if(lastCare)dt=Math.max(dt,Math.min(.53,(now-lastCare)/1000));lastCare=now;
  if(play>0||restoring>0||memory()){
   plant3d.tick(dt);
   if(play>0||restoring>0)refresh=true;
   restoring=Math.max(restoring-dt,0)
  }
  if(!memory())return;
  if(play>0&&(play-=dt)<=0){play=0;active='';keys.forEach(k=>k.classList.remove('on'))}
  if(queued&&!play&&!restoring&&amount>.96){const kind=queued;queued='';choose(kind)}
  const target=back&&(active!=='turn'||play<.34)?1:0;
  if(close!==target){
   close=reduced?target:clamp(close+(target?1:-1)*dt/.65,0,1);
   refresh=true
  }
  if(back&&!play&&close>=.97&&!reading)showStory()
 }
 function pose(){
  const u=close*close*(3-2*close),[eye,aim,span]=startPose;
  const mix=(a,b)=>a+(b-a)*u,src=reading?.624:span;
  return [[2.715,mix(eye[1],-2.54),mix(eye[2],.776)],
          [2.715,mix(aim[1],-2.241),mix(aim[2],.778)],mix(src,height<310?.18:height<561?.169:.152)]
 }
 function shift(){
  const u=close*close*(3-2*close);
  return (height<561?.203:.174)*(reading?1:u)
 }
 function key(e){
  const button=keys.includes(document.activeElement),k=e.code;
  if(k==='Tab'){
   e.preventDefault();
   const all=[...keys,...(reading?[copy,$('#advance')]:[]),$('.return')],i=all.indexOf(document.activeElement);
   all[(i+(e.shiftKey?-1:1)+all.length)%all.length].focus({preventScroll:true});return true
  }
  if(e.metaKey||e.ctrlKey||e.altKey)return false;
  if(button&&(k==='Enter'||k==='Space'))return true;
  if(!reading&&(k==='ArrowLeft'||k==='ArrowUp'||k==='ArrowRight'||k==='ArrowDown')){
   e.preventDefault();const i=keys.indexOf(document.activeElement),step=k==='ArrowUp'||k==='ArrowLeft'?-1:1;
   keys[(i+step+3)%3].focus({preventScroll:true});return true
  }
  if(!reading&&['Enter','Space','KeyE'].includes(k)&&document.activeElement!==$('.return')){e.preventDefault();return true}
  return false
 }
 return {open,leave,step,pose,shift,key,get reading(){return reading}}
})();

function detailPose(spec,h,v,f,u,wide=false){
 const [eye,aim,span]=spec,vec=new V(...eye);
 camera.position.lerp(vec,u);
 const d=new V(...aim).sub(vec);
 let a=Math.atan2(d.x,d.y),b=Math.atan2(d.z,Math.hypot(d.x,d.y));
 const vert=aspect<=1;
 let field=span*(wide?Math.max(1,1.34/aspect):vert?Math.max(1.76,.99/aspect):Math.max(1.105,1.36/aspect));
 const newFov=clamp(2*Math.atan(field/(2*d.length()))/rad,12,99);
 return [h+short(a-h)*u,v+(b-v)*u,f+(newFov-f)*u]
}
function propView(mix){
 camera.position.copy(pos);
 let angles=[yaw,pitch,fov*freeZoom];
 if(drawerBlend>0){
   angles=detailPose([[2.153,-2.275,1.202],[2.153,-2.151,.648],.327],...angles,drawerBlend,true)
 }
 if(mix>0&&focal&&detail[focal.id])angles=detailPose(focal.id==="plant"?plantCare.pose():detail[focal.id],...angles,mix);
 return angles
}
function animateProps(dt,moving){
 let k=drawerMode?1:0;
 if(drawerBlend!==k){
   drawerBlend=reduced?k:THREE.MathUtils.damp(drawerBlend,k,10,dt);
   if(Math.abs(k-drawerBlend)<.002)drawerBlend=k;
   refresh=true
 }
 if(focal?.id==='rightBlind'||moving){
   const tilt=focal?.id==='rightBlind'?amount:0;
   for(let j=0;j<34;j++)nodes['Slat'+(100+j)].rotation.x=.69-.61*tilt;
 }
}


let yaw=0,pitch=0;
function spawn(){
 pos.set(0.012,-5.62,1.58);yaw=0;pitch=-0.044;freeZoom=1;releaseAll();hover=null;refresh=true;hideLabel()
}
const obstacles=[
 [-3.04,-1.275,-1.297,0],[-2.73,-1.51,-1.66,-1.17],[-3.035,-2.745,-2.124,-1.602],
 [-1.29,-.862,-1.407,0],[-.95,.191,-1.086,-.61],[-.94,-.544,-1.355,-.82],
 [-.65,.36,-.787,-.372],[.22,2.82,-.55,0],
 [1.115,2.411,-2.057,-1.292],[1.217,1.664,-1.402,-.902],[1.418,1.902,-2.457,-1.949],
 [2.36,2.955,-2.417,-1.288],[.758,1.128,-1.98,-1.642],[1.93,2.82,-1.31,-.94],[-2.472,-.58,-6.10,-5.47]
];
function walk(dx,dy){
 const n=Math.ceil(Math.hypot(dx,dy)/.055);
 for(let j=0;j<n;j++){
  pos.x+=dx/n;pos.y+=dy/n;
  for(let h=0;h<2;h++){
   for(let i=0;i<=obstacles.length;i++){
    let [a,b,c,d]=i<obstacles.length?obstacles[i]:[1.948,2.367,-2.04-.34*anim.drawer,-1.952];
    const u=pos.x-clamp(pos.x,a,b),v=pos.y-clamp(pos.y,c,d),r=Math.hypot(u,v);
    if(r>0&&r<.203){pos.x+=u*(.203/r-1);pos.y+=v*(.203/r-1)}
   }
   pos.x=clamp(pos.x,-2.764,2.721);pos.y=clamp(pos.y,-5.773,-.915)
  }
 }
}
function stepMotion(dt){
 const key=k=>Number(keys.has(k));
 if(gesture===null&&locked)hover=null;
 let dx=key('KeyD')-key('KeyA')+joystick.x,dy=key('KeyW')-key('KeyS')+joystick.y;
 const scale=(keys.has('ShiftLeft')||keys.has('ShiftRight')?2.61:1.64)/Math.max(1,Math.hypot(dx,dy)),ramp=1-Math.exp(-18*dt);
 speed.x+=(dx*scale-speed.x)*ramp;speed.y+=(dy*scale-speed.y)*ramp;
 const a=key('ArrowRight')-key('ArrowLeft'),b=key('ArrowUp')-key('ArrowDown');
 if(a||b){yaw+=a*dt*1.67;pitch=clamp(pitch+b*dt*1.24,-1.418,1.38);refresh=true}
 if(Math.abs(speed.x)+Math.abs(speed.y)>.006){
  const c=Math.cos(yaw),s=Math.sin(yaw),ox=pos.x,oy=pos.y;
  walk((c*speed.x+s*speed.y)*dt,(-s*speed.x+c*speed.y)*dt);
  track+=Math.hypot(ox-pos.x,oy-pos.y);refresh=true;hover=null;
 }
}
// Keep the CSS viewport independent of the 3D drawing buffer. A slow pan may
// reduce resolution temporarily, never the detail level of a stationary view.
let lastMotion=-Infinity,panStart=-Infinity,panLoad=0,lastMotionFrame=0;
function fitBuffer(inMotion){
 if(width<1||height<1)return;
 const dpr=window.devicePixelRatio||1;
 let ratio;
 if(touch){
   const profile=playhouse.quality;
   const pixels=profile===2?925000:profile===1?4200000:
     inMotion?(panLoad>=4?920000:1380000):2530000;
   // Small amounts of supersampling clean up blind slats and fine print in HD.
   const density=profile===1?Math.max(1.5,dpr*1.15):dpr;
   ratio=Math.min(density,profile===2?2.1:profile===1?3.6:3,Math.sqrt(pixels/(width*height)));
 }else{
   ratio=Math.min(1.9,dpr,Math.sqrt((budgetMode===2?560000:budgetMode===1?980000:2350000)/(width*height)));
 }
 if(Math.floor(width*ratio)===can.width&&Math.floor(height*ratio)===can.height&&renderer.getPixelRatio()===ratio)return;
 renderer.setDrawingBufferSize(width,height,ratio);refresh=true
}
function size(){
 width=Math.max(1,can.clientWidth);height=Math.max(1,can.clientHeight);aspect=width/height;
 fov=clamp(2*Math.atan(Math.tan(43.8*rad)/aspect)/rad,47,74);
 if(touch){budgetMode=0;pressure=0;lastSample=0;lastMotion=panStart=-Infinity;lastMotionFrame=panLoad=idleQuality=0}
 fitBuffer(false);
 stick.style.setProperty('--d',(stick.offsetWidth*.41)+'px');refresh=true
}
function mobileResolution(now){
 const walking=Math.hypot(speed.x,speed.y)>.035;
 const shifting=(amount>0&&amount<1)||(drawerBlend>0&&drawerBlend<1);
 const active=walking||shifting||now-lookAtTime<90;
 if(active){
   if(now-lastMotion>470){panStart=now;lastMotionFrame=0;panLoad=slowFrames>=4?4:0}
   lastMotion=now;
   if(lastMotionFrame&&now>lastMotionFrame){
     const ms=now-lastMotionFrame;
     if(ms>53&&ms<650)panLoad=Math.min(12,panLoad+1);
     else if(ms>34&&ms<=53&&panLoad<2)panLoad=Math.min(2,panLoad+.5)
   }
   lastMotionFrame=now
 }else lastMotionFrame=0;
 const moving=now-lastMotion<450;
 idleQuality=moving&&playhouse.quality===0;fitBuffer(moving)
}


function calcCamera(){
 // Match the proscenium at the entrance, widen continuously into a walking lens.
 const frame=2*Math.atan(Math.max(.842105/aspect,.404))/rad;
 const walkLens=clamp(2*Math.atan(Math.tan(43.8*rad)/aspect)/rad,47,74);
 const progress=clamp((frame*(Math.pow(5.62/Math.max(-pos.y,1),.69)-1))/Math.max(.1,walkLens-frame),0,1);
 const turn=THREE.MathUtils.smoothstep(1-Math.cos(yaw),.03,.59);
 const look=THREE.MathUtils.smoothstep(Math.abs(pitch+.044),.10,.6);
 fov=frame+(walkLens-frame)*Math.max(progress,turn,look);
 const mixes=amount*amount*(3-2*amount);
 let h=yaw,v=pitch,f=fov*freeZoom;f*=1-clamp((-pitch-.75)/.6,0,1)*.116;
 const vertical=aspect<=1;
 if(focal&&mixes>0){
   const dir=focal.v.clone().sub(pos);
   h+=short(Math.atan2(dir.x,dir.y)-yaw)*mixes;
   v+=(Math.atan2(dir.z,Math.hypot(dir.x,dir.y))-v)*mixes;
   let span=({clock:1.18,fan:1.55,cctv:.955,hook:1.05})[focal.id]||focal.size*7;
   if(vertical)span*=Math.max(1.08,.71/aspect);
   let field=clamp(2*Math.atan(span/(2*dir.length()))/rad,11,vertical?87:74);
   f+=(field-f)*mixes;
 }
 camera.position.copy(pos);
 if(drawerBlend>0||detail[focal?.id])[h,v,f]=propView(mixes)
 if(focal?.id==='mirror'&&mixes>0){
   const dest=new V(-2.18-.128*glass.share.value,-2.79,1.58);
   camera.position.lerp(dest,mixes);
   let diff=focal.v.clone().sub(camera.position);
   h=yaw+short(Math.atan2(diff.x,diff.y)-yaw)*mixes;
   v=pitch+(Math.atan2(diff.z,Math.hypot(diff.x,diff.y))-pitch)*mixes;
   const target=vertical?Math.max(70,2*Math.atan(.421/(1.53*aspect*.815))/rad):Math.min(64,Math.max(height<=540?60:55,2*Math.atan(.422/(1.53*aspect*.414))/rad));
   f=fov*freeZoom+(target-fov*freeZoom)*mixes
 }
 if(focal?.id==='computer'&&mixes>0)[h,v,f]=terminal.cameraMove(mixes);
 camera.position.z+=reduced?0:Math.sin(track*9.2)*.007*(1-mixes);
 camera.rotation.order='ZXY';camera.rotation.set(PI/2+v,0,-h,'ZXY');
 camera.fov=f;camera.aspect=aspect;
 if(mixes>0&&focal?.id!=='case'&&focal?.id!=='computer')camera.setViewOffset(width,height,0,height*(focal.id==="plant"?plantCare.shift():vertical?.232:height<=540?.184:.158)*mixes,width,height);
 else camera.clearViewOffset();
 camera.updateProjectionMatrix();camera.updateMatrixWorld(true)
}
// Soft leaf silhouettes follow the afternoon breeze across the plaster.
function foliage(){
 let seed=5729;const rand=()=>((seed=16807*seed%2147483647)/2147483647);
 let cv=document.createElement('canvas');cv.width=768;cv.height=896;let g=cv.getContext('2d');
 g.strokeStyle='#fff';g.lineCap='round';g.fillStyle='#fff';
 function twig(x,y,len,a,n){
   const X=x+len*Math.cos(a),Y=y+len*Math.sin(a);
   g.beginPath();g.lineWidth=Math.max(1,n*1.25);g.moveTo(x,y);g.quadraticCurveTo(x+(X-x)*.5+rand()*9,y+(Y-y)*.45-7,X,Y);g.stroke();
   if(n>0){twig(X,Y,len*(.58+.36*rand()),a-.18-.39*rand(),n-1);twig(X,Y,len*(.57+.31*rand()),a+.16+.49*rand(),n-1)}
   else for(let k=0;k<9;k++){
    const A=a+(rand()-.5)*3,dist=rand()*67;g.beginPath();g.ellipse(X+Math.cos(A)*dist,Y+Math.sin(A)*dist,12+14*rand(),5+6*rand(),A,0,TAU);g.fill()
   }
 }
 twig(45,-28,164,1.03,4);twig(738,95,150,2.38,4);twig(-23,601,152,-.33,4);
 const out=document.createElement('canvas');out.width=cv.width;out.height=cv.height;const ctx=out.getContext('2d');
 ctx.filter='blur(9px)';ctx.drawImage(cv,0,0);const tex=new THREE.CanvasTexture(out);
 const mat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,uniforms:{map:{value:tex},clock:{value:0},power:{value:1}},
 vertexShader:'varying vec2 q;void main(){q=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:'uniform sampler2D map;uniform float clock;uniform float power;varying vec2 q;void main(){vec2 p=q+vec2(.01*sin(clock+q.y*7.)+.006*sin(1.6*clock+q.x*21.),.006*cos(.84*clock+q.y*18.+q.x*7.));float a=texture2D(map,p).a*power*.172;gl_FragColor=vec4(.135,.152,.18,a);}'});
 const obj=new THREE.Mesh(new THREE.PlaneGeometry(1.715,2.78),mat);
 obj.position.set(-2.162,-1.222,2.412);obj.rotation.x=PI*.5;obj.raycast=()=>{};scene.add(obj);return mat.uniforms
}
const leaves=foliage();
let sound=null;
function audioOn(){
 if(!window.AudioContext)return;
 if(!sound){
  const a=entrySound||new AudioContext(),master=a.createGain();master.gain.value=0;master.connect(a.destination);
  const buffer=a.createBuffer(1,a.sampleRate*4,a.sampleRate),u=buffer.getChannelData(0);
  for(let i=0;i<u.length;i++)u[i]=2*Math.random()-1;
  const white=a.createBufferSource(),filter=a.createBiquadFilter(),air=a.createGain();filter.type='lowpass';filter.frequency.value=330;
  white.buffer=buffer;white.loop=true;white.connect(filter).connect(air).connect(master);air.gain.value=.16;white.start();
  const hum=a.createOscillator(),vol=a.createGain();hum.frequency.value=57;vol.gain.value=.012;hum.connect(vol).connect(master);hum.start();
  sound={a,master,filter,air,enabled:false}
 }
 sound.a.resume().catch(()=>{});sound.enabled=!sound.enabled;sound.master.gain.setTargetAtTime(sound.enabled?.76:0,sound.a.currentTime,.055);
 $('#waves').setAttribute('d',sound.enabled?'M16 8q4 4 0 8m3-11q7 7 0 14':'m16 10 5 5m0-5-5 5');
 $('#sound').classList.toggle('active',sound.enabled);$('#sound').setAttribute('aria-pressed',sound.enabled)
}
function noise(hz=650,vol=.03,dur=.05){if(terminal.active)return;
 if(!sound?.enabled||document.hidden)return;
 const {a,master}=sound,o=a.createOscillator(),g=a.createGain(),s=a.currentTime;
 o.type='triangle';o.frequency.setValueAtTime(hz,s);o.frequency.exponentialRampToValueAtTime(hz*.45,s+dur);
 o.connect(g).connect(master);g.gain.setValueAtTime(.0001,s);g.gain.linearRampToValueAtTime(vol,s+.002);g.gain.exponentialRampToValueAtTime(.0001,s+dur);
 o.start();o.stop(s+dur+.02)
}
function toast(txt){clearTimeout(toaster);$('#toast').textContent=txt;$('#toast').className='visible';toaster=setTimeout(()=>$('#toast').className='',1600)}
function guide(on){clearTimeout(guideTime);$('#guide').classList.toggle('visible',on);if(on)guideTime=setTimeout(()=>guide(false),5200)}
function hideLabel(){tag.style.display='none';can.classList.remove('hot')}
let labelKey="",tagHalf=0;
function label(k,x,y){
 if(!k||observed||gesture||joy||!pinsShown&&touch)return hideLabel();
 const labelId=k+String(locked||(!hover&&!touch))+width+':'+height;
 if(labelId!==labelKey||tag.style.display!=='block'){
 labelKey=labelId;
 tag.textContent='◇　'+({case:'案件白板',computer:'电脑',drawer:'抽屉',flyer:'广告单',key:'钥匙'}[k]||aimFor.get(k)?.title||actuators[k]?.[1]||'');
 if(locked||(!hover&&!touch))tag.textContent+='  ·  E';
 tag.style.display='block';tagHalf=tag.offsetWidth/2;}
 tag.style.left=clamp(x-tagHalf,8,width-tagHalf*2-8)+'px';tag.style.top=(y<65?y+25:y-54)+'px';can.classList.add('hot')
}
let pinsShown=true;
function nearest(x,y){const k=intersectTarget(x,y);return inReach(k)?k:null}

function visibleHit(hit){
  for(let o=hit.object;o;o=o.parent)if(!o.visible)return false;
  return true
}
function objectUnder(x,y){
  mouse.set(x*2/width-1,1-y*2/height);ray.setFromCamera(mouse,camera);
  const hit=ray.intersectObjects(scene.children,true).find(visibleHit);if(!hit)return null;
  for(let o=hit.object;o;o=o.parent)if(index.has(o.name)){
    const id=index.get(o.name);
    if(id==='rightBlind'){
      const p=hit.point;
      if(p.z<1.098||p.z>2.977||p.y>-.8||p.y<-2.81||p.y<-1.805&&p.z<2.14)return null;
    }
    return id
  }
  if(hit.point.y>0&&Math.abs(hit.point.y-camera.position.y)>.00001){
    const u=-camera.position.y/(hit.point.y-camera.position.y);
    const px=camera.position.x+u*(hit.point.x-camera.position.x);
    const pz=camera.position.z+u*(hit.point.z-camera.position.z);
    if(px>-.72&&px<1.73&&pz>.97&&pz<2.85)return 'blinds'
  }
  return null
}
const smallTargets=new Set(['portrait','letter','plant','radio','oil','badge','honor','cctv','fan','clock','drawer','lampStory','ledger','key','flyer','hook']);
function intersectTarget(x,y){
  const direct=objectUnder(x,y);
  if(direct&&inReach(direct)&&!['blinds','rightBlind','filesStory'].includes(direct))return direct;
  // A tap in the spaces between the stems still selects the same plant.
  // The base has to be visible, and other foreground objects take priority.
  if(!direct||direct==='rightBlind'){
    const flower=aimFor.get('plant');
    if(flower?.show&&inReach('plant')){
      const base=flower.v.clone(),tip=base.clone();tip.z+=.178;
      if(ray.ray.distanceSqToSegment(base,tip)<.0042 && objectUnder(flower.u,flower.w)==='plant')return 'plant';
    }
  }
  // The centre of a metal keyring, like the gaps in a fan grille, is empty
  // geometry. Verify the ray crosses the visible item's local footprint.
  if(drawerMode&&inReach('key')&&nodes.KeyRing){
    const r=ray.ray.clone().applyMatrix4(new THREE.Matrix4().copy(nodes.KeyRing.matrixWorld).invert());
    const d=(.003-r.origin.z)/r.direction.z;
    if(d>0&&Number.isFinite(d)){
      const p=r.at(d,new V());
      if(Math.hypot(p.x+.002,p.y-.033)<.025||Math.hypot(p.x+.008,p.y-.002)<.026){
        const charm=nodes['Worn charm'].localToWorld(new V(0,0,.008)).project(camera);
        if(objectUnder((1+charm.x)*width/2,(1-charm.y)*height/2)==='key')return 'key'
      }
    }
  }
  // A little tolerance for thin edges and holes in the fan grille. Always
  // confirm a second actual line of sight, never activate through furniture.
  let best=null,limit=touch?21:11;
  for(const m of memories){
    if(!m.show||!smallTargets.has(m.id)||!inReach(m.id))continue;
    const d=Math.hypot(x-m.u,y-m.w);
    if(d<limit){limit=d;best=m}
  }
  if(best){
    if(objectUnder(best.u,best.w)===best.id)return best.id;
    if(best.id==='fan'||best.id==='key'){
      for(const dx of [-4,4])if(objectUnder(best.u+dx,best.w)===best.id)return best.id
    }
  }
  return direct
}
function updatePins(){
 for(const m of memories){
   let p=m.p.copy(m.v);
   if(m.id==='case'&&inReach('case')){
     const dir=camera.getWorldDirection(new V());
     if(dir.y>.01){
       const d=(m.v.y-camera.position.y)/dir.y;
       if(d>0){
         p.x=clamp(camera.position.x+dir.x*d,-.795,.04);
         p.z=clamp(camera.position.z+dir.z*d,.805,1.395);
       }
     }
   }
   p.project(camera);m.u=(1+p.x)*width/2;m.w=(1-p.y)*height/2;
   m.show=p.z>0&&p.z<1&&m.u>13&&m.u<width-13&&m.w>14&&m.w<height-14;
   if(m.show&&['clock','mirror'].includes(m.id)&&pos.y>-1.25)m.show=false;
   
   if(!inReach(m.id))m.show=false;
   if(m.show&&m.id==='hook'&&pos.x<-2.797)m.show=false;
   m.el.hidden=!m.show;m.el.style.display=m.show?'grid':'none';
   if(m.show){m.el.style.left=m.u+'px';m.el.style.top=m.w+'px'}
 }
 if((!touch||hover||locked)&&!gesture){
  let x=hover?.x??width/2,y=hover?.y??height/2;
  aimed=nearest(x,y);
  if(hover||locked)label(aimed,x,y);
  else hideLabel()
 }
}
function act(k,px,py){
 if(officeCase.active||receiver.active||!k||observed||!inReach(k))return;
 
 if(window.stageCover||playhouse.suspended||terminal.active)return;
 cuePending=true;pencil.confirm(k,px,py);
 if(k==='radio'){receiver.open();return}
 if(k==='drawer'){openDrawer(true);return}
 const target=aimFor.get(k);
  const m=k==='mirror'&&playhouse.canReturnToMirror()?mirrorSummer:target;
 if(m){
  guide(false);hideLabel();hover=null;observed=m;focal=m;
  if(m.id==='case'){officeCase.enter();return}
  if(m.id==='computer'){terminal.enter();return}
  lampSwitch.hidden=m.id!=='lampStory';lampSwitch.textContent=controls.lamp?'关灯':'开灯';if(m.id==='filesStory')controls.files=1;
  if(m.id==='mirror'){glass.surface.value=0;glass.appear.value=0;glass.share.value=0;glass.memoryShade.value=0}
  releaseAll();if(document.pointerLockElement)document.exitPointerLock();
  target.seen=true;target.el.classList.add('read');$('#title').textContent=m.title;
  stage=0;if(m.id!=="plant")writeChapter();
  main.classList.add('reading');sheet.setAttribute('aria-hidden','false');if(m.id==='plant')plantCare.open();else copy.focus({preventScroll:true});refresh=true;return
 }
 if(k in controls){controls[k]=1-controls[k];noise(k==='drawer'||k==='files'?200:790,.05,.091);refresh=true}
}
function closeMemory(){
 if(!observed)return;
 if(observed.summer&&playhouse.hasRead(mirrorSummer.title,mirrorSummerText)){cueOn=false;cuePhase=0}
 if(observed.id==='plant')plantCare.leave();window.inkForget($('#prose'));if(observed.id==='filesStory')controls.files=0;lampSwitch.hidden=true;observed=null;sheet.classList.remove('deskReading');main.classList.remove('reading');sheet.setAttribute('aria-hidden','true');can.focus({preventScroll:true});refresh=true
}
$('.return').onclick=closeMemory;
sheet.addEventListener('click',e=>{if(e.target===sheet)closeMemory()});
$('#help').onclick=()=>guide(!$('#guide').classList.contains('visible'));
$('#reset').onclick=()=>{spawn();guide(false)};
$('#eye').onclick=function(){pinsShown=!pinsShown;pins.hidden=!pinsShown;this.classList.toggle('active',pinsShown);this.setAttribute('aria-pressed',pinsShown);refresh=true};
$('#full').onclick=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>toast('可使用浏览器全屏模式'));
if(!document.fullscreenEnabled)$('#full').style.display='none';
let mutedByUser=false;$('#sound').onclick=()=>{audioOn();mutedByUser=!sound?.enabled};
// Navigation and recognition share a single gesture. Never pick geometry on touch-down.
let tapAfter=0,lookAtTime=-Infinity;
function reserveTurn(ms=125){
  tapAfter=performance.now()+ms;
  if(gesture?.finger)gesture.blockTap=true;
}
function captureFinger(node,id){
  try{node.setPointerCapture(id)}catch{}
}
function stopStick(){
 if(joy!==null)reserveTurn();
 joy=null;joystick.x=joystick.y=0;stick.querySelector('span').style.transform='translate(-50%,-50%)'
}
function releaseAll(){
 keys.clear();speed.x=speed.y=0;stopStick();gesture=null;can.classList.remove('hold')
}
function pushStick(e){
 if(joy!==e.pointerId)return;
 const box=stick.getBoundingClientRect(),r=box.width*.326;
 const x=e.clientX-(box.x+box.width*.5),y=e.clientY-(box.y+box.height*.5),len=Math.max(.001,Math.hypot(x,y));
 const m=clamp((len/r-.09)/.91,0,1);joystick.x=x/len*m;joystick.y=-y/len*m;
 stick.querySelector('span').style.transform='translate(-50%,-50%) translate('+(joystick.x*r)+'px,'+(-joystick.y*r)+'px)';
}
stick.onpointerdown=e=>{
 if(joy!==null||observed||drawerMode||playhouse.suspended||window.stageCover)return;
 if(e.pointerType==='touch'){reserveTurn();playhouse.endHints()}
 guide(false);joy=e.pointerId;captureFinger(stick,joy);pushStick(e);e.preventDefault()
};
stick.onpointermove=pushStick;
stick.onpointerup=stick.onpointercancel=stick.onlostpointercapture=e=>{if(e.pointerId===joy)stopStick()};
function look(dx,dy,s){
 yaw+=dx*s*playhouse.gain;pitch=clamp(pitch-dy*s*playhouse.gain,-1.418,1.38);refresh=true;hover=null;hideLabel()
}
function pointerDown(e){
 if(officeCase.active||observed||receiver.active||terminal.active||e.button>0||window.stageCover||playhouse.suspended)return;
 const finger=e.pointerType==='touch';
 if(gesture){if(finger)reserveTurn();return}
 guide(false);
 if(locked&&!finger){act(nearest(width/2,height/2));return}
 if(finger&&!touch){touch=true;main.classList.add('touch');size()}
 const control=finger&&e.target.closest?.('#tools button,#trace');
 if(!control&&!finger)can.focus({preventScroll:true});
 gesture={id:e.pointerId,x:e.clientX,y:e.clientY,sx:e.clientX,sy:e.clientY,
   finger,control,at:e.timeStamp,travel:0,blockTap:finger&&(!e.isPrimary||joy!==null||performance.now()<tapAfter||Math.hypot(speed.x,speed.y)>.14),
   moved:false,item:finger?null:nearest(e.clientX,e.clientY)};
 hover=null;aimed=null;
 if(!finger){refresh=true;if(gesture.item)pencil.press(gesture.item,e.clientX,e.clientY)}
 captureFinger(e.currentTarget,e.pointerId);can.classList.add('hold');hideLabel();e.preventDefault()
}
function fingerSample(g,e){
 let dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!dx&&!dy)return;
 g.travel+=Math.hypot(dx,dy);
 g.x=e.clientX;g.y=e.clientY;
 if(!g.moved){
   dx=g.x-g.sx;dy=g.y-g.sy;
   // Final displacement, cumulative distance and coalesced movement are all significant.
   if(Math.hypot(dx,dy)<4.5&&g.travel<10)return;
   g.moved=true;g.blockTap=true;playhouse.endHints();
 }
 if(!drawerMode){
   lookAtTime=performance.now();
   look(dx,dy,2.14/Math.min(660,width)*freeZoom)
 }
}
function pointerMove(e){
 if(observed||locked)return;
 if(!gesture){
  if(e.pointerType==='mouse'){hover={x:e.clientX,y:e.clientY};refresh=true}return
 }
 if(e.pointerId!==gesture.id)return;
 const g=gesture;
 if(g.finger){
   const packet=e.getCoalescedEvents?.();
   if(packet)for(const sample of packet)fingerSample(g,sample);
   fingerSample(g,e);return
 }
 if(Math.hypot(e.clientX-g.sx,e.clientY-g.sy)>4)g.moved=true;
 if(g.moved&&g.item){pencil.cancel();pencil.hide();g.item=null;refresh=true}
 if(g.moved&&!drawerMode)look(e.clientX-g.x,e.clientY-g.y,2.46/Math.min(width,920)*freeZoom);
 g.x=e.clientX;g.y=e.clientY
}
function pointerUp(e){
 if(gesture?.id!==e.pointerId)return;
 const g=gesture,up=e.type==='pointerup';
 if(g.finger&&up)fingerSample(g,e);
 gesture=null;can.classList.remove('hold');refresh=true;
 if(g.finger){
   if(g.moved||!up){reserveTurn();pencil.cancel();return}
   if(g.blockTap||joy!==null||e.timeStamp-g.at>360||observed||window.stageCover||playhouse.suspended)return;
   if(g.control){if(g.control.contains(document.elementFromPoint(e.clientX,e.clientY)))g.control.click();return}
   if(g.hud)return;
   const picked=nearest(g.sx,g.sy);
   if(!picked)return;
   if(Math.hypot(g.x-g.sx,g.y-g.sy)>1&&nearest(g.x,g.y)!==picked)return;
   act(picked,e.clientX,e.clientY);return
 }
 const picked=g.item||(!g.moved&&nearest(e.clientX,e.clientY));
 if(up&&!g.moved&&picked&&inReach(picked))act(picked,e.clientX,e.clientY);
 else pencil.cancel();
}
function stopSyntheticClick(e){if(e.cancelable)e.preventDefault()}
for(let el of [can,...memories.map(m=>m.el)]){
 el.onpointerdown=pointerDown;el.onpointermove=pointerMove;el.onpointerup=el.onpointercancel=el.onlostpointercapture=pointerUp;
 el.addEventListener('touchend',stopSyntheticClick,{passive:false});
 el.oncontextmenu=e=>e.preventDefault()
}
// The hint key sits under the right thumb. A swipe starting on it also turns the camera.
for(const el of [$('#trace'),$('#tools')]){
 el.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch')return;
  pointerDown(e);if(gesture?.id===e.pointerId)gesture.hud=true
 });
 el.addEventListener('pointermove',e=>{if(e.pointerType==='touch')pointerMove(e)});
 for(const name of ['pointerup','pointercancel','lostpointercapture']){
  el.addEventListener(name,e=>{if(e.pointerType==='touch')pointerUp(e)})
 }
 el.addEventListener('touchend',stopSyntheticClick,{passive:false});
}
document.addEventListener('pointerdown',e=>{
 if(e.pointerType==='touch'&&gesture?.finger&&e.pointerId!==gesture.id)gesture.blockTap=true
},true);


can.onwheel=e=>{if(observed||drawerMode)return;e.preventDefault();freeZoom=clamp(freeZoom*Math.exp(e.deltaY*.00094),.43,1.05);refresh=true};
document.addEventListener('pointerlockchange',()=>{locked=document.pointerLockElement===can;hover=null;refresh=true;releaseAll()});
document.addEventListener('mousemove',e=>{if(locked&&!observed)look(e.movementX,e.movementY,.00222*freeZoom)});
document.addEventListener('pointerlockerror',()=>toast('按住鼠标拖动也能转头'));

main.addEventListener('pointerout',e=>{
 if(gesture||locked||e.pointerType!=='mouse')return;
 if((e.target===can||e.target.closest?.('.pin'))&&e.relatedTarget!==can&&!e.relatedTarget?.closest?.('.pin')){
   hover=null;aimed=null;refresh=true;hideLabel();
 }
});
function freeLook(){
 if(locked){document.exitPointerLock();return}
 if(can.requestPointerLock)try{can.requestPointerLock()?.catch(()=>toast('按住鼠标拖动也能转头'))}catch{toast('按住鼠标拖动也能转头')}
 else toast('按住鼠标拖动转头')
}
window.addEventListener('keydown',e=>{
 if(officeCase.active||window.stageCover||playhouse.suspended)return;
 if(observed){
  if(observed.id==='plant'&&plantCare.key(e))return;
  if(terminal.active){terminal.keys(e);return}
  if(observed.chapters&&['Space','KeyE','Enter','ArrowRight'].includes(e.code)&&document.activeElement!==$('.return')){e.preventDefault();if(!e.repeat)advance();return}
  if(observed.chapters&&e.code==='ArrowLeft'){e.preventDefault();if(!e.repeat)previousLeaf();return}
  if(['Escape','KeyE'].includes(e.code)){e.preventDefault();if(!e.repeat)closeMemory()}
  if(e.code==='Tab'){e.preventDefault();(document.activeElement===copy?(observed.chapters?$('#advance'):$('.return')):(document.activeElement===$('#advance')?$('.return'):copy)).focus({preventScroll:true})}
  return
 }
 if(e.metaKey||e.ctrlKey||e.altKey)return;
 if(['KeyW','KeyA','KeyS','KeyD','ShiftLeft','ShiftRight','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.code)){e.preventDefault();keys.add(e.code);guide(false);hover=null;return}
 if(e.repeat)return;
 if(drawerMode){if(e.code==='Escape'||e.code==='KeyR')openDrawer(false);else if(e.code==='KeyE')act(hover&&!locked?nearest(hover.x,hover.y):nearest(width/2,height/2)||'flyer');return}
 if(e.code==='KeyE'){guide(false);act(hover&&!locked?nearest(hover.x,hover.y):nearest(width/2,height/2))}
 if(e.code==='KeyF')freeLook();
 if(e.code==='KeyH')$('#eye').click();
 if(e.code==='KeyR')$('#reset').click();
 if(e.code==='Escape')playhouse.open('pause')
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('blur',releaseAll);
document.addEventListener('visibilitychange',()=>{releaseAll();if(document.hidden)sound?.a.suspend();else if(sound?.enabled)sound.a.resume();refresh=true});
window.addEventListener('resize',size);
let prevSec=-1;
let budgetMode=0, lastSample=0, pressure=0;
function adaptRender(now){
 // Back off only after sustained GPU misses. Input and story timers are independent.
 if(lastSample && now>lastSample&&now-lastSample<20000){
   const elapsed=now-lastSample;
   if(elapsed>155)pressure+=elapsed>480?2:1;else pressure=Math.max(0,pressure-1);
   if(pressure>=5&&budgetMode<2){
     budgetMode++;pressure=0;size();
   }
 }
 lastSample=now;
}

// On a tiled GPU avoid queuing full room frames behind the one currently
// in flight. Polling with a zero timeout lets input and text run immediately.
const roomGL=renderer.getContext();
let fence=null,submitted=0,slowFrames=0,idleQuality=0,lastReflection=0,shadowTime=-1e5;
const canFence=!!roomGL.fenceSync;
function readyRoom(now){
 if(!fence)return true;
 const status=roomGL.clientWaitSync(fence,0,0);
 if(status===roomGL.TIMEOUT_EXPIRED&&now-submitted<1250)return false;
 roomGL.deleteSync(fence);fence=null;
 if(touch&&now-submitted>54&&now-submitted<950){
   if(now-lastMotion<400)panLoad=Math.min(12,panLoad+2);
   slowFrames=Math.min(8,slowFrames+1)
 }else if(now-submitted<33)slowFrames=Math.max(0,slowFrames-1);
 return true
}
function roomSent(now){
 if(canFence&&!roomGL.isContextLost()){
    fence=roomGL.fenceSync(roomGL.SYNC_GPU_COMMANDS_COMPLETE,0);submitted=now;
    roomGL.flush()
 }
}
can.addEventListener('webglcontextlost',()=>{fence=null});
can.addEventListener('webglcontextrestored',()=>{lastEye=null;refresh=true;renderer.shadowMap.needsUpdate=true});
if(THREE.DefaultLoadingManager)THREE.DefaultLoadingManager.onLoad=()=>{lastEye=null;refresh=true};
// Check the existing ending gate once on returning to free exploration.
let cuePending=true,cueOn=false,cuePhase=0;
function updateMirrorCue(dt){
 if(observed||amount||drawerMode||drawerBlend||terminal.active||officeCase.active||playhouse.suspended){
   cuePending=true
 }else if(cuePending){
   cuePending=false;
   cueOn=playhouse.canReturnToMirror()&&!playhouse.hasRead(mirrorSummer.title,mirrorSummerText)
 }
 const target=cueOn?1:0;
 if(cuePhase!==target){
   cuePhase=reduced?target:clamp(cuePhase+(cueOn?dt/3.2:-dt/.75),0,1)
 }
 // Restore the normal lighting as the original epilogue takes over.
 const fade=focal?.summer?1-amount:1;
 return cuePhase*cuePhase*(3-2*cuePhase)*fade
}
function frameLoop(now){
 requestAnimationFrame(frameLoop);if(document.hidden)return;
 const dt=clamp((now-lastTime)*.001,.001,.096);lastTime=now;t+=dt;
 if(document.body.classList.contains("needsRotation")||officeCase.showing||receiver.active)return;if(playhouse.freeze())return;
 if(terminal.active&&amount===1&&!refresh)return;
 if(!observed&&!drawerMode&&!window.stageCover&&!playhouse.suspended)stepMotion(dt);
 let moving=false;
 if(amount!==(observed?1:0)){
  amount=reduced?(observed?1:0):clamp(amount+(observed?1:-1)*dt/(focal?.id==='case'?1.06:.62),0,1);
  if(!amount){if(focal?.id==='rightBlind')for(let n=0;n<34;n++)nodes['Slat'+(100+n)].rotation.x=.69;focal=null}refresh=true
 }
 for(const k in controls){
  const diff=controls[k]-anim[k];
  if(!diff)continue;
  anim[k]=Math.abs(diff)<.005||reduced?controls[k]:anim[k]+diff*(1-Math.exp(-9*dt));moving=true;
  if(k==='drawer'&&pos.x>1.74&&pos.x<2.57&&pos.y>-2.595&&pos.y<-1.97)pos.y=Math.min(pos.y,-2.25-.34*anim.drawer)
 }
 animateProps(dt,moving);plantCare.step(dt);
 if(moving){
  for(let i=0;i<40;i++)nodes['Slat'+String(i).padStart(2,'0')].rotation.x=.16+anim.blinds*1.16;
  nodes.Drawer.position.y=-1.99-.34*anim.drawer;nodes.ArchiveDoorL.rotation.z=-1.55*anim.files;nodes.ArchiveDoorR.rotation.z=1.55*anim.files;
 }
 const dark=updateMirrorCue(dt);
 if(moving||dark!==glass.night.value){
  updateLights(anim.lamp,anim.wall,anim.blinds,dark);
  leaves.power.value=(1-anim.blinds*.88)*(1-dark);refresh=true
 }
 updateGlass(dt);
 const sec=Math.floor(t),reading=!!observed&&amount===1;
 if(prevSec!==sec){
   prevSec=sec;nodes.ClockSecond.rotation.y=sec*PI/30;
   noise(sec%2?898:1040,observed?.id==='clock'?.054:.012,.038);
   if(!reading||observed.id==='clock')refresh=true
 }
 if(sound?.enabled){sound.air.gain.value=.109+.014*Math.sin(t*.72)+(observed?.id==='fan'?.09:0);sound.filter.frequency.value=350+36*Math.sin(t*.69)}
 // Do not redraw static close-ups for text changes. Active mechanisms, moving
 // camera, clock, mirror and plant explicitly request their next frame.
 const manual=refresh,fan=observed?.id==='fan',elapsed=now-lastRender;
 const idleGap=reading?(fan?60:Infinity):touch?(slowFrames>2?158:88):budgetMode===2?420:budgetMode===1?100:45;
 const motionGap=touch?(playhouse.quality===2?32:23):12;
 const restore=touch&&idleQuality&&now-lastMotion>=450;
 if(!readyRoom(now))return;
 if(!restore&&(manual?elapsed<motionGap:reduced||elapsed<idleGap))return;
 if(touch)mobileResolution(now);
 if(!reduced){
  leaves.clock.value=t*.69;
  nodes.FanRotor.rotation.z=t*9.7;
  let offset=Math.sin(t*.58);
  const lock=focal?.id==='fan'?.5-.5*Math.cos(Math.min(1,amount)*PI):0;
  nodes.FanYaw.rotation.z=(-1.492+.22*offset)*(1-lock)-1.071*lock;
  nodes.FanHead.rotation.x=PI*.5+.127+.234*lock;
 }
 if(!touch&&manual&&!window.stageCover&&!playhouse.suspended&&!observed&&budgetMode<2)adaptRender(now);else lastSample=0;
 lastRender=now;calcCamera();playhouse.camera(dt);reflectOffice();renderer.render(scene,camera);if(officeCase.active)officeCase.load();
 if(!observed&&refresh&&!window.stageCover&&!playhouse.suspended)updatePins();playhouse.updateMarks();
 roomSent(now);
 refresh=false;
}


// Original mono Foley for the archive terminal. Render each sound once, on
// demand. The audio hardware clock handles timing even on a slow WebGL frame.
const pcSound=(()=>{
  'use strict';
  const sr=24000, tau=2*Math.PI, clips=new Map(), voices=new Set();
  let context=null, output=null, limiter=null, enabled=false, muted=false, paused=false;
  let idleTimer=0, lastClick=-1;
  const safe=fn=>(...args)=>{try{return fn(...args)}catch(_){return undefined}};
  const quietly=p=>{if(p&&typeof p.catch==='function')p.catch(()=>{})};
  const ramp=(x)=>Math.min(1,Math.max(0,x));
  function render(id){
    if(clips.has(id))return clips.get(id);
    const duration={boot:.95,tick:.061,error:.297,erase:6.8,done:.69}[id];
    const buffer=context.createBuffer(1,Math.round(duration*sr),sr);
    const pcm=buffer.getChannelData(0);
    let seed=13231+id.length;
    const rand=()=>((seed=seed*16807%2147483647)/2147483647);
    function layer(start,len,write){
      const begin=Math.round(start*sr),count=Math.min(pcm.length-begin,Math.round(len*sr));
      for(let j=0;j<count;j++)pcm[begin+j]+=write(j/sr,j/count);
    }
    function bell(start,len,f0,f1,amp,attack,decay,brilliance=0){
      let phase=0;
      layer(start,len,(t,u)=>{
        phase+=tau*(f0+u*(f1-f0))/sr;
        const env=ramp(t/attack)*Math.exp(-u*decay)*ramp((1-u)*8);
        return amp*env*(Math.sin(phase)+brilliance*(Math.sin(phase*2.008)+.53*Math.sin(phase*3)));
      });
    }
    function air(start,len,hz,amp,attack,decay){
      let a=0,b=0;
      const high=1-Math.exp(-tau*hz/sr),low=1-Math.exp(-tau*hz*.28/sr);
      layer(start,len,(t,u)=>{
        const n=rand()*2-1;
        a+=high*(n-a);b+=low*(n-b);
        return (a-b)*amp*ramp(t/attack)*Math.exp(-decay*u)*ramp((1-u)*10);
      });
    }
    function key(at,level,pitch=1){
      air(at,.023,4200*pitch,.67*level,.0006,6);
      bell(at,.026,1220*pitch,555*pitch,.27*level,.0008,7,.16);
      bell(at+.001,.044,390*pitch,182*pitch,.69*level,.0015,6,.11);
      air(at+.009,.024,1850*pitch,.32*level,.001,6);
    }
    if(id==='boot'){
      // Plastic latch, mains relay and the short degaussing thump.
      key(0,.83,.81);key(.032,.45,1.38);
      bell(.016,.284,139,41,.79,.005,5.9,.14);
      bell(.022,.42,100,99,.27,.016,5.1,.36);
      air(.024,.27,530,.94,.008,5);
      // Flyback whine and fading static, kept below a piercing pitch.
      bell(.057,.152,806,3180,.077,.018,1.25,.035);
      bell(.163,.48,3160,3510,.028,.026,3.1);
      air(.066,.62,6100,.17,.016,4.3);
      for(let j=0;j<18;j++)air(.083+.31*rand(),.002+.008*rand(),5100,.098*rand(),.0003,2.6);
      // Drive motor reaching speed followed by two head alignment clicks.
      bell(.12,.826,67,123,.24,.143,.65,.42);
      bell(.122,.82,201,369,.078,.16,.93,.02);
      air(.145,.804,810,.29,.185,.96);
      key(.595,.33,.69);key(.651,.20,1.12);key(.842,.18,.88);
    }else if(id==='tick'){
      key(0,1,1.11);key(.014,.24,1.58);
    }else if(id==='error'){
      // Two short overlapping descending notes with an inharmonic cabinet tail.
      bell(.000,.169,716,693,.78,.004,2.75,.148);
      bell(.004,.116,710,689,.19,.007,3.5);
      bell(.082,.208,503,486,.89,.004,2.8,.123);
      bell(.086,.206,498,482,.21,.008,3.8);
      bell(.111,.179,747,739,.079,.008,3.9);
    }else if(id==='erase'){
      // Platter, case resonance and irregular clusters of actuator seeks.
      let phase=0, rumble=0;
      layer(0,duration,(t,u)=>{
        const spin=ramp(t/.47)*ramp((duration-t)/.67);
        const hz=71+41*spin+.37*Math.sin(5.21*t)+.16*Math.sin(13.17*t);
        phase+=tau*hz/sr;
        rumble+=.105*(rand()*2-1-rumble);
        const load=.84+.093*Math.sin(3.1*t)+.066*Math.sin(14.35*t);
        const env=ramp(t/.092)*ramp((duration-t)/.27);
        return env*(load*(.42*Math.sin(phase)+.164*Math.sin(phase*2+.41)
          +.071*Math.sin(phase*3+.2)+.034*Math.sin(phase*5))+.19*rumble);
      });
      for(let at=.22;at<6.24;at+=.18+rand()*.34){
        const n=2+Math.floor(rand()*5), rate=.016+rand()*.02, level=.11+rand()*.19;
        for(let j=0;j<n;j++)key(at+rate*j,level*(1-.5*j/n),.6+rand()*.38);
        air(at,.092,1500,.135,.006,3);
      }
      key(6.395,.4,.62);key(6.48,.2,.82);
    }else if(id==='done'){
      bell(0,.334,493.88,493.88,.65,.008,3.4,.081);
      bell(.087,.416,659.26,659.26,.68,.01,3.8,.069);
      bell(.166,.52,830.61,830.61,.59,.013,4.7,.054);
      bell(.17,.49,415.3,415.3,.23,.018,3.8,.035);
    }
    let peak=.0001;
    for(let i=0;i<pcm.length;i++)peak=Math.max(peak,Math.abs(pcm[i]));
    const amplitude={boot:.225,tick:.079,error:.118,erase:.102,done:.141}[id]/peak;
    for(let i=0;i<pcm.length;i++)pcm[i]*=amplitude*ramp((pcm.length-i-1)/96);
    clips.set(id,buffer);
    return buffer;
  }
  function initialize(){
    if(context&&context.state!=='closed'&&output)return true;
    const Ctor=window.AudioContext||window.webkitAudioContext;
    if(!Ctor)return false;
    context=new Ctor();
    const gain=context.createGain();gain.gain.value=0;
    gain.connect(context.destination);
    limiter=gain;
    // Bound the total peak, including several alarms triggered in one frame.
    if(context.createWaveShaper){
      try{
        const shaper=context.createWaveShaper(), curve=new Float32Array(1025);
        for(let i=0;i<curve.length;i++)curve[i]=.29*Math.tanh((i/512-1)/.29);
        shaper.curve=curve;shaper.connect(gain);limiter=shaper;
      }catch(_){}
    }
    output=gain;return true;
  }
  function fade(param,to,seconds){
    const now=context.currentTime,from=param.value;
    param.cancelScheduledValues(now);param.setValueAtTime(from,now);
    param.linearRampToValueAtTime(to,now+seconds);
  }
  function release(v){
    voices.delete(v);
    try{v.node.disconnect();v.gain.disconnect()}catch(_){}
  }
  function halt(v){
    if(v.ending)return;
    v.ending=true;
    try{
      if(context.state==='running'){
        fade(v.gain.gain,0,.004);
        v.node.stop(context.currentTime+.005);
      }else{v.node.stop();release(v)}
    }catch(_){release(v)}
  }
  function stop(id){for(const v of voices)if(!id||id===v.id)halt(v)}
  function play(id,i=0){
    if(!enabled||!context||context.state==='closed'||paused)return;
    if(id==='tick'){
      if(muted||context.currentTime-lastClick<.021)return;
      lastClick=context.currentTime;
    }
    if(id==='error'){
      if(muted)return;
      const live=Array.from(voices).filter(v=>v.id==='error'&&!v.ending);
      if(live.length>=4)halt(live[0]);
    }else if(id!=='tick')stop(id);
    const buf=render(id),node=context.createBufferSource(),gain=context.createGain();
    node.buffer=buf;
    if(id==='error'){
      const k=Math.max(0,Math.min(30,Number(i)||0));
      node.playbackRate.value=1+.0015*k+.004*Math.sin(k*2.3);
      gain.gain.value=1-.005*k;
    }
    node.connect(gain);gain.connect(limiter);
    const v={node,gain,id,ending:false};
    node.onended=()=>release(v);
    node.start(0);voices.add(v);
  }
  return {
    start:safe(()=>{
      clearTimeout(idleTimer);
      if(!initialize())return;
      stop();enabled=true;lastClick=-1;
      output.gain.value=muted?0:1;
      fade(output.gain,muted?0:1,.009);
      if(paused)return;
      // Unlock inside the original tap, before the camera transition.
      if(context.resume)quietly(context.resume());
      const unlock=context.createBufferSource();
      unlock.buffer=context.createBuffer(1,1,context.sampleRate);
      unlock.connect(output);unlock.onended=()=>unlock.disconnect();unlock.start(0);
    }),
    boot:safe(()=>play('boot')),
    tick:safe(()=>play('tick')),
    error:safe(i=>play('error',i)),
    cut:safe(()=>stop('error')),
    erase:safe(()=>{stop('error');play('erase')}),
    done:safe(()=>{stop('erase');play('done')}),
    mute:safe(value=>{muted=!!value;if(output&&enabled)fade(output.gain,muted?0:1,.013)}),
    pause:safe(value=>{
      paused=!!value;
      if(!context||!enabled)return;
      if(paused&&context.suspend)quietly(context.suspend());
      else if(!paused&&context.resume)quietly(context.resume());
    }),
    end:safe(()=>{
      enabled=false;lastClick=-1;
      if(!context)return;
      stop();fade(output.gain,0,.005);
      clearTimeout(idleTimer);
      // Reuse just one suspended context across entries on iOS.
      idleTimer=setTimeout(safe(()=>{
        if(enabled)return;
        for(const v of voices)release(v);
        if(context.suspend&&context.state!=='closed')quietly(context.suspend());
      }),28);
    })
  };
})();

// Local story state only. No data leaves the page.
const terminal=(()=>{
 const host=$('#pc'),run=$('#run'),box=$('#case'),profile=$('#person'),fields=[...$('#fields').children],face=$('#photo'),choice=$('#confirmPC'),
 yes=$('#chooseA'),other=$('#chooseB'),crash=$('#crash'),meter=$('#progressPC'),ink=$('#inkPC'),pct=$('#pct'),trackBar=$('#trackPC'),
 done=$('#completePC'),lookup=$('#lookup'),ledger=$('#history'),lines=[...ledger.children],leave=$('#pcLeave'),voice=$('#pcVoice'),sub=$('#pcSub');
 const errors=['系統錯誤，操作失敗。','無法取消刪除操作。','檔案存取權限不足。','無法讀取原始資料。','管理員已變更系統設定。','無法執行當前指令。','操作遭拒。','操作遭拒。','操作遭拒。'];
 const fieldCopies=lines.map(x=>[...x.children].map(c=>c.textContent));
 const systemClock=$('#pcTime');
 const pane=[can,$('#tools'),$('#stick'),pins];
 let active=false,completed=false,muted=false,state='',start=0,pausedAt=0,clockSec=-1,progress=-1,raf=0,queue=[],pool=[],lastFocus=null;
 function view(){
   let upright=width<=height;
   const w=upright?Math.min(width*.915,height*.712):Math.min(width*.875,height*1.115);
   const h=upright?Math.min(height*.791,w*1.65):w*.75;
   return {w,h,upright}
 }
 function fit(){
   if(!active)return;
   const {w,h}=view();
   box.style.setProperty('--pcw',w+'px');box.style.setProperty('--pch',h+'px');
   if(state==='errors')for(const win of crash.children)place(win,+win.dataset.num)
 }
 function cameraMove(u){
   const {w}=view(),x=2.14262107,y=-1.3686119;const tx=2.40994209,ty=-1.2606072,tz=1.061925;
   camera.position.set(pos.x+(x-pos.x)*u*(2-u),pos.y+(y-pos.y)*u*(2-u),pos.z+(tz-pos.z)*u+.115*Math.sin(u*PI));
   const a=tx-camera.position.x,b=ty-camera.position.y,c=tz-camera.position.z;
   const desired=Math.atan2(a,b);
   const horiz=yaw+short(desired-yaw)*u;
   const vert=pitch+(Math.atan2(c,Math.hypot(a,b))-pitch)*u;
   const target=2*Math.atan(0.22648000*height/(w*2*0.28831500))/rad;
   const angle=clamp(2*Math.atan(0.22648000*height/(w*2*Math.max(.175,Math.hypot(a,b))))/rad,12,90);
   return [horiz,vert,fov*freeZoom+(angle+(target-angle)*u-fov*freeZoom)*u]
 }
 const show=(el,on)=>{el.style.visibility=on?'visible':'hidden'};
 function change(k){
   state=k;host.dataset.state=k;start=performance.now();
   if(!document.hidden)pausedAt=0;
 }
 function setVolume(){
   voice.setAttribute('aria-pressed',String(!muted));
   $('#pcWaves').setAttribute('d',muted?'m16 9 6 6m0-6-6 6':'M16 8q4 4 0 8m3-11q7 7 0 14');
   pcSound.mute(muted);stageMusic.terminal(muted)
 }
 voice.onclick=()=>{muted=!muted;setVolume();if(!muted)pcSound.tick()};
 function enter(){
   active=true;lastFocus=document.activeElement;guide(false);hideLabel();releaseAll();
   if(document.pointerLockElement)document.exitPointerLock();
   pcSound.start();muted=mutedByUser;setVolume();
   if(sound?.enabled)sound.master.gain.setTargetAtTime(0,sound.a.currentTime,.085);
   host.hidden=false;main.classList.add('inPC');
   pane.forEach(el=>{el.inert=true});
   change('zoom');fit();host.focus({preventScroll:true});
   profile.hidden=completed;lookup.hidden=!completed;
   choice.hidden=meter.hidden=done.hidden=leave.hidden=true;
   sub.textContent=completed?'警員檔案檢索':'警務人員機密檔案';
   other.textContent='否';crash.replaceChildren();
   for(const el of [...fields,face])show(el,true);
   raf=requestAnimationFrame(loop);refresh=true
 }
 function ask(force){
   other.textContent=force?'是':'否';choice.hidden=false;
   change(force?'forced':'ask');
   host.focus({preventScroll:true})
 }
 function errorText(){
   if(!pool.length){
     pool=[...errors];
     for(let j=pool.length-1;j>0;j--){const k=Math.floor(Math.random()*(j+1));[pool[j],pool[k]]=[pool[k],pool[j]]}
   }
   return pool.pop()
 }
 function breakdown(){
   choice.hidden=true;host.focus({preventScroll:true});change('errors');
   queue=Array.from({length:32},(_,i)=>({i,ms:Math.round(4620*(1-Math.pow(1-i/31,2.46))+i*7)}));
   pool=[];queue.shift();fault(0)
 }
 function place(win,i){
   const W=run.clientWidth,H=run.clientHeight,p=face.getBoundingClientRect(),base=run.getBoundingClientRect();
   const photoX=p.left-base.left,photoY=p.top-base.top,tw=win.offsetWidth,th=win.offsetHeight;
   let sx=+win.dataset.sx,sy=+win.dataset.sy,x,y;
   if(i<23){
     let range=photoX-tw-5,min=Math.min(0,range-tw*.12);
     x=i===0?range:Math.min(range,min+(range-min)*sx+(i%4-2)*.015*W);
     y=i===0?H*.37:H*(.17+.53*((i%7)*.144+sy*.14));
     if(i>8&&i%4===0)y=H*(i%8===0?.05:.78);
   }else{
     // Cross the portrait's edge only as the final run of alerts arrives.
     const dy=(i-23)/8;
     x=photoX+p.width-tw+(.01+.052*sx)*W;
     y=photoY-3+dy*(p.height-th+7)
   }
   win.style.left=(100*x/W)+'%';win.style.top=(100*y/H)+'%'
 }
 function fault(i){
   const div=document.createElement('div');div.className='pcWin errWin';
   div.dataset.num=i;div.dataset.sx=Math.random();div.dataset.sy=Math.random();
   div.innerHTML='<div class="winhead"><i></i>系統錯誤</div><div class="errBody"><i>×</i><span></span></div>';
   div.querySelector('span').textContent=i===0?errors[0]:i>28?errors[6]:errorText();
   crash.appendChild(div);place(div,i);pcSound.error(i)
 }
 function displayPercent(n){
   if(n===progress)return;
   progress=n;ink.style.width=n+'%';pct.textContent=n+'%';trackBar.setAttribute('aria-valuenow',String(n));
   fields.forEach((el,j)=>show(el,n<[12,27,43,61,78][j]));
   show(face,n<98)
 }
 function erase(){
   choice.hidden=true;meter.hidden=false;host.focus({preventScroll:true});change('deleting');
   displayPercent(0);pcSound.erase()
 }
 function choose(b){
   if(!['ask','forced'].includes(state))return;
   pcSound.tick();if(state==='ask'&&b===other)breakdown();else erase()
 }
 yes.onclick=()=>choose(yes);other.onclick=()=>choose(other);
 function writeRow(j,n){
   const row=lines[j],old=fieldCopies[j];
   if(row.dataset.written===String(n))return;
   row.dataset.written=String(n);show(row,n>0);
   for(let k=0;k<old.length;k++){
     row.children[k].textContent=old[k].slice(0,Math.max(0,n));
     n-=old[k].length
   }
 }
 function finish(){
   for(let j=0;j<lines.length;j++)writeRow(j,99);
   completed=true;leave.hidden=false;change('finished');
   const mark=aimFor.get('computer');mark.seen=true;mark.el.classList.add('read')
 }
 function search(reopen){
   done.hidden=true;profile.hidden=true;lookup.hidden=false;sub.textContent='警員檔案檢索';
   if(reopen){finish();return}
   for(let j=0;j<lines.length;j++)writeRow(j,0);
   change('search')
 }
 function exit(){
   if(!active||state!=='finished')return;
   pcSound.end();pcSound.pause(false);active=false;change('closed');cancelAnimationFrame(raf);
   if(sound?.enabled)sound.master.gain.setTargetAtTime(.76,sound.a.currentTime,.13);
   main.classList.remove('inPC');stageMusic.terminal(false);host.hidden=true;pane.forEach(el=>{el.inert=false});
   observed=null;hover=null;releaseAll();can.focus({preventScroll:true});refresh=true
 }
 leave.onclick=exit;
 function loop(now){
   if(!active)return;
   raf=requestAnimationFrame(loop);
   if(document.hidden||pausedAt)return;
   let elapsed=Math.max(0,now-start);
   let timecode=Math.floor(t)+300;
   if(timecode!==clockSec){clockSec=timecode;systemClock.textContent=[16+Math.floor(timecode/3600),Math.floor(timecode/60)%60,timecode%60].map(n=>String(n%100).padStart(2,'0')).join(':')}
   switch(state){
    case 'zoom':
      if(amount===1){pcSound.boot();change('boot')}
      break;
    case 'boot':
      if(elapsed>=920){if(completed)search(true);else change('profile')}
      break;
    case 'profile':
      if(elapsed>=2000)ask(false);
      break;
    case 'errors':
      if(elapsed>=5000){pcSound.cut();crash.replaceChildren();ask(true)}
      else while(queue.length&&elapsed>=queue[0].ms)fault(queue.shift().i);
      break;
    case 'deleting':{
      const u=clamp(elapsed/6550,0,1);
      displayPercent(Math.floor(100*(u-.019*Math.sin(u*PI*6))));
      if(elapsed>=6800){displayPercent(100);meter.hidden=true;done.hidden=false;pcSound.done();change('deleted')}
      break
    }
    case 'deleted':
      if(elapsed>=2000)search(false);
      break;
    case 'search':
      for(let j=0;j<lines.length;j++){
        let pos=elapsed-[725,1375,2560,3450,4420][j];
        writeRow(j,clamp(Math.floor(pos/71)+1,0,99))
      }
      if(elapsed>=5140)finish();
      break
   }
 }
 document.addEventListener('visibilitychange',()=>{
  if(!active)return;
  if(document.hidden){pausedAt=performance.now();pcSound.pause(true)}
  else {if(pausedAt)start+=performance.now()-pausedAt;pausedAt=0;pcSound.pause(false)}
 });
 function keys(e){
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   const selecting=state==='ask'||state==='forced',selected=document.activeElement;
   if(e.code==='Tab'||(selecting&&['ArrowRight','ArrowLeft'].includes(e.code))){
     e.preventDefault();let arr=selecting?[yes,other,voice]:state==='finished'?[leave,voice]:[voice];
     const prev=e.shiftKey||e.code==='ArrowLeft',idx=arr.indexOf(selected);
     arr[(idx<0?(prev?arr.length-1:0):(idx+(prev?-1:1)+arr.length)%arr.length)].focus({preventScroll:true});
     return
   }
   if(e.code==='Escape'&&state==='finished'&&!e.repeat)exit();
   if(e.repeat||!['Enter','Space','NumpadEnter'].includes(e.code)||![voice,leave,yes,other].includes(selected))e.preventDefault()
 }
 return {enter,keys,fit,cameraMove,setDone(v){completed=!!v},get done(){return completed},get active(){return active}}
})();

window.addEventListener('resize',terminal.fit);
const cbText={
 intro:[
  '这块白板原先搁在刑侦科，叫张呈软磨硬泡了好些日子，连哄带骗地从张叔手里讨了来。搬上楼那日，恰逢升降机检修，你二人一前一后地抬着这么个庞然大物，磕磕绊绊地爬了三层楼，期间张呈踩了你两脚，你撞了他三回脑袋。谁也没肯同谁道歉。',
  '如今上头密密麻麻地钉满了照片，红线交错纵横，稍有些空当的地方，也叫张呈见缝插针地添上了几笔批注。张呈的字一向写得难看，偌大一个九龙分局，除却他自己，大抵也只剩你认得全了。'],
 liu:[
  '你对刘局长的第一印象其实不坏。警校毕业那年，他亲自来给你们授衔，张呈站在你身侧，趁着底下掌声雷动，偷偷凑过脑袋来同你咬耳朵，说雷淞然，你瞧人家这个头抓得多精神，将来咱俩要是也能混到这个份上，多少得问问人家在哪儿做的头发。',
  '后来你倒当真知道了。','雷龙理发店，洗剪吹八元。'],
 wang:[
  '张呈这人疑心重，查起案来，恨不能将身边人的祖宗十八代一并翻出来盘问个清楚。唯独到了王队长这里，他连笔尖都未曾停顿一下，便在照片底下端端正正地写了三个大字。',
  '你那时还笑话他，说张警官，办案讲究个证据，你凭什么这么笃定？',
  '张呈闻言颇为诧异地抬起头来。','“那是咱师父啊，雷淞然。”'],
 wanted:[
  '你从前很不满意刑侦科这套按姓氏笔画排列的规矩，分明是两个人一道出的勤，一道熬的夜，凭什么回回递上去的报告，张呈的名字都要压你一头？',
  '为此张呈很是大度地让过你几回，趁着张叔不留神，偷偷将打印好的报告抽出来，调换了次序，重新打上一份。',
  '现在再看那些报告，谁的名字在前头，倒也不要紧了。'],
 memo:["那日师父在会上讲了些什么，你早已记不大清了。只还记得张呈叫师父逮了个正着，情急之下试图将纸条攥作一团塞进嘴里，险些叫你活活笑死。","后来三个人究竟吃了些什么呢？","你捏着那张早已泛黄的便笺纸，颇为认真地回想了一番，依稀记得是去了街角的烧腊铺子。师父嫌店里头的冻柠茶太甜，张呈从你碗里夹走了两块烧鹅，你便不依不饶地要他拿三块叉烧来换。师父实在嫌你二人吵闹，索性又掏了十几块钱，单独斩了半只烧鹅，往你们跟前一搁，这才得了片刻清静。","那时候你与张呈的薪水都不高，师父又是个肯惯着徒弟的人，月底手头拮据了，便一左一右地往他办公室里一坐，等着墙上的时针走到十二点。"],
 同事:['你同张呈自然是同事。穿一样的制服，领局里发的薪水，逢年过节也一道留下来加班。','夜里他一翻身，你便晓得他又要踹被子。你也懒得睁眼，摸着被角替他往肩头一掖，接着睡。'],
 同学:['警校同期毕业的合影至今还收在你家里。那日照相，张呈仗着个子高，站在最后一排，趁你不备，偷偷在你脑袋顶上比了两根兔子耳朵。照片隔了半个月才洗出来。你这才晓得，自己那天顶着那对耳朵，神情肃穆地宣了半晌的誓。'],
 搭档:['张呈是个再好不过的搭档，这一点你从不曾否认。局里后来也替你安排过几个得力的年轻人做过你的搭档，勤快，聪明，办起事来比张呈还要周全些。','你同他们相处得都很好，却再没同谁一道下过班。'],
 兄弟:['做兄弟十几年了，这句话你从前讲得极为顺口。求人办事时讲，闯了祸央着人家收拾烂摊子时讲，偶尔张呈当真恼了你，你便腆着张脸凑上前去，揽住他的肩膀，拖长了声调喊他一声好兄弟。','十几年，听起来怪长的。你那时候总以为，往后还有好多个十几年。'],
 last:[
  '你咬着笔帽，颇有些为难地将那几张纸条挨个看了一遍。早年间在警校，教官便时常夸你心思活络，伶牙俐齿，黑的白的到了你嘴里，总能叫你说出一番道理来。',
  '偏偏眼下这么一桩再寻常不过的人物关系，竟叫你搜肠刮肚了半天，也没能寻着一个足够妥帖的词来。'],
 notes:["中午吃什麼？","隨便。","雲吞麵？","昨日吃過了。","燒鵝飯？","太膩。","茶餐廳？","吃膩了。","那你到底想吃什麼？","隨便。"],
 red:"我吃叉燒飯，少汁。你們兩個出去商量，商量好了替我帶一份。",
 docLiu:['九龍分局｜內部調查資料','姓名　劉思維','職務　九龍分局局長','一九七五年　掃黑','一九七八年　掃毒','一九八〇年　掃雷','涉嫌與黑社會組織存在利益往來。'],
 docWang:['姓名　王○○','職務　刑事偵緝科隊長','備註　因公負傷，留院治療。','自己人'],
 docWanted:['WANTED','通緝令','涉案組織　洪興幫','涉案事項　非法交易、行賄及妨礙司法公正。','案件跟進人員','警員　張呈','警員　雷淞然']
};
const caseBoard=(()=>{
 'use strict';
 const root=document.querySelector('#caseBoard'),q=s=>root.querySelector(s),qa=s=>[...root.querySelectorAll(s)];
 const frame=q('#cbFrame'),desk=q('#cbDesk'),scatter=q('#cbScatter'),dialog=q('#cbDialogue'),next=q('#cbNext'),words=q('#cbWords'),turn=q('#cbTurn'),guide=q('#cbGuide'),zoom=q('#cbZoom'),back=q('#cbBack'),labels=q('#cbLabels'),loose=q('#cbLoose'),g=q('#cbDone');
 const faces=qa('.cbPerson'),getFace=id=>faces.find(node=>node.dataset.cb===id);
 const img=id=>getFace(id).querySelector('img').cloneNode();
 const rustle=()=>window.paperRustle?.();
 const clean=x=>String(x).replace(/[&<>"']/g,s=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[s]));
 const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
 const S={step:'home',first:true,links:new Set(),selected:[],custom:null};
 let advance=null,savedFocus=null;
 const titles={intro:'白板',liu:'刘局长',wang:'王队长',wanted:'洪兴帮通缉令',memo:'便签',pairread:'张呈与雷淞然'};
 // Cuttings and negatives under the actual clues.
 const place=(cls,html,x,y,w,h,angle)=>{
   const n=document.createElement('div');n.className=cls;n.innerHTML=html;
   n.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%;transform:rotate('+angle+'deg)';
   scatter.append(n);return n
 };
 // Forms, cuttings and photographic prints. All photographs are existing project assets.
 const sheets=[
 [5.6,9.8,19,31,-10,'STATEMENT','paper'],
 [21,4.5,19.2,31,5,'口供紀錄','letter'],
 [42.7,5.7,18,30,-8,'ARRIVALS','chart'],
 [65,9.6,19.8,35,8,'WANTED','paper'],
 [79.5,7.6,15.2,33,0,'FILE　07','kraft'],
 [27,32,17.6,32,-7,'詢問筆錄','letter'],
 [62.5,35,16,30,5,'紀錄','chart'],
 [8.8,53,21.7,36,-12,'紀錄','kraft'],
 [36.1,55,19.6,34,6,'相片索引','chart'],
 [54.5,56,16.2,37,0,'PIER　07','paper'],
 [73.3,55,20,38,-6,'相片索引','kraft']
 ];
 sheets.forEach(([x,y,w,h,a,t,k],i)=>{
   const table=k==='chart';
   let body='<b>'+t+'</b><div class="cbRule'+(table?' ruled':'')+'">';
   if(!table){
     for(let j=0;j<17;j++){
       const len=(j%6===5?.48:.88)+.12*Math.sin(j*7+i);
       body+='<i style="width:'+Math.round(len*100)+'%;opacity:'+(j%6===5?.56:.95)+';mask-position:'+j*1.72+'cqw 0;background-position:'+j*.73+'cqw 0"></i>';
     }
   }
   place('cbDoc cbPaper '+k,body+'</div>',x,y,w,h,a)
 });
 const cities=getComputedStyle(document.documentElement);
 [[3.5,26,11,12,9,1,'20%'],[41.7,8.4,12.3,12.7,8,4,'35%'],
 [68.4,6,18.5,18.4,-7,2,'74%'],[82.1,19,13.3,14,14,6,'26%'],
 [23,40,12.5,11,7,1,'50%'],[31.4,52.2,10.6,11.8,-12,3,'35%'],
 [86.4,43,10,16.4,-5,4,'80%'],
 [4.4,70,15.6,15,5,6,'76%'],[13,79.3,14.4,13.6,-14,3,'65%'],
 [59.8,62,11.5,14.3,12,4,'20%'],[56.4,77.4,13.6,14.6,-11,1,'30%']
 ].forEach(([x,y,w,h,a,city,pos])=>{
   const im=new Image();im.alt='';im.draggable=false;
   im.src=cities.getPropertyValue('--city'+city).trim().slice(5,-2);
   im.style.objectPosition=pos+' center';
   place('cbNeg','',x,y,w,h,a).append(im)
 });
 [[42.6,6.7,6.3,2.9,-19],[68.8,6,7.4,3.3,-26],[89,19.8,7,3,33],
  [20,75,6.4,2.9,18],[60.3,78,5.4,2.9,-20],[85,44,5,2.7,-46],[88.8,54.5,6,3.3,25]]
 .forEach(a=>place('cbTape','',...a));
 [[22.8,4.2,1.2,5.4,10],[29.5,32,1.2,5.4,-17],[82.1,6.5,1.2,5.5,5],[14,54,1.2,5.3,-1]]
 .forEach(a=>place('cbClip','',...a));
 place('cbPen','碼頭',70.1,27,5.3,4.5,5);
 [[5.9,36],[80.5,7.9],[93.5,33.15],[28.1,43.3],[39.5,55.4],[64.4,64.6],[23,88.4],[9.3,72.5],[22.6,65.53],[74,34.6]]
 .forEach(([x,y])=>{
   const dot=document.createElement('i');dot.className='cbPin';dot.style.left=x+'%';dot.style.top=y+'%';scatter.append(dot)
 });

 q('#cbWantedFaces').append(img('boss'),img('son'));
 function hint(txt='',count=''){
    guide.hidden=!txt;guide.children[0].textContent=txt;
    guide.children[1].textContent=count;guide.children[1].hidden=!count
 }
 function sync(){
   if(!root.hidden&&S.step==='links')draw()
 }
 function quiet(){
    window.inkForget(words);advance=null;dialog.hidden=true;zoom.classList.remove('cbWithText')
 }
 function showPanel(markup=''){
   zoom.innerHTML=markup;zoom.hidden=!markup;
   root.classList.toggle('cbViewing',!!markup);
   frame.inert=!!markup;quiet();hint()
 }
 function say(paragraphs,finalCaption,callback,sub=''){
    let page=0;
    hint();dialog.hidden=false;
    zoom.classList.toggle('cbWithText',!zoom.hidden);
    function show(){
      const title=(titles[S.step]||titles.intro)+(sub?' · '+sub:''),passage=paragraphs[page];
      words.classList.toggle('lmProse',S.step==='memo');
      turn.textContent=page+1>=paragraphs.length?finalCaption:'继续';
      if(window.inkRead)window.inkRead(words,passage,title,advance);
      else words.textContent=passage;
      next.scrollTop=0;words.scrollTop=0;words.dataset.hand="";
    }
    const current=()=>{
      if(current!==advance||root.hidden||dialog.hidden)return;
      rustle();
      if(++page>=paragraphs.length){quiet();callback()}else show()
    };
    advance=current;
    show()
 }
 function readNext(){if(advance&&!window.inkTurn(words))advance()}
 next.onclick=readNext;
 function nameBack(txt){back.firstElementChild.textContent=txt}
 function home(){
   clearDrag();S.step='home';root.classList.remove('cbLinks');showPanel();
   nameBack('返回办公室');sync();root.focus({preventScroll:true})
 }
 function open(){
    if(!root.hidden)return;
    savedFocus=document.activeElement;
    root.hidden=false;home();rustle();
    if(S.first||!playhouse.hasRead('白板',cbText.intro)){
      S.step='intro';S.first=false;frame.inert=true;
      say(cbText.intro,'查看白板',home)
    }
 }
 function close(){
    if(root.hidden)return;
    clearDrag();quiet();root.hidden=true;frame.inert=false;
    if(savedFocus?.isConnected)savedFocus.focus?.({preventScroll:true});
    savedFocus=null
 }
 function leave(){
   rustle();
   const subject=q('.cbSuspect:not([hidden])');
   if(subject){subject.hidden=true;return}
   if(S.step==='home'||S.step==='intro'){close();window.exitCaseRoom?.();return}
   if(S.step==='choice'&&q('#cbWrite')){pick();return}
   if(S.step==='pairread'&&S.custom===null){pick();return}
   if(S.step==='choice'||S.step==='pairread'){linkMode();return}
   home()
 }
 back.onclick=leave;
 function inspect(key){
   if(S.step!=='home')return;
   S.step=key;rustle();nameBack('放回白板');
   const wang=key==='wang',lines=wang?cbText.docWang:cbText.docLiu;
   let cut='<button class="cbScribble" aria-label="辨认涂抹的字迹"><span>自己人</span><svg viewBox="0 0 190 49">';
   for(let i=0;i<6;i++){
     const y=11+5*i;
     cut+='<path d="M'+(i+8)+' '+y+' Q177 '+(y-11)+' 179 '+(y+1)+' L17 '+(51-y)+' Q15 '+(18+i*2)+' 175 '+(33-i*5)+'"/>';
   }
   cut+='</svg></button>';
   const text=wang?'<p>'+lines.slice(0,2).join('<br>')+'</p><hr>'+lines[2]:
      '<h3>'+lines[0]+'</h3><p>'+lines.slice(1,3).join('<br>')+'</p><hr>'+lines.slice(3,6).join('<br>')+'<hr>'+lines[6];
   showPanel('<div class="cbDossier '+(wang?'cbWang':'')+'"><div class="cbPrint cbBigPhoto">'+(wang?cut:'')+'</div><div class="cbPaper cbCard">'+text+'</div></div>');
   q('.cbBigPhoto').prepend(img(key));
   if(!wang){say(cbText.liu,'放回白板',home);return}
   hint('点击照片下方的铅笔字');
   q('.cbScribble').onclick=()=>{
     if(q('.cbRead'))return;
     rustle();q('.cbDossier').insertAdjacentHTML('beforeend','<div class="cbRead">'+cut+'</div>');
     q('.cbRead .cbScribble').setAttribute('aria-label','自己人');
     q('.cbRead .cbScribble').onclick=()=>{q('.cbRead').hidden=!q('.cbRead').hidden};
     q('.cbBigPhoto .cbScribble').onclick=()=>{q('.cbRead').hidden=false};
     say(cbText.wang,'放回白板',home)
   }
 }
 function warrant(){
    if(S.step!=='home')return;
    S.step='wanted';rustle();nameBack('放回白板');
    const a=cbText.docWanted;
    showPanel('<div class="cbWarrant cbPaper"><h3>'+a[0]+'　'+a[1]+'</h3><section><button data-cb-role="boss">洪興幫幫主</button><button data-cb-role="son">太子爺</button><div>'+a.slice(2,4).join('<br>')+'<strong>'+a[4]+'</strong>'+a.slice(5).join('<br>')+'</div></section><button class="cbSuspect" hidden></button></div>');
    const suspect=q('.cbSuspect');
    qa('[data-cb-role]').forEach(node=>{
       const id=node.dataset.cbRole;node.prepend(img(id));
       node.onclick=()=>{
          rustle();suspect.replaceChildren(img(id),document.createTextNode(id==='boss'?'洪興幫幫主　｜　太子爺之父':'太子爺　｜　洪興幫幫主之子'));
          suspect.hidden=false
       }
    });
    suspect.onclick=()=>{rustle();suspect.hidden=true};
    say(cbText.wanted,'放回白板',home)
 }
 q('#cbWanted').onclick=warrant;
 q('#cbMemo').onclick=()=>{
   if(S.step!=='home')return;
   const origin=q('#cbMemo').getBoundingClientRect();
   S.step='memo';rustle();nameBack('放回白板');
   const pairs=[0,1,2,3,4].map(i=>'<div class="lmPair lmP'+i+'"><span class="lmZ">'+clean(cbText.notes[2*i])+'</span><span class="lmL">'+clean(cbText.notes[2*i+1])+'</span></div>');
   const head=cbText.red.indexOf('。')+1;
   const tag='<svg viewBox="0 0 24 20" aria-hidden="true"><path d="M3 4q8 0 13 11m-7-3 7 4 2-8"/></svg>';
   showPanel('<div id="lunch" data-part="0"><div class="lmSet">'+
     '<div class="lmSheet" lang="zh-Hant">'+
       '<div class="lmLeaf lmFirst"><i class="lmHole"></i>'+pairs.slice(0,2).join('')+'</div>'+
       '<div class="lmLeaf lmMiddle" hidden>'+pairs.slice(2,4).join('')+'</div>'+
       '<div class="lmLeaf lmEnd" hidden>'+pairs[4]+'</div>'+
       '<div class="lmLeaf lmFoot" hidden><div class="lmW"><span>'+clean(cbText.red.slice(0,head))+'</span><span>'+clean(cbText.red.slice(head))+'</span></div></div>'+
     '</div><i class="lmStud" aria-hidden="true"></i>'+
     '<button type="button" id="lmTurn"><i class="lmFold" aria-hidden="true"></i><span></span>'+tag+'</button></div></div>');
   const letter=q('#lunch'),set=q('.lmSet'),turner=q('#lmTurn'),leaves=qa('.lmLeaf'),stud=q('.lmStud');
   let part=0,busy=false;
   const valid=()=>S.step==='memo'&&letter.isConnected&&!root.hidden;
   const animate=(el,k,d,delay=0)=>{
     if(!reduced&&el.animate)return el.animate(k,{duration:d,delay,fill:'backwards',easing:'cubic-bezier(.22,.72,.24,1)'});
   };
   function unlock(){
     if(!valid())return;
     busy=false;letter.removeAttribute('aria-busy');turner.removeAttribute('aria-disabled')
   }
   function reveal(n){
     if(!valid()||busy)return;
     if(n===4){
       rustle();letter.classList.add('lmRead');turner.hidden=true;
       say(cbText.memo,'放回白板',home);
       next.focus({preventScroll:true});return
     }
     busy=true;letter.setAttribute('aria-busy','true');turner.setAttribute('aria-disabled','true');
     const earlier=set.getBoundingClientRect();
     const leaf=leaves[n],first=n===0,opened=n===3;
     if(!first)rustle();
     part=n;letter.dataset.part=n;
     leaf.hidden=false;
     const msg=n<2?'展开纸条':opened?'继续':'揭开折角';
     turner.querySelector('span').textContent=msg;turner.setAttribute('aria-label',msg);
     if(n>0)leaves[n-1].classList.remove('lmLast');
     if(!opened)leaf.classList.add('lmLast');
     const box=set.getBoundingClientRect();
     if(first){
       let dx=origin.left+origin.width*.5-box.left-box.width*.5,dy=origin.top+origin.height*.5-box.top-box.height*.5;
       const k=origin.width/box.width;
       animate(set,[{transform:'translate('+dx+'px,'+dy+'px) rotate(-5deg) scale('+k+')'},
         {transform:'translate(0,0) rotate(-1deg) scale(1.014)',offset:.8},{transform:'none'}],620);
       animate(stud,[{opacity:1,transform:'translate(-50%,0)'},{opacity:1,transform:'translate(-50%,-26%) rotate(8deg) scale(1.08)',offset:.25},
         {opacity:1,transform:'translate(-8%,-75%) rotate(40deg) scale(1.16)',offset:.52},
         {opacity:0,transform:'translate(231%,-165%) rotate(90deg)'}],565,105);
     }else{
       animate(set,[{transform:'translateY('+(earlier.top-box.top)+'px)'},{transform:'none'}],530);
       for(const row of leaf.children)animate(row,[{opacity:0},{opacity:0,offset:.39},{opacity:1,offset:.54},{opacity:1}],560);
       animate(leaf,[{transform:'perspective(1100px) rotateX(177deg)',filter:'brightness(.85)'},
         {transform:'perspective(1100px) rotateX(85deg)',filter:'brightness(.88)',offset:.38},
         {transform:'perspective(1100px) rotateX(-3deg)',filter:'brightness(1.02)',offset:.86},
         {transform:'perspective(1100px) rotateX(0deg)',filter:'none'}],560);
     }
     const lock=animate(turner,[{opacity:0},{opacity:1}],145,first?410:376);
     if(lock)lock.finished.then(unlock,unlock);else unlock();
   }
   turner.onclick=()=>reveal(part+1);
   set.addEventListener('click',e=>{
      if(turner.contains(e.target)||advance||!valid())return;
      if(part!==2)reveal(part+1);
      else if(!busy)animate(turner.querySelector('.lmFold'),[{transform:'none'},{transform:'translate(-6%,-6%) scale(1.12)'},{transform:'none'}],460);
   });
   reveal(0);
   turner.focus({preventScroll:true});
 };



 const pairs=[['liu','boss','利益往来'],['boss','son','父子'],['wang','liu','上下级'],['wang','zhang','师徒'],['wang','lei','师徒'],['zhang','lei','']];
 const names=['同事','同学','搭档','兄弟'];
 let dragging=null,armed=null,held=null,raf=0;
 function xy(id){
   const p=getFace(id).querySelector('.cbPin').getBoundingClientRect(),r=desk.getBoundingClientRect();
   return [p.left-r.left+p.width/2,p.top-r.top+p.height/2]
 }
 const curve=([x,y],[a,b],sag)=>'M'+x+' '+y+' Q'+((x+a)*.5)+' '+((b+y)*.5+sag)+' '+a+' '+b;
 function draw(){
   if(!root.classList.contains('cbLinks')||root.hidden)return;
   const r=desk.getBoundingClientRect();
   if(!r.width)return;
   g.replaceChildren();labels.replaceChildren();
   for(const i of S.links){
     const [a,b,t]=pairs[i],[x,y]=xy(a),[u,v]=xy(b);
     const sag=Math.min(14,r.height*.02);
     const path=document.createElementNS('http://www.w3.org/2000/svg','path');
     path.setAttribute('d',curve([x,y],[u,v],sag));g.append(path);
     const tag=document.createElement(i===5?'button':'span');tag.className='cbTag';
     const ratio=[.5,.63,.32,.6,.55,.5][i];
     tag.style.left=(x+(u-x)*ratio)+'px';tag.style.top=(y+(v-y)*ratio+sag*.49)+'px';
     if(t)tag.textContent=t;
     else{
       tag.classList.add('cbPair');
       tag.setAttribute('aria-label','张呈和雷淞然的关系纸条');
       tag.innerHTML='<small>'+S.selected.join('　')+'</small><em>'+(S.custom===null?(S.selected.length?'还有呢？':'待填写'):clean(S.custom)||'　')+'</em>';
       tag.onclick=()=>{if(S.step==='links')pick()}
     }
     labels.append(tag)
   }
 }
 function linkMode(){
   clearDrag();S.step='links';root.classList.add('cbLinks');showPanel();nameBack('返回白板');
   const final=S.links.size===6&&S.custom!==null;
   hint(final?'人物关系已整理':S.links.size===6?'点击二人的纸条，继续填写':'拖动红线，重新整理人物关系。',(S.links.size-(S.links.has(5)&&S.custom===null?1:0))+' / 6');
   draw();requestAnimationFrame(draw)
 }
 q('#cbRed').onclick=()=>{if(S.step==='home'){rustle();linkMode()}};
 function choiceBox(title,buttons,input=false){
   S.step='choice';nameBack('返回连线');
   const blank=input?'<input id="cbWrite" class="cbBlank" type="text" autocomplete="off" aria-label="自定义关系" enterkeyhint="done">':'<span class="cbBlank">'+(S.custom===null?'':clean(S.custom))+'</span>';
   const stubs=input?S.selected.map(n=>'<b>'+n+'</b>').join(''):'';
   showPanel('<div class="cbChoice cbPaper '+(input?'cbCustom':'')+'"><h3>'+title+'</h3><div class="cbStubs">'+stubs+'</div>'+blank+'<div class="cbChoices"><div class="cbWriteActions"></div></div></div>');
   const choices=q('.cbChoices');
   if(!input)names.forEach(n=>{
      const btn=document.createElement('button'),seen=S.selected.includes(n);
      btn.className='cbOption'+(seen?' cbVisited':'');
      btn.setAttribute('aria-label',n);
      btn.textContent=n;
      if(seen)btn.title='重看'+n;
      btn.onclick=()=>{
         if(S.step!=='choice'||!btn.isConnected)return;
         rustle();if(!seen)S.selected.push(n);
         S.step='pairread';showPanel();draw();
         say(cbText[n],S.custom===null?'还有呢？':'放回纸条',S.custom===null?pick:linkMode,n)
      };
      // A touch drag on the board can suppress the next compatibility click.
      // Activate on an actual tap and suppress that tap's synthetic click.
      let finger=null;
      btn.addEventListener('touchstart',e=>{finger=e.touches.length===1?e.touches[0]:null},{passive:true});
      btn.addEventListener('touchcancel',()=>{finger=null},{passive:true});
      btn.addEventListener('touchend',e=>{
         const p=e.changedTouches[0],start=finger;finger=null;
         if(!start||!p||start.identifier!==p.identifier||e.touches.length||!e.cancelable)return;
         if(Math.hypot(p.clientX-start.clientX,p.clientY-start.clientY)>12)return;
         e.preventDefault();btn.click()
      },{passive:false});
      choices.insertBefore(btn,q('.cbWriteActions'))
   });
   for(const [text,fn] of buttons){
      const btn=document.createElement('button');btn.textContent=text;
      btn.onclick=()=>{rustle();fn()};q('.cbWriteActions').append(btn)
   }
   if(input){
     const field=q('#cbWrite');field.focus();
   }
 }
 function finishRelation(v){
    S.custom=v.trim();S.step='pairread';showPanel();draw();
    say(cbText.last,'放回纸条',linkMode)
 }
 function pick(){
   if(S.custom!==null){
     if(!playhouse.hasRead('白板',cbText.last)){
       S.step='pairread';showPanel();draw();say(cbText.last,'放回纸条',linkMode);return
     }
     choiceBox('张呈　与　雷淞然',[['放回纸条',linkMode]]);return
   }
   if(S.selected.length===4){
     choiceBox('请选择二人关系',[
       ['自定义关系',()=>choiceBox('自定义关系',[['写好放回',()=>finishRelation(q('#cbWrite').value)],['留白',()=>finishRelation('')]],true)],
       ['留白',()=>finishRelation('')]
     ]);
     return
   }
   choiceBox('请选择二人关系',[])
 }
 function connect(a,b){
    const i=pairs.findIndex(([s,t])=>(a===s&&b===t)||(a===t&&b===s));
    if(i<0)return false;
    rustle();S.links.add(i);linkMode();
    if(i===5)pick();return true
 }
 function clearDrag(){
    cancelAnimationFrame(raf);dragging=null;armed=null;held=null;loose.setAttribute('d','M0 0');
    faces.forEach(f=>f.classList.remove('cbSnap'))
 }
 function snap(id){faces.forEach(f=>f.classList.toggle('cbSnap',f.dataset.cb===id||f.dataset.cb===armed))}
 function drop(a,end){
   const origin=xy(a),t=performance.now(),height=desk.clientHeight;
   const x=Math.min(desk.clientWidth*.08,26),y=Math.min(height-origin[1]-8,height*.28);
   function fall(now){
     const u=Math.min(1,(now-t)/550),v=1-Math.pow(1-u,3);
     const e=[end[0]*(1-v)+(origin[0]+x*Math.sin(u*7.2))*v,end[1]*(1-v)+(origin[1]+y)*v];
     loose.setAttribute('d',curve(origin,e,height*(.115+.1*Math.sin(PIcb*u))));
     if(u<1)raf=requestAnimationFrame(fall);else loose.setAttribute('d','M0 0')
   }
   if(!reduced)raf=requestAnimationFrame(fall)
 }
 const PIcb=Math.PI;
 function tap(id){
   const prev=armed;clearDrag();
   if(!prev){armed=id;snap(id);return}
   if(id!==prev&&!connect(prev,id))drop(prev,xy(id))
 }
 function near(px,py,skip){
    let best=null,distance=Infinity;const r=desk.getBoundingClientRect();
    for(const face of faces){
      if(face.dataset.cb===skip)continue;
      const rc=face.getBoundingClientRect(),[x,y]=xy(face.dataset.cb);
      const pinDist=Math.hypot(px-r.left-x,py-r.top-y);
      const d=Math.min(pinDist,Math.hypot(Math.max(0,rc.left-px,px-rc.right),Math.max(0,rc.top-py,py-rc.bottom))+6);
      if(d<Math.max(22,desk.clientWidth*.036)&&d<distance){distance=d;best=face.dataset.cb}
    }
    return best
 }
 for(const face of faces){
   const id=face.dataset.cb;
   face.onclick=e=>{
      if(S.step==='links'){if(e.detail===0)tap(id);return}
      if(S.step!=='home')return;
      if(id==='liu'||id==='wang')inspect(id);else if(id==='boss'||id==='son')warrant();else{rustle();linkMode()}
   };
   face.onpointerdown=e=>{
      if(S.step!=='links'||e.button>0||dragging)return;
      if(e.pointerType!=='touch')e.preventDefault();
      cancelAnimationFrame(raf);
      dragging={from:id,pointer:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
      face.setPointerCapture(e.pointerId);snap(id)
   };
   face.onpointermove=e=>{
      const d=dragging;
      if(!d||e.pointerId!==d.pointer)return;
      if(!d.moved&&Math.hypot(d.x-e.clientX,d.y-e.clientY)<5)return;
      d.moved=true;armed=id;
      const r=desk.getBoundingClientRect(),target=near(e.clientX,e.clientY,id);snap(target);
      loose.setAttribute('d',curve(xy(id),target?xy(target):[e.clientX-r.left,e.clientY-r.top],target?8:15))
   };
   face.onpointerup=e=>{
      const d=dragging;
      if(!d||e.pointerId!==d.pointer)return;
      dragging=null;
      if(!d.moved){tap(id);return}
      const target=near(e.clientX,e.clientY,id),r=desk.getBoundingClientRect();clearDrag();
      if(!target||!connect(id,target))drop(id,[e.clientX-r.left,e.clientY-r.top])
   };
   face.onpointercancel=face.onlostpointercapture=()=>{if(dragging?.from===id)clearDrag()}
 }
 const resize=()=>{if(!root.hidden&&root.classList.contains('cbLinks'))requestAnimationFrame(draw)};
 window.addEventListener('resize',resize);
 if('ResizeObserver' in window)new ResizeObserver(resize).observe(desk);
 function keys(e){
   if(root.hidden||root.inert||e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey)return;
   if(!(e.target instanceof Node)||e.target!==document.body&&e.target!==document.documentElement&&!root.contains(e.target))return;
   e.stopPropagation();
   if(e.key==='Escape'){e.preventDefault();if(!e.repeat)leave();return}
   if(e.target.id==='cbWrite'){
      if(e.key==='Enter'&&!e.isComposing){e.preventDefault();if(!e.repeat)finishRelation(e.target.value)}
      return
   }
   if(e.key==='Tab'){
      const focusable=qa('button,input').filter(el=>!el.disabled&&el.offsetWidth&&!el.closest('[inert]'));
      const i=focusable.indexOf(document.activeElement);
      if(focusable.length){e.preventDefault();focusable[(i+(e.shiftKey?-1:1)+focusable.length)%focusable.length].focus({preventScroll:true})}
      return
   }
   if(advance&&!e.target.closest?.('button:not(#cbNext)')&&['KeyE','Enter','Space','ArrowRight'].includes(e.code)){
      e.preventDefault();if(!e.repeat)readNext()
   }
 }
 root.addEventListener('contextmenu',e=>e.preventDefault());
 window.addEventListener('keydown',keys,true);
 window.cbState={
    save(){
      return {first:S.first,links:[...S.links],selected:S.selected.slice(),custom:S.custom}
    },
    restore(data){
      const d=data&&typeof data==='object'?data:{};
      S.first=d.first!==false;
      S.links=new Set(Array.isArray(d.links)?d.links.filter(n=>Number.isInteger(n)&&n>=0&&n<pairs.length):[]);
      S.selected=Array.isArray(d.selected)?[...new Set(d.selected.filter(n=>names.includes(n)))]:[];
      S.custom=S.selected.length===4&&typeof d.custom==='string'?d.custom:null;
      if(S.selected.length)S.links.add(5);
      if(!root.hidden){
        if(S.step==='links')linkMode();else home()
      }
    }
 };
 return {open,close,sync}
})();

;
const officeCase=(()=>{
 const excluded=[can,$('#tools'),pins,stick],caseRoot=$('#caseBoard');
 let active=false,opening=false,sfx=null,hornTimer=0,wasOff=false;
 const sync=()=>{
   caseBoard.sync();refresh=true
 };
 function prepareAudio(){
   if(mutedByUser)return;
   try{
     if(!sound?.enabled){audioOn();wasOff=true}
     if(!sound)return;
     const {a,master}=sound;
     if(!sfx){
       const buf=a.createBuffer(1,Math.floor(.56*a.sampleRate),a.sampleRate);
       const u=buf.getChannelData(0);
       for(let j=0;j<u.length;j++)u[j]=(Math.random()*2-1)*(.14+.86*Math.pow(Math.abs(Math.sin(9*j/u.length)),3));
       sfx=buf;
     }
     clearTimeout(hornTimer);
     const horn=()=>{
       if(!active||!sound?.enabled||document.hidden)return;
       const start=a.currentTime;
       for(let f of [315,402,631]){
         const osc=a.createOscillator(),g=a.createGain();
         osc.type='sine';osc.frequency.setValueAtTime(f,start);osc.frequency.exponentialRampToValueAtTime(f*.976,start+.73);
         g.gain.setValueAtTime(.00001,start);g.gain.linearRampToValueAtTime(f>500?.003:.012,start+.096);g.gain.exponentialRampToValueAtTime(.0001,start+.78);
         osc.connect(g).connect(master);osc.start(start);osc.stop(start+.86)
       }
       hornTimer=setTimeout(horn,17000+Math.random()*11500)
     };
     hornTimer=setTimeout(horn,4350)
   }catch{}
 }
 window.paperRustle=()=>{
   if(!sound?.enabled||!sfx||document.hidden)return;
   try{
     const {a,master}=sound,src=a.createBufferSource(),g=a.createGain(),bp=a.createBiquadFilter(),t=a.currentTime;
     src.buffer=sfx;src.playbackRate.value=1.2+Math.random()*.23;
     bp.type='bandpass';bp.frequency.setValueAtTime(2200,t);bp.frequency.exponentialRampToValueAtTime(910,t+.28);bp.Q.value=.56;
     g.gain.setValueAtTime(.001,t);g.gain.linearRampToValueAtTime(.15,t+.025);g.gain.exponentialRampToValueAtTime(.001,t+.34);
     src.connect(bp).connect(g).connect(master);src.start(t);src.stop(t+.4)
   }catch{}
 };
 function hideUI(){
   active=true;guide(false);hideLabel();releaseAll();
   if(document.pointerLockElement)document.exitPointerLock();
   for(let el of excluded)el.inert=true;
   main.classList.add('inCase');prepareAudio();refresh=true
 }
 function enter(){
   hideUI();opening=true;
   const m=aimFor.get('case');m.seen=true;m.el.classList.add('read')
 }
 function load(){
   if(!opening||amount<1)return;
   opening=false;main.classList.add('caseStill');caseBoard.open();sync();window.paperRustle()
 }
 function leave(){
   if(!active)return;
   active=false;opening=false;
   clearTimeout(hornTimer);
   if(wasOff&&sound?.enabled)audioOn();
   wasOff=false;caseRoot.hidden=true;caseRoot.inert=false;
   main.classList.remove('inCase','caseStill');for(let el of excluded)el.inert=false;
   observed=null;releaseAll();hover=null;can.focus({preventScroll:true});refresh=true;sync()
 }
 window.exitCaseRoom=leave;
 for(const c of nodes.Board.children)if(c.name.includes('证件相'))c.visible=false;
 for(const [id,name,x,z,a,w,h,depth,src] of [["liu","劉局長",-0.288,0.224,-6,0.163,0.221,0.061,"assets/9a8e2b3232bcf2ce64dd.jpg"],["wang","王隊長",-0.112,0.222,4,0.163,0.221,0.063,"assets/385c6226fdeff0eb630f.jpg"],["notice","洪興幫",0.076,0.076,-4,0.25,0.284,0.056,"assets/cc4c657bddac08329a79.jpg"],["memo","午餐便签",-0.358,-0.044,-5,0.202,0.173,0.065,"assets/b7d586d86b88c54c4fd7.png"],["zhang","張呈",-0.112,-0.267,5,0.142,0.193,0.063,"assets/db6a065291272e2e96d4.jpg"],["lei","雷淞然",0.048,-0.265,-7,0.142,0.193,0.066,"assets/574bde69946deb04b386.jpg"]]){
   const base=nodes.Board;
   const g=new THREE.Group();base.add(g);g.position.set(x,-depth,z);g.rotation.y=a*rad;
   const map=new THREE.TextureLoader().load(src,()=>refresh=true);map.colorSpace=THREE.SRGBColorSpace;map.anisotropy=4;
   const m=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map,color:0xe2d3bf}));m.rotation.x=PI/2;g.add(m);
   const pin=new THREE.Mesh(new THREE.SphereGeometry(.009,12,9),new THREE.MeshStandardMaterial({color:0xb33220,roughness:.36}));pin.position.set(0,-.004,h*.45);g.add(pin);
   const bg=new THREE.Mesh(new THREE.BoxGeometry(w,.003,h),new THREE.MeshBasicMaterial({color:0xc3ae87}));bg.position.set(0,.002,0);g.add(bg);
   const shade=new THREE.Mesh(new THREE.PlaneGeometry(w*1.018,h*1.02),new THREE.MeshBasicMaterial({color:0x160f0a,transparent:true,opacity:.33,depthWrite:false}));shade.rotation.x=PI/2;shade.position.set(.005,.005,-.008);g.add(shade);
 }

 for(const [city,x,z,angle,w,h] of [[5,-0.421,0.238,7,0.125,0.103],[1,0.304,0.251,-8,0.139,0.158],[2,-0.254,-0.192,12,0.141,0.12],[6,0.273,-0.007,6,0.123,0.084],[4,0.146,-0.117,-12,0.113,0.083],[3,-0.376,-0.275,-9,0.135,0.091]]){
const photo=new THREE.Group();nodes.Board.add(photo);photo.position.set(x,-.051,z);photo.rotation.y=angle*rad;const colorMap=new THREE.TextureLoader().load(getComputedStyle(document.documentElement).getPropertyValue("--city"+city).trim().slice(5,-2),()=>refresh=true);colorMap.colorSpace=THREE.SRGBColorSpace;const matte=new THREE.Mesh(new THREE.BoxGeometry(w+.009,.001,h+.016),new THREE.MeshBasicMaterial({color:0xe6d9bc}));photo.add(matte);const image=new THREE.Mesh(new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:colorMap,color:0xdac9b9}));image.rotation.x=PI/2;image.position.set(0,-.001,.003);photo.add(image);}

 sync();
 return {enter,load,get active(){return active},get showing(){return active&&!opening}}
})();

;
// The room retains its own renderer. Only a single ID/depth image is read for
// each new viewpoint. Hover changes use cached vector contours, without rerendering the room.
const pencil=(()=>{
  const T=THREE, sheet=document.createElement('canvas'),pen=sheet.getContext('2d');
  sheet.id='pencil';sheet.setAttribute('aria-hidden','true');
  sheet.style.cssText='position:absolute;inset:0;display:none;width:100%;height:100%;pointer-events:none;touch-action:none';
  (document.getElementById('veil')||can).after(sheet);
  const entries=new Map(memories.map(m=>[m.id,m]));
  for(const [id,[name]] of Object.entries({blinds:['窗架'],wall:['Sconce'],drawer:['Drawer'],...(typeof actuators==='undefined'?{}:actuators)})){
    if(!entries.has(id)&&!['files','lamp'].includes(id))entries.set(id,{id,objects:[name]});
  }
  const groups=new Map(),codes=new Map(),names=[null],swatches=[];
  for(const [id,m] of entries){
    const code=names.length;names.push(id);codes.set(id,code);
    for(const name of m.objects||[])groups.set(name,code);
  }
  const canonical=k=>k==='files'?'filesStory':k==='lamp'?'lampStory':k;
  const mask=new T.Scene(), instances=[],paths=new Map(),ranges=[];
  mask.background=new T.Color(0x000000);
  let target=null,pixels=null,W=0,H=0,raster=1,init=false,disabled=false;
  let ids=[],focus=null,pose='',at=-1e4,lastRequest='',onScreen='';
  let latest=null,busy=false,retry=0,synchronous=false,lastFan=0,epoch=0;
  function pigment(id){
    if(!swatches[id])swatches[id]=new T.MeshBasicMaterial({
      color:new T.Color().setRGB(id/255,0,0),toneMapped:false,side:T.DoubleSide
    });
    return swatches[id];
  }
  function attach(src,geo,code,local=null){
    const obj=new T.Mesh(geo,pigment(code));
    obj.matrixAutoUpdate=false;obj.matrixWorldAutoUpdate=false;
    instances.push({src,obj,local});mask.add(obj);
  }
  function build(){
    // Borrow room geometry without mutating any material, layer or object.
    scene.traverse(src=>{
      if(!src.isMesh||src.name==='Contact'||src.material?.depthWrite===false||src.material?.alphaTest>0)return;
      let id=0,part=src,skip=false;
      while(part&&part!==scene){
        if(part.name.startsWith('02  ')){skip=true;break}
        if(!id&&groups.has(part.name))id=groups.get(part.name);
        if(/^Slat\d{3}$/.test(part.name))id=codes.get('rightBlind')||0;
        if(/^Slat\d{2}$/.test(part.name))id=codes.get('blinds')||0;
        part=part.parent;
      }
      if(skip)return;
      // Side wall plaster is in the same group as the slats; it is never inked.
      if(id&&names[id]==='rightBlind'&&!/^Slat\d{3}$/.test(src.parent.name))id=0;
      attach(src,src.geometry,id);
    });
    // Fill holes between wires and slats so that a single silhouette is traced
    // rather than dozens of disconnected parallel strokes.
    const fill=(id,name,geo,x,y,z)=>{
      if(nodes[name]&&codes.has(id))attach(nodes[name],geo,codes.get(id),new T.Matrix4().makeTranslation(x,y,z));
    };
    fill('fan','FanHead',new T.CircleGeometry(.218,52),0,0,.126);
    fill('rightBlind','侧窗',new T.BoxGeometry(.972,.049,1.631),-.505,-.103,1.973);
    fill('rightBlind','侧窗',new T.BoxGeometry(.972,.049,.623),.505,-.103,2.477);
    fill('blinds','窗架',new T.BoxGeometry(2.415,.018,1.80),0,-.112,1.908);
    init=true;
  }
  function resize(){
    raster=Math.min(1,Math.sqrt((touch?271000:535000)/(width*height)));
    const w=Math.max(2,Math.round(width*raster)),h=Math.max(2,Math.round(height*raster));
    if(W!==w||H!==h){
      W=w;H=h;pixels=new Uint8Array(W*H*4);
      if(target)target.setSize(W,H);
      else target=new T.WebGLRenderTarget(W,H,{minFilter:T.NearestFilter,magFilter:T.NearestFilter,depthBuffer:true});
    }
    const k=Math.min(2,devicePixelRatio||1,Math.sqrt(2300000/(width*height)));
    if(sheet.width!==Math.round(k*width)||sheet.height!==Math.round(k*height)){
      sheet.width=Math.round(k*width);sheet.height=Math.round(k*height);
      pen.setTransform(sheet.width/width,0,0,sheet.height/height,0,0);
    }
  }
  function photograph(){
    if(!init)build();
    resize();
    for(const {src,obj,local} of instances){
      let p=src;while(p&&p.visible)p=p.parent;
      obj.visible=!p;
      if(!obj.visible)continue;
      obj.matrixWorld.copy(src.matrixWorld);if(local)obj.matrixWorld.multiply(local);
    }
    const prev=renderer.getRenderTarget(),auto=renderer.autoClear,shadows=renderer.shadowMap.enabled;
    try{
      renderer.shadowMap.enabled=false;renderer.autoClear=true;renderer.setRenderTarget(target);
      renderer.render(mask,camera);
      if(!synchronous&&renderer.readRenderTargetPixelsAsync)
        return renderer.readRenderTargetPixelsAsync(target,0,0,W,H,pixels);
      renderer.readRenderTargetPixels(target,0,0,W,H,pixels);
    }finally{
      renderer.setRenderTarget(prev);renderer.autoClear=auto;renderer.shadowMap.enabled=shadows;
    }
  }
  function bounds(){
    // Restrict each contour scan to the pixels actually showing its object.
    paths.clear();ranges.length=0;
    for(let y=0;y<H;y++){
      let i=(H-1-y)*W*4;
      for(let x=0;x<W;x++,i+=4){
        const code=pixels[i];if(!code)continue;
        const range=ranges[code];
        if(!range)ranges[code]=[x,y,x,y];
        else{
          if(x<range[0])range[0]=x;
          if(x>range[2])range[2]=x;
          range[3]=y;
        }
      }
    }
  }
  // Trace the directed boundary of each connected foreground region. Clip at
  // the viewport instead of making an artificial line along the screen edge.
  function outline(id){
    const code=codes.get(id),edges=new Map(),stride=W+1,lines=[];
    paths.set(id,lines);if(!code||!ranges[code])return;
    const [left,top,right,bottom]=ranges[code];
    const edge=(a,b)=>{
      const was=edges.get(a);
      if(was===undefined)edges.set(a,b);
      else edges.set(a,[was,b]);
    };
    for(let y=top;y<=bottom;y++){
      let i=((H-1-y)*W+left)*4,corner=y*stride+left;
      for(let x=left;x<=right;x++,i+=4,corner++){
        if(pixels[i]!==code)continue;
        if(!y||pixels[i+4*W]!==code)edge(corner,corner+1);
        if(x===W-1||pixels[i+4]!==code)edge(corner+1,corner+stride+1);
        if(y===H-1||pixels[i-4*W]!==code)edge(corner+stride+1,corner+stride);
        if(!x||pixels[i-4]!==code)edge(corner+stride,corner);
      }
    }
    const sx=width/W,sy=height/H;
    const from=v=>[v%stride,Math.floor(v/stride)];
    // Subpixel smoothing avoids stair steps along diagonal and curved edges.
    function easeLine(a,closed){
      const n=a.length;if(n<9)return;
      const p=new Path2D();
      const point=k=>a[closed?(k+n)%n:Math.max(0,Math.min(n-1,k))];
      let length=0,x0=width,x1=0,y0=height,y1=0,lastX,lastY;
      const count=Math.max(5,Math.ceil((n-1)/Math.max(1.6,2.25*raster)));
      for(let i=0;i<=count;i++){
        const j=Math.round((closed?n:n-1)*i/count);
        const [ax,ay]=point(j-1),[bx,by]=point(j),[cx,cy]=point(j+1);
        const x=(ax+2*bx+cx)*sx*.25,y=(ay+2*by+cy)*sy*.25;
        x0=Math.min(x,x0);y0=Math.min(y,y0);x1=Math.max(x,x1);y1=Math.max(y,y1);
        if(!i)p.moveTo(x,y);
        else{
          length+=Math.hypot(x-lastX,y-lastY);
          p.quadraticCurveTo(lastX,lastY,(lastX+x)*.5,(lastY+y)*.5);
        }
        lastX=x;lastY=y;
      }
      p.lineTo(lastX,lastY);
      if(closed)p.closePath();
      if(length>13)lines.push({p,length,x0,x1,y0,y1,closed});
    }
    for(const start of edges.keys()){
      if(!edges.has(start))continue;
      let a=start,area=0,border=-1;
      const points=[];
      do{
        const b=edges.get(a);if(b===undefined)break;
        let next=b;
        if(Array.isArray(b)){next=b[0];edges.set(a,b[1])}else edges.delete(a);
        const [x,y]=from(a),[nx,ny]=from(next);
        area+=x*ny-nx*y;
        if(x===nx&&(x===0||x===W)||y===ny&&(y===0||y===H))border=points.length;
        points.push([x,y]);a=next;
      }while(a!==start);
      if(area<=0)continue;
      if(Math.abs(area)<(id==='key'||id==='badge'?9:27))continue;
      if(border<0)easeLine(points,true);
      else{
        let strip=[];
        for(let i=1;i<=points.length;i++){
          const j=(i+border)%points.length,[x,y]=points[j],[u,v]=points[(j+1)%points.length];
          strip.push([x,y]);
          if(x===u&&(x===0||x===W)||y===v&&(y===0||y===H)){easeLine(strip,false);strip=[]}
        }
      }
    }
    lines.sort((a,b)=>b.length-a.length);
  }
  function repaint(){
    pen.clearRect(0,0,width,height);
    pen.lineJoin='round';pen.lineCap='round';
    for(const id of ids){
      if(!paths.has(id))outline(id);
      const active=focus===id,lines=paths.get(id);
      if(!lines.length)continue;
      const path=new Path2D();

      for(const piece of lines){
        if(!active&&piece.length<Math.min(37,lines[0].length*.075))continue;
        path.addPath(piece.p);
      }
      pen.lineWidth=active?(touch?2.45:2.1):(touch?1.65:1.48);
      pen.strokeStyle=active?'#ffdf39':'rgba(255,218,92,.88)';
      pen.stroke(path);
    }
    sheet.style.display='block';
  }
  function blank(){
    if(sheet.style.display!=='none'){
      sheet.style.display='none';pen.clearRect(0,0,width,height);
    }
    onScreen='';
  }
  function hide(){
    latest=null;epoch++;
    if(retry)clearTimeout(retry);retry=0;
    blank();ids=[];focus=null;lastRequest='';
  }
  function draw(list,hovered,ready=false){
    if(disabled||document.hidden||!(width>0&&height>0)||!list?.length){hide();return}
    const now=performance.now(),want=Array.from(new Set(list.map(canonical).filter(id=>entries.has(id))));
    if(!want.length){hide();return}
    const hot=want.includes(canonical(hovered))?canonical(hovered):null;
    if(hot){want.splice(want.indexOf(hot),1);want.push(hot)}
    const request=want.join('/')+'>'+hot;
    const key=[width,height,...camera.matrixWorld.elements,...camera.projectionMatrix.elements,
      nodes.Drawer?.position.y,nodes.ArchiveDoorL?.rotation.z,nodes.Slat00?.rotation.x,
      nodes.Slat100?.rotation.x].map(n=>Math.round(n*3200)).join(':');
    // Never let an old frame float over moving furniture or a resized window.
    latest=[want,hot];
    if(onScreen&&onScreen!==key)blank();
    if(busy)return;
    const fan=nodes.FanYaw?.rotation.z||0;
    const refreshFan=!ready&&want.includes('fan')&&Math.abs(fan-lastFan)>.032;
    if(onScreen===key&&lastRequest===request&&!refreshFan)return;
    if(key!==pose||!target||refreshFan){
      const delay=(touch?50:32)-(now-at);
      if(delay>0){
        if(!retry)retry=setTimeout(()=>{retry=0;if(latest)draw(...latest)},delay+1);
        return;
      }
      try{
        if(retry)clearTimeout(retry);retry=0;
        at=now;lastFan=fan;
        const stamp=epoch,pending=photograph();
        if(pending){
          busy=true;
          pending.then(()=>{
            busy=false;
            if(stamp===epoch){bounds();pose=key;lastRequest=''}
            else pose='';
            if(latest)draw(...latest,true);
          },()=>{
            busy=false;synchronous=true;pose='';
            if(latest)draw(...latest);
          });
          return;
        }
      }catch(e){hide();disabled=true;console.warn('Outline layer unavailable',e);return}
      bounds();pose=key;
    }
    ids=want;focus=hot;lastRequest=request;onScreen=key;
    repaint();
  }
  const invalidate=()=>{hide();pose=''};
  window.addEventListener('resize',invalidate);
  window.addEventListener('pagehide',invalidate);
  document.addEventListener('visibilitychange',invalidate);
  can.addEventListener('webglcontextlost',invalidate);

  const css=document.createElement('style');
  css.textContent='#pins .pin,main.touch #pins .pin,main.marking #pins .pin,main.drawn #pins .pin{opacity:0!important;pointer-events:none!important}#tag{color:#ffe989!important;border-color:#f7c643bd!important}main.marking #trace{color:#ffe761;border-color:#ffdf5d}';
  document.head.appendChild(css);
  let pressed=null,until=0;
  function cancel(){pressed=null;until=0}
  function press(id){
    cancel();pressed=canonical(id);
    // Reuse a hover mask if available; never force a GPU readback in an input callback.
    at=-1e4;
    draw([pressed],pressed);
  }
  function confirm(id){
    if(touch&&!onScreen){cancel();return}
    if(pressed!==canonical(id))press(id);
    until=performance.now()+145;
  }
  function pulse(){
    if(!pressed||!until)return false;
    if(performance.now()>=until||observed&&amount>.32){cancel();return false}
    // Keep the first silhouette briefly without re-reading the entire room mid-zoom.
    return true;
  }
  window.addEventListener('blur',cancel);
  window.addEventListener('resize',cancel);
  document.addEventListener('visibilitychange',cancel);
  return {draw,hide,confirm,press,cancel,pulse};
})();

;
;(()=>{
 'use strict';
 const two=n=>String(n).padStart(2,'0');
 const asText=s=>s==null?'':String(s);
 let observer=null;
 window.showFolio=(node,list)=>{
   observer?.disconnect();observer=null;
   const records=list,total=records.length;
   const root=document.createElement('div');
   root.className='flBook flDiary';
   node.replaceChildren(root);
   if(!total){
     root.classList.add('flEmpty');
     const leaf=document.createElement('p');
     leaf.textContent='还没有阅读记录。';
     root.append(leaf);
     return;
   }
   root.tabIndex=-1;
   root.classList.toggle('flOnly',total===1);
   root.innerHTML=`
    <aside class="flIndex">
      <div class="flMast">
        <div><small>READING LOG</small><b>阅读目录</b></div>
        <button class="flDismiss" type="button" aria-label="收起目录">收起</button>
      </div>
      <nav class="flList" aria-label="阅读目录"></nav>
      <div class="flCount"><span>LOG</span><i>共 ${total} 项</i></div>
    </aside>
    <div class="flLeaf">
      <div class="flHead">
        <span class="flSerial" aria-hidden="true"></span><h3 aria-live="polite"></h3>
      </div>
      <div class="flBody" tabindex="0" role="region" aria-label="阅读记录正文"></div>
      <div class="flFoot">
        <button type="button" class="flReveal" aria-expanded="false">目录</button>
        <button type="button" class="flPrev" aria-label="上一项">上一项</button>
        <span class="flNum"></span>
        <button type="button" class="flNext" aria-label="下一项">下一项</button>
      </div>
    </div>`;
   const q=s=>root.querySelector('.fl'+s),nav=q('List'),body=q('Body'),prev=q('Prev'),next=q('Next'),
      reveal=q('Reveal'),close=q('Dismiss'),title=q('Head').querySelector('h3'),serial=q('Serial'),number=q('Num');
   let page=-1,drag=null;
   const buttons=records.map((record,i)=>{
     const b=document.createElement('button');
     b.type='button';b.className='flRow';
     const no=document.createElement('span'),label=document.createElement('b');
     no.textContent=two(i+1);
     label.textContent=asText(record.title);
     b.append(no,label);
     if(record.parts.length){
       const excerpt=document.createElement('small');
       excerpt.textContent=record.parts[0].text.replace(/\s+/g,' ').trim().slice(0,55);
       b.append(excerpt);
     }
     b.addEventListener('click',()=>{display(i);toggle(false);root.focus({preventScroll:true})});
     nav.append(b);
     return b;
   });
   function scrollIndex(){
     if(!root.isConnected||!nav.clientHeight)return;
     const item=buttons[page],offset=item.getBoundingClientRect().top-nav.getBoundingClientRect().top;
     if(offset<0)nav.scrollTop+=offset-4;
     else if(offset+item.offsetHeight>nav.clientHeight)nav.scrollTop+=offset+item.offsetHeight-nav.clientHeight+4;
   }
   function toggle(state){
     root.classList.toggle('flOpen',state);
     reveal.setAttribute('aria-expanded',String(state));
     if(state){scrollIndex();buttons[page].focus({preventScroll:true})}
   }
   const overflow=()=>body.classList.toggle('flMore',body.scrollHeight-body.scrollTop-body.clientHeight>4);
   body.addEventListener('scroll',overflow,{passive:true});
   if(window.ResizeObserver)observer=new ResizeObserver(overflow);
   function display(i){
     if(i<0||i>=total||i===page)return;
     const direction=i-page,record=records[i],old=page;
     if(old!==-1){buttons[old].removeAttribute('aria-current');window.paperRustle?.()}
     page=i;
     buttons[i].setAttribute('aria-current','page');
     scrollIndex();
     title.textContent=asText(record.title);
     serial.textContent=two(page+1);
     number.textContent=two(page+1)+' / '+two(total);
     prev.disabled=i===0;next.disabled=i===total-1;
     if(document.activeElement===prev&&prev.disabled||document.activeElement===next&&next.disabled)root.focus({preventScroll:true});
     const inner=document.createElement('div');
     inner.className='flContents';
     let currentLabel='';
     for(const part of record.parts){
       if(part.label!==currentLabel){
         const heading=document.createElement('h4');
         heading.textContent=part.label||record.title;
         inner.append(heading);currentLabel=part.label;
       }
       const p=document.createElement('p');p.textContent=part.text;if(part.label==='便签'||['合照','举报信'].includes(record.title))p.classList.add('lmProse');inner.append(p)
     }
     body.replaceChildren(inner);body.scrollTop=0;
     observer?.disconnect();observer?.observe(body);observer?.observe(inner);overflow();
     if(old!==-1&&!window.matchMedia('(prefers-reduced-motion: reduce)').matches){
       inner.animate?.([{opacity:.48},{opacity:1}],{duration:125,easing:'ease-out'});
     }
   }
   reveal.addEventListener('click',()=>toggle(true));
   close.addEventListener('click',()=>{toggle(false);reveal.focus({preventScroll:true})});
   prev.addEventListener('click',()=>display(page-1));
   next.addEventListener('click',()=>display(page+1));
   root.addEventListener('keydown',e=>{
      if(e.defaultPrevented||e.altKey||e.metaKey||e.ctrlKey||e.isComposing)return;
      if(e.key==='Escape'&&root.classList.contains('flOpen')){
        e.preventDefault();e.stopPropagation();toggle(false);reveal.focus({preventScroll:true});return
      }
      if(e.key!=='ArrowRight'&&e.key!=='ArrowLeft')return;
      e.preventDefault();e.stopPropagation();
      display(page+(e.key==='ArrowRight'?1:-1));
      if(root.classList.contains('flOpen'))buttons[page].focus({preventScroll:true})
   });
   body.addEventListener('touchstart',e=>{
     const t=e.touches[0];drag=e.touches.length===1?[t.clientX,t.clientY]:null;
   },{passive:true});
   body.addEventListener('touchcancel',()=>{drag=null},{passive:true});
   body.addEventListener('touchend',e=>{
     if(!drag||!e.changedTouches.length)return;
     const [x,y]=drag,t=e.changedTouches[0],dx=t.clientX-x,dy=t.clientY-y;drag=null;
     if(Math.abs(dx)>55&&Math.abs(dx)>Math.abs(dy)*1.7)display(page+(dx<0?1:-1));
   },{passive:true});
   display(0);
   if(root.isConnected&&root.clientHeight)root.focus({preventScroll:true});
 };
})();

;
// Stream the complete piano recording. Decode incrementally, including on iOS.
const stageMusic=(()=>{
 let player,volume,pipe,stopTimer=0,active=false,allowed=true,pcSilent=false,latest=-1,trying=false;
 function song(){
   if(player)return;
   player=document.createElement('audio');
   player.id='kowloonPiano';player.setAttribute('playsinline','');player.preload='none';
   player.loop=true;player.hidden=true;
   player.src='assets/a376a55f79dcdac5a323.mp3';
   document.body.appendChild(player);
   if(sound?.a?.createMediaElementSource){
    try{
      volume=sound.a.createGain();volume.gain.value=0;volume.connect(sound.a.destination);
      pipe=sound.a.createMediaElementSource(player);pipe.connect(volume)
    }catch{volume=null}
   }
 }
 function level(target,fast=false){
   if(latest===target)return;
   latest=target;
   if(volume)volume.gain.setTargetAtTime(target,sound.a.currentTime,fast?.058:(target>.15?.44:.115));
   else if(player)player.volume=target
 }
 function sync(){
   const should=active&&allowed&&sound?.enabled&&!document.hidden;
   if(!should){
     if(player){level(0,true);player.pause()}
     return
   }
   song();
   const low=main.classList.contains('inPC')||main.classList.contains('inRadio');
   level(pcSilent?0:low?.047:.243,pcSilent);
   if(player.paused&&!trying){
     trying=true;
     if(sound.a.state!=='running')sound.a.resume().catch(()=>{});
     player.play().catch(()=>{}).finally(()=>{trying=false})
   }
 }
 function enter(v){clearTimeout(stopTimer);active=true;allowed=v;pcSilent=false;sync()}
 function leave(){
  active=false;if(!player)return;
  level(0);stopTimer=setTimeout(()=>{if(!active){player.pause();player.currentTime=0}},660)
 }
 new MutationObserver(()=>{if(active)sync()}).observe(main,{attributes:true,attributeFilter:['class']});
 document.addEventListener('visibilitychange',sync);
 window.addEventListener('pagehide',()=>player?.pause());
 window.addEventListener('pageshow',()=>{if(active)sync()});
 // Allow a direct tap to resume if autoplay policy blocked a previous attempt.
 for(const e of ['pointerdown','keydown'])window.addEventListener(e,()=>{if(active&&player?.paused)sync()},{capture:true,passive:true});
 return {enter,leave,sync,option(v){allowed=v;if(active)sync()},terminal(value){pcSilent=value;if(active)sync()}}
})();

const playhouse=(()=>{
 const front=$('#stage'),inside=$('#sub'),body=$('#subBody'),screen=$('#passage'),opts=$('#choices'),roomUI=$('#tools');
 const storage='stages.folio.kln.001',prefKey='stages.folio.options',read=k=>{try{return JSON.parse(localStorage.getItem(k))}catch{return null}},persist=(k,o)=>{try{localStorage.setItem(k,JSON.stringify(o));return true}catch{return false}};
 const pref=Object.assign({font:1,rate:33,volume:true,music:1,sensitivity:1,quality:0},read(prefKey)||{});let saved=read(storage),running=false,swapping=false,page='',prev='',tab=false,timer=0,log=[],played=false,keyed=false;
 const menus={series:['选择舞台','STAGE SELECT'],pause:['九龙分局','KOWLOON POLICE STATION'],prefs:['设置','SETTINGS'],about:['关于','ABOUT THE PROJECT'],history:['历史记录','TRANSCRIPT'],newgame:['进入场景','SCENE 001'],controls:['操作说明','CONTROLS']};
 const actions={start:'进入场景',resume:'继续探索',series:'选择舞台',prefs:'设置',about:'关于',continue:'回到办公室',history:'历史记录',cover:'返回主界面',controls:'操作说明',confirm:'重新开始',cancel:'返回',recenter:'回到门口',full:'切换全屏'};
 const actBtn=(id)=>'<button data-go="'+id+'">'+actions[id]+'</button>';
 const menu=items=>'<div class="typeMenu">'+items.map(actBtn).join('')+'</div>';
 const seenKey=new WeakMap(),tasks=new WeakMap();
 const escapeHtml=s=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function capture(){
   if(!running||window.stageCover||swapping)return;
   saved={edition:1,radio:receiver.save(),at:[pos.x,pos.y,yaw,pitch,freeZoom],c:[controls.lamp,controls.wall,controls.blinds],done:terminal.done,seen:memories.filter(m=>m.seen).map(m=>m.id),cb:window.cbState.save(),log};persist(storage,saved)
 }

 // Store only passages that actually reached the reader. Section labels
 // distinguish a radio channel or board clue, not additional index entries.
 const boardCaptions=new Set(['白板','案件白板','刘局长','王队长','洪兴帮通缉令','黄色便签','便签','张呈与雷淞然']);
 function rememberReading(rawTitle,text,partLabel){
   if(typeof text!=='string'||!text.trim()||typeof rawTitle!=='string')return false;
   let title=rawTitle.trim().replace(/^\u62bd\u5c49[\s—―－·-]+/u,'');
   if(!title)return false;
   const [base,...sub]=title.split(/\s*[·｜]\s*/);
   let label='';
   if(boardCaptions.has(base)){
     label=base==='白板'||base==='案件白板'?sub.join(' · '):title;
     title='白板';
   }else if(base==='对讲机'){
     label=sub.join(' · ');title='对讲机';
   }
   if(typeof partLabel==='string')label=partLabel;
   let article=log.find(entry=>entry.title===title);
   if(!article){article={title,parts:[]};log.push(article)}
   if(article.parts.some(part=>part.text===text&&part.label===label))return false;
   article.parts.push({label,text});
   if(title===mirrorSummer.title){
     article.parts.sort((a,b)=>mirrorSummerText.indexOf(a.text)-mirrorSummerText.indexOf(b.text))
   }
   if(title==='举报信'){
     // Re-reading newly inserted paragraphs must keep the letter in narrative order.
     const order=aimFor.get('letter').paragraphs;
     article.parts.sort((a,b)=>order.indexOf(a.text)-order.indexOf(b.text))
   }
   return true
 }
 function hasRead(title,lines){
   const article=log.find(a=>a.title===title);
   if(!article)return false;
   const passages=new Set(article.parts.map(part=>part.text));
   return lines.every(line=>passages.has(line));
 }
 function canReturnToMirror(){
   if(!terminal.done)return false;
   const board=window.cbState.save();
   if(board.links.length!==6||board.selected.length!==4||board.custom===null)return false;
   if(!memories.every(m=>!m.chapters||!m.paragraphs?.length||hasRead(m.title,m.paragraphs)))return false;
   if(!['intro','liu','wang','wanted','memo','同事','同学','搭档','兄弟','last'].every(key=>hasRead('白板',cbText[key])))return false;
   return receiver.allStoriesRead();
 }
 function restoreReadingLog(entries,edition=0){
    log=[];
    if(!Array.isArray(entries))return;
    const retired=new Set([3274373478,3781889505,2198817829,3055342008,317555623,1874062895,1864682225,1803618378,829904693,1623448832,4182234300,4139539280,2469038187,3214735864,2281542778,1786636387]);
    // Exact, section-specific replacements for already recorded passages only.
    const revisions=[
      ["红花油","","“张叔，张叔！”你忙不迭地搁下钢笔，三两步上前将人搀住，颇为头疼地讨饶道，“我错了，我真知道错了，您说您都五十三了，跟我一小孩儿置什么气呢？”",aimFor.get("oil").paragraphs.slice(1,2)],
      ["椅子","","你大剌剌地往椅背上一靠，慢条斯理地翘起二郎腿，清了清嗓子，冲着对面颇为矜持地抬了抬下颌。",aimFor.get("chair").paragraphs.slice(0,1)],
      ["合照","","这张相片照得实在算不上好。彼时你才从雷龙出来，一颗脑袋抓得油光水滑，临到照相时还颇为讲究地侧了侧身子，想着总得将自己最为帅的那半张脸留给镜头。偏生张呈在一旁捣乱，嫌你磨磨蹭蹭，长臂一伸，往你肩头上沉甸甸地一搭，连带着大半个身子的重量都压了过来。你叫他压得矮了半截，正欲回过头去骂他，照相师傅却在这当口揿下了快门。",aimFor.get("portrait").paragraphs.slice(0,1)],
      ["白板","张呈与雷淞然 · 搭档","张呈是个再好不过的搭档，这一点你从不曾否认。只是局里后来也替你安排过几个颇为得力的年轻人，勤快，聪明，办起事来比张呈还要周全些。",cbText["搭档"].slice(0,1)],
      ["文件柜","","从前这两个名字并排印在一处，密密麻麻地占去了大半面柜子。如今新案旧案更迭，归档的归档，封存的封存，你竟也得颇费一番工夫，才能从那一众熟悉又陌生的姓名里，寻着一个同他挨在一处的自己。",aimFor.get("filesStory").paragraphs.slice(2,3)],
      ["白板","洪兴帮通缉令","你如今倒觉得，谁前谁后，实在没什么要紧。",cbText["wanted"].slice(2,3)],
      ["白板","便签","那日师父在会上讲了些什么，你如今已然记不大清了。只还记得张呈叫师父逮了个正着，情急之下试图将纸条攥作一团塞进嘴里，险些叫你活活笑死。",cbText["memo"].slice(0,1)],
      ["对讲机","","如今你早已将这东西使得得心应手，闭着眼睛也能将上头大大小小的按键摸个分明，却仍旧在每一回呼叫过后，低下头去，仔仔细细地瞧一瞧自己的拇指。",receiver.epilogue.slice(4,5)],
      ["衣钩","","这枚衣钩歪成这样，倒也不能全怪张呈。当年张呈踩着椅子，举着把小榔头，扭过脑袋三番五次地问你歪没歪，你正忙着吃手里的菠萝包，头也不抬地敷衍他，正着呢，正着呢。待到警帽挂上去，骨碌碌地滚落在地，张呈气急败坏地回过头来，你手里恰巧还剩下最后一口，眼疾手快地塞进了他嘴里。",aimFor.get("hook").paragraphs.slice(0,1)],
      ["台灯","","警局统一发的台灯。冬日里值夜班，张呈嫌局里配发的制服单薄，便时常将两只手拢在灯罩底下烘着，待到掌心烘得滚热，再蹑手蹑脚地绕过办公桌，冷不丁往你后颈上一捂。",aimFor.get("lampStory").paragraphs.slice(0,1)],
      ["合照","","照相馆的老师傅手艺精湛，待到取相那日，你捧着那张放大了许多倍的黑白相片，横竖瞧不出半点儿修补过的痕迹。张呈的肩膀平平整整，衣领妥帖，眉眼含笑，端端正正地站在相片正中央。",aimFor.get("portrait").paragraphs.slice(2,3)],
      ["白板","张呈与雷淞然 · 同学","警校同期毕业的合影至今还收在你家里。那日照相，张呈仗着个子高，站在最后一排，趁你不备，偷偷在你脑袋顶上比了两根兔子耳朵。你足足隔了半个月，待到照片洗出来，才晓得自己顶着那对耳朵，神情肃穆地宣了半晌的誓。",cbText["同学"].slice(0,1)],
      ["合照","","后来替张呈挑遗照，翻遍了家里大大小小的相簿，你仍旧觉得这张的他笑得最好看。",aimFor.get("portrait").paragraphs.slice(1,2)],
      ["白板","","这块白板原先搁在刑侦科，叫张呈软磨硬泡了好些日子，连哄带骗地从张叔手里讨了来。搬上楼那日，恰逢升降机检修，你二人一前一后地抬着这么个庞然大物，磕磕绊绊地爬了三层楼，期间张呈踩了你两脚，你撞了他三回脑袋，末了谁也没肯同谁道歉。",cbText["intro"].slice(0,1)],
      ["白板","便签","你捏着那张早已泛黄的便笺纸，颇为认真地回想了一番，依稀记得是去了街角的烧腊铺子。师父嫌店里头的冻柠茶太甜，张呈从你碗里夹走了两块烧鹅，你便不依不饶地要他拿三块叉烧来换。末了师父实在嫌你二人吵闹，索性又掏了十几块钱，单独斩了半只烧鹅，往你们跟前一搁，这才得了片刻清静。",cbText["memo"].slice(2,3)],
      ["举报信","","你做了这么些年的警察，旁的本事没见长，倒是愈发擅长替两年前的自己出谋划策。",aimFor.get("letter").paragraphs.slice(0,1)],
      ["举报信","","诸如此类的法子，夜深人静时你躺在床上，翻来覆去地想过许多。偶尔想到个妥帖的，心头竟也能生出些失而复得的欢喜，恨不能当即掀了被子下床，赶在张呈出门以前将人拦下。",aimFor.get("letter").paragraphs.slice(2,3)],
      ["举报信","","可是世界上哪有那么多得偿所愿？你能预知一切发生，也没有阻止一切发生的能力。",aimFor.get("letter").paragraphs.slice(4,5)],
      ["胸章","","你打小便是个官迷。念警校时盼着毕业，毕了业又盼着升官，眼瞧着王队长那把椅子，眼馋了也有好些年头。甚至连当上队长以后该办些什么事儿，都私底下琢磨过不下百八十回。",aimFor.get("badge").paragraphs.slice(1,2)],
      ["值班簿","","你颇有些诧异，沾湿了指尖，将那几页薄纸从头数到尾，又从尾数回头去，确是十一个夜班不假。其间有几日下了大雨，有几日停了电，还有一日，你二人为着楼下那家茶餐厅的云吞究竟是鲜虾的还是猪肉的，争论不休，索性冒着瓢泼大雨，亲自去吃了一碗。",aimFor.get("ledger").paragraphs.slice(1,3)],
      ["钥匙","","其实倒也算不得徇私，那本就是你家的钥匙，连带着配钥匙的三块钱都是你掏的。张呈拿到手时还颇有些嫌弃，拎着那枚丑得出奇的塑胶钥匙扣，直往你眼皮子底下送，问你，雷淞然，你究竟上哪儿寻摸来这么个玩意儿？",aimFor.get("key").paragraphs.slice(1,2)],
      ["盆栽","","今年开春，它又抽了两片新叶子。",aimFor.get("plant").paragraphs.slice(3,4)],
      ["荣誉证书","","玻璃蒙了层薄灰，你拿袖口蹭了蹭，底下龙飞凤舞的签名便又清晰起来。",aimFor.get("honor").paragraphs.slice(0,1)],
      ["镜子","","[往我这边站站啊，张呈。]",aimFor.get("mirror").paragraphs.slice(5,6)],
      ["对讲机","","局里头一批配发的对讲机，年头久了，外壳上的黑漆磨得七七八八，连带着侧边那枚通话键也不大灵光，须得拿拇指抵着，使上些力气，才能勉勉强强地将声音递到另一头去。",receiver.intro.slice(0,1)],
      ["白板","张呈与雷淞然 · 同事","你与张呈确是同事，领同一处发下来的薪水，穿同样的制服，逢年过节一道留在局里加班。只是寻常同事之间，大抵用不着连对方睡觉爱往哪边翻身，半夜里踹了被子又该如何替他掖回去，都晓得这样清楚。",cbText["同事"].slice(0,2)]
    ];
    function restorePart(title,text,label){
      if(title===mirrorSummer.title&&!mirrorSummerText.includes(text))return;
      if(typeof text==='string'){
        const match=revisions.find(([name,section,original])=>
          title===name && (label==null || label===section) && text===original);
        if(match && !(edition>=1 && title==='值班簿')){
          for(const line of match[3])rememberReading(title,line,match[1]);
          return
        }
        let h=0;for(const c of text)h=(Math.imul(31,h)+c.charCodeAt(0))>>>0;
        // Preserve read progress when a story changes wording or its former single page is split.
        if(title==='挂钟'&&h===2919772811){for(const line of aimFor.get('clock').paragraphs.slice(0,2))rememberReading(title,line,label);return}
        else if(title==='衣钩'&&h===110041025)text=aimFor.get('hook').paragraphs[0];
        else if(title==='胸章'&&h===12978772)text=aimFor.get('badge').paragraphs[0];
        else if(title==='胸章'&&h===4113596177)text=aimFor.get('badge').paragraphs[1];
        else if(title==='荣誉证书'&&h===3952779597)text=aimFor.get('honor').paragraphs[1];
        else if(title==='钥匙'&&h===29257037)text=aimFor.get('key').paragraphs[1];
        else if(title==='百叶窗'&&h===1659595161)text=aimFor.get('rightBlind').paragraphs[0];
        else if(title==='百叶窗'&&h===4090266737)text=aimFor.get('rightBlind').paragraphs[3];
        else if(title==='值班簿'&&h===1531788378)text=aimFor.get('ledger').paragraphs[2];
        else if(title==='合照'&&h===4005751496)text=aimFor.get('portrait').paragraphs[2];
        else if(title==='举报信'&&h===2540088354)text=aimFor.get('letter').paragraphs[0];
        else if(title==='白板'&&h===2209892672)text=cbText.intro[1];
        if(retired.has(h))return;
        // Revise previously read paragraphs in place without revealing the new ending.
        if(title==='举报信'){
          const letterText=aimFor.get('letter').paragraphs;
          if(h===2970543887)text=letterText[7];
          else if(h===716751495||h===963079497)text=letterText[8];
          else if(h===3020299250)text=letterText[13];
        }
      }
      rememberReading(title,text,label)
    }
    for(const entry of entries){
      if(Array.isArray(entry?.parts)){
        for(const part of entry.parts)restorePart(entry.title,part?.text,part?.label);
      }else if(Array.isArray(entry?.text)){
        for(const text of entry.text)restorePart(entry.title,text)
      }else restorePart(entry?.title,entry?.text)
    }
 }
 // Lay out each paragraph once. Move a paint-only boundary, never split the
 // visible/hidden text again while the player is reading.
 const hiddenInk=typeof Highlight==='function'&&window.CSS?.highlights&&CSS.supports('selector(::highlight(ink-rest))')?new Highlight():null;
 if(hiddenInk)CSS.highlights.set('ink-rest',hiddenInk);
 let inkEpoch=0;
 addEventListener('resize',()=>inkEpoch++);
 document.fonts?.addEventListener?.('loadingdone',()=>inkEpoch++);
 function releaseInk(node,job){
   cancelAnimationFrame(job.raf);
   if(job.range)hiddenInk.delete(job.range);
   else if(node.contains(job.root))node.textContent=job.text;
   tasks.delete(node)
 }
 window.inkFinish=node=>{
   const job=tasks.get(node);if(!job)return false;
   releaseInk(node,job);return true
 };
 function measureInk(job){
   const {scroll,node,root}=job;
   if(!scroll?.clientHeight)return;
   job.epoch=inkEpoch;job.lines=[];job.cursor=0;
   if(scroll.scrollHeight<=scroll.clientHeight+4)return;
   const top=scroll.getBoundingClientRect().top-scroll.scrollTop, probe=new Range();
   const pad=Math.min(18,scroll.clientHeight*.19);
   const bottom=i=>{
     if(!job.range)return root.children[i].getBoundingClientRect().bottom-top;
     probe.setStart(root,i);probe.setEnd(root,i+1);
     return probe.getBoundingClientRect().bottom-top
   };
   // Only find line breaks which will require a scroll. All layout reads
   // happen together, never interleaved with style changes.
   let at=0,edge=scroll.clientHeight;
   while(at<job.text.length){
     let left=at,right=job.text.length;
     while(left<right){
       const mid=(left+right)>>1;
       if(bottom(mid)<=edge+.75)left=mid+1;else right=mid;
     }
     if(left===job.text.length)break;
     at=left+1;
     edge=bottom(left)+pad;
     job.lines.push({at,y:edge-scroll.clientHeight})
   }
 }
// The story cursor still advances by source paragraph. Subpages never change scene triggers or saved history.
 const folios=new Map();
 const lastMarks=/[。！？!?；…\n]/u,softMarks=/[，、：,;:]/u;
 const closing=/[，。、？！：；,.?!;:…—”’》」』】）〕\n]/u,opening=/[“‘《「『【（〔]/u;
 function chooseStop(chars,start,limit){
    const remain=chars.length-start;
    if(remain<=limit)return chars.length;
    const target=remain/Math.ceil(remain/limit);
    let best=-Infinity,stop=start+limit;
    for(let n=1;n<=limit;n++){
      const end=start+n,prev=chars[end-1],next=chars[end];
      if(closing.test(next)||opening.test(prev)||/\s/u.test(next))continue;
      if(/[a-z0-9]/i.test(prev)&&/[a-z0-9]/i.test(next))continue;
      let i=end-1;
      while(i>start&&/[”’》」』】）〕]/.test(chars[i]))i--;
      const mark=chars[i];
      let score=(lastMarks.test(mark)?49:softMarks.test(mark)?32:mark===' '?12:0)-Math.abs(n-target)*.85;
      if(n<Math.min(12,target*.50))score-=35;
      if(remain-n<Math.min(11,target*.5))score-=38;
      if(/[，、,]/.test(mark)&&/^([但可于所]是|[那后]来|只是|[他你她])/.test(chars.slice(end,end+2).join('')))score+=3;
      if(score>best){best=score;stop=end}
    }
    return stop
 }
 function fitPassage(node,source){
    const w=node.clientWidth,h=node.clientHeight;
    if(!w||!h||!source)return [source];
    const chars=Array.from(source),pages=[];
    const style=getComputedStyle(node);
    const line=parseFloat(style.lineHeight)||parseFloat(style.fontSize)*1.55;
    // Measure actual line boxes in the final face, not a device-specific character count.
    const pad=parseFloat(style.paddingTop)+parseFloat(style.paddingBottom);
    const short=touch||innerHeight<=550;
    const hard=short?(innerHeight<=360?48:innerHeight<=470?58:68):102;
    const maxH=Math.min(h-pad+.25,(short?3:4)*line+.25);
    const trial=document.createElement('span');
    trial.style.cssText='display:block;margin:0;padding:0;border:none;white-space:inherit;overflow-wrap:anywhere;line-height:inherit';
    node.replaceChildren(trial);node.scrollTop=0;
    function fits(a,b){
      trial.textContent=chars.slice(a,b).join('');
      return trial.offsetHeight<=Math.round(maxH)&&node.scrollHeight<=h&&node.scrollWidth<=w
    }
    let start=0;
    while(start<chars.length){
      let bound=Math.min(chars.length-start,hard);
      if(!fits(start,start+bound)){
        let a=0,b=bound;
        while(a+1<b){const n=(a+b)>>1;if(fits(start,start+n))a=n;else b=n}
        bound=Math.max(1,a);
      }
      let stop=chooseStop(chars,start,bound);
      // A closing quotation mark can change the preceding line's wrapping.
      while(stop>start+1&&!fits(start,stop))stop=chooseStop(chars,start,stop-start-1);
      pages.push(chars.slice(start,stop).join(''));start=stop;
    }
    return pages
 }
 function renderLeaf(f,animated=true){
   const {node,turn,caption,pages,index}=f;
   const more=index+1<pages.length;
   turn.textContent=more?(node.id==='cbWords'?'继续':'继续　▸'):caption;
   node.dataset.leaf=String(index+1);node.dataset.leaves=String(pages.length);
   node.scrollTop=0;node.dataset.hand='';
   inkPrint(node,pages[index],animated);
   node.scrollTop=0
 }
 function reflowLeaf(f,force=false){
   const {node,turn}=f;
   if(!node.isConnected||!node.clientHeight||!node.clientWidth||turn.hidden||node.closest('[aria-hidden="true"],[hidden]'))return;
   if(node.id==='prose'&&!main.classList.contains('reading'))return;
   const width=node.clientWidth,height=node.clientHeight;
   if(!force&&width===f.width&&height===f.height)return;
   if(node.textContent!==f.pages[f.index])return;
   const before=f.pages.slice(0,f.index).join('').length;
   window.inkFinish(node);
   f.width=width;f.height=height;
   f.pages=fitPassage(node,f.source);
   let offset=0;f.index=0;
   while(f.index<f.pages.length-1&&offset+f.pages[f.index].length<=before)offset+=f.pages[f.index++].length;
   renderLeaf(f,false)
 }
 let reflowTask=0,forceReflow=false;
 function scheduleReflow(force){
   forceReflow=forceReflow||force===true;
   if(!reflowTask)reflowTask=requestAnimationFrame(()=>{
     reflowTask=0;
     for(const f of folios.values())reflowLeaf(f,forceReflow);
     forceReflow=false
   })
 }
 const observeLeaf=window.ResizeObserver?new ResizeObserver(()=>scheduleReflow(false)):null;
 addEventListener('resize',()=>scheduleReflow(false));
 document.fonts?.addEventListener?.('loadingdone',()=>scheduleReflow(true));
 window.inkRead=(node,text,title,tail=false)=>{
   window.inkFinish(node);
   if(rememberReading(title,text))capture();
   const key={prose:'advance',cbWords:'cbTurn',rxProse:'rxTurn'}[node.id];
   const turn=key&&document.getElementById(key);
   if(!turn||turn.hidden||!text){
     folios.delete(node);inkPrint(node,text);return
   }
   const f={node,turn,caption:turn.textContent,source:text,index:0,width:node.clientWidth,height:node.clientHeight};
   folios.set(node,f);observeLeaf?.observe(node);
   f.pages=fitPassage(node,text);if(tail===true)f.index=f.pages.length-1;
   renderLeaf(f);
   if(!f.height||!f.width)scheduleReflow(true)
 };
 window.inkTurn=(node,dir=1)=>{
   if(window.inkFinish(node)&&dir===1)return true;
   const f=folios.get(node);
   if(!f||node.textContent!==f.pages[f.index]||f.index+dir<0||f.index+dir>=f.pages.length)return false;
   f.index+=dir;renderLeaf(f);return true
 };
 window.inkForget=node=>{window.inkFinish(node);folios.delete(node);observeLeaf?.unobserve(node)};

 function inkPrint(node,text,animated=true){
   if(!animated||!text||!pref.rate||reduced){node.textContent=text;return}
   const scroll=node;
   const job={text,node,scroll,raf:0,epoch:-1,count:1,dt:0,last:performance.now(),cursor:0,lines:[]};
   if(hiddenInk){
     const root=job.root=document.createTextNode(text);
     node.replaceChildren(root);
     const range=job.range=new Range();
     range.setStart(root,1);range.setEnd(root,text.length);
     hiddenInk.add(range)
   }else{
     const root=job.root=document.createElement('span');
     for(let i=0;i<text.length;i++){
       const ch=document.createElement('span');ch.textContent=text[i];
       if(i)ch.style.visibility='hidden';root.appendChild(ch)
     }
     node.replaceChildren(root)
   }
   tasks.set(node,job);
   function show(now){
     if(!node.isConnected||!node.contains(job.root)){releaseInk(node,job);return}
     if(job.epoch!==inkEpoch)measureInk(job);
     job.dt+=Math.max(0,Math.min(now-job.last,pref.rate*2.5));
     job.last=now;
     const next=Math.min(text.length,1+Math.floor(job.dt/pref.rate));
     if(next>job.count){
       if(job.range)job.range.setStart(job.root,next);
       else for(let i=job.count;i<next;i++)job.root.children[i].style.visibility='';
       job.count=next;
     }
     while(job.cursor<job.lines.length&&job.lines[job.cursor].at<=next){
       const event=job.lines[job.cursor++];
       if(!scroll.dataset.hand)scroll.scrollTop=event.y
     }
     if(next===text.length){releaseInk(node,job);return}
     job.raf=requestAnimationFrame(show)
   }
   job.raf=requestAnimationFrame(show)
 };


 const closeAudio=()=>{if(sound?.enabled)audioOn()};
 function ensureAudio(){mutedByUser=!pref.volume;if(pref.volume&&!sound?.enabled)audioOn();if(!pref.volume)closeAudio()}
 function turnPage(){
  if(!pref.volume)return;
  if(window.stageCover)return;
  if(!sound?.enabled||terminal.active)return;
  const {a,master}=sound,b=a.createBuffer(1,Math.round(a.sampleRate*.166),a.sampleRate),d=b.getChannelData(0);
  for(let i=0;i<d.length;i++){let u=i/d.length;d[i]=(Math.random()-.5)*.145*(.65+Math.sin(18*u)*.33)*Math.sin(u*PI)}
  const s=a.createBufferSource(),f=a.createBiquadFilter();s.buffer=b;f.type='bandpass';f.frequency.setValueAtTime(1800,a.currentTime);f.frequency.exponentialRampToValueAtTime(810,a.currentTime+.152);s.connect(f);f.connect(master);s.start()
 }
 const soundClick=$('#sound').onclick;
 $('#sound').onclick=()=>{soundClick();pref.volume=!!sound?.enabled;stageMusic.sync();persist(prefKey,pref)};
 $('#eye').onclick=()=>showPins(2400);$('#guide .desktop').innerHTML='WASD 移动　拖动鼠标转动视角　按住 Tab 显示提示<br>点击物品或按 E 查看　Esc 打开菜单';
 for(const [id,title,d,go] of [['transcript','历史记录','M5 4l14-1v17L5 21zM8 9l8-1M8 13l8-1M8 17l5-1M3 7h3M3 12h3M3 17h3','history'],['pause','菜单','M2 6l19-1M4 12l16-1M3 18l18-1','pause']]){
  const key=document.createElement('button');key.id=id;key.title=title;key.setAttribute('aria-label',title);key.innerHTML='<svg viewBox="0 0 24 24"><path d="'+d+'"/></svg>';roomUI.append(key);key.onclick=()=>open(go)
 }
 function syncLabels(){main.style.setProperty('--scale',pref.font);opts.querySelector('[data-go=resume]').disabled=!saved}
 function prefHTML(){
  const pick=(label,key,items)=>'<div class="prefRow"><h3>'+label+'</h3><div>'+items.map(([v,t])=>'<button data-pref="'+key+'" data-v="'+v+'" aria-pressed="'+(+pref[key]===v)+'">'+t+'</button>').join('')+'</div></div>';
  return '<article class="setting">'+pick('声音','volume',[[1,'开'],[0,'关']])+pick('背景音乐','music',[[1,'开'],[0,'关']])+(touch?pick('画质','quality',[[0,'自动'],[1,'高清'],[2,'流畅']]):'')+pick('文字大小','font',[[.92,'小'],[1,'标准'],[1.18,'大']])+pick('逐字速度','rate',[[56,'缓慢'],[33,'自然'],[17,'快速'],[0,'即时']])+pick('转头灵敏度','sensitivity',[[.68,'低'],[1,'中'],[1.38,'高']])+'<div class="prefRow util">'+actBtn('controls')+actBtn('full')+'</div></article>'
 }
 function sceneCard(){return '<section class="lineup"><button data-go="start" aria-label="《旧警察故事》九龙分局"><i>01</i><span>《旧警察故事》九龙分局</span><em></em></button><div><i>02</i>未完待续</div><div><i>03</i>未完待续</div></section>'}
 function open(id){
  if(!(id in menus)||swapping||terminal.active||officeCase.active||observed||drawerMode)return;
  releaseAll();if(locked)document.exitPointerLock();guide(false);hideLabel();pencil.hide();turnPage();
  if(page&&page!==id)prev=page;page=id;
  inside.hidden=false;inside.dataset.view=id;main.classList.add('subopen');front.inert=true;
  $('#subTitle').textContent=menus[id][0];$('#subLatin').textContent=menus[id][1];
  body.replaceChildren();
  if(id==='pause')body.innerHTML=menu(['continue','history','prefs','recenter','cover']);
  if(id==='prefs')body.innerHTML=prefHTML();
  if(id==='controls')body.innerHTML='<article class="leaves playHelp"><section class="deskHelp"><h3>电脑端</h3><p>使用 WASD 控制移动，按住鼠标拖动以转动视角。将鼠标移至物品上方，出现黄色轮廓后，点击或按 E 即可查看。按住 Tab 可高亮显示场景内所有可交互物品。</p><div class="keyHelp"><div><kbd>F</kbd>\u3000切换自由视角</div><div><kbd>E</kbd>\u3000查看物品</div><div><kbd>R</kbd>\u3000回到入口</div><div><kbd>Esc</kbd>\u3000返回或打开菜单</div></div></section><section class="phoneHelp"><h3>手机端</h3><p>请横屏游玩。左手推动轮盘控制移动，右手滑动屏幕转动视角。即使从物品上滑过，也可以正常转动视角。松开轮盘并停稳后，轻点物品即可查看。轻点眼睛图标，可显示场景内的交互提示。</p></section><section class="qualityHelp"><h3>画质说明</h3><p>自动画质模式下，移动或转动视角时将适当降低分辨率，停稳后自动恢复清晰。若希望始终保持高清画面，可在设置中选择「高清」模式。</p></section><section class="readHelp"><h3>阅读提示</h3><p>长段落会自动分页。文字还在出现时，轻点可显示本页全文，再点一下翻到下一页。查看办公室物品时，也可以右滑回看上一页。</p></section></article>';
  if(id==='about')body.append($('#projectAbout').content.cloneNode(true));
  if(id==='series')body.innerHTML=sceneCard();
  if(id==='newgame')body.innerHTML='<article class="leaves"><h3>继续探索还是重新开始？</h3><p><span>已为你保存上次的探索进度。</span>重新开始将清除当前场景的探索进度和历史记录。</p>'+menu(['resume','confirm'])+'</article>';
  if(id==='history')window.showFolio(body,log);
  (body.querySelector('.flBook')||inside).focus({preventScroll:true});body.scrollTop=0;
 }
 function dismiss(){opts.classList.remove('usedStub');prev=page='';inside.hidden=true;body.replaceChildren();front.inert=false;main.classList.remove('subopen');refresh=true;if(!window.stageCover)can.focus({preventScroll:true})}
 function back(){if(prev){const p=prev;prev='';page='';open(p);if(p==='prefs'&&!window.stageCover)prev='pause'}else dismiss()}
 $('#subBack').onclick=back;
 function title(){
  stageMusic.leave();capture();dismiss();running=false;window.stageCover=true;front.hidden=false;front.classList.remove('fading');main.classList.add('cover');releaseAll();spawn();syncLabels();guide(false);hideLabel();pencil.hide();
  if(sound?.enabled)sound.master.gain.setTargetAtTime(.0001,sound.a.currentTime,.12)
 }
 function enter(resuming){
  if(swapping||resuming&&!saved)return;
  turnPage();dismiss();swapping=true;main.classList.add('swapping');front.classList.add('fading');screen.hidden=false;
  const save=resuming?saved:null;ensureAudio();stageMusic.enter(pref.music);
  if(sound?.enabled){const {a,master}=sound;master.gain.cancelScheduledValues(a.currentTime);master.gain.setTargetAtTime(.03,a.currentTime,.12);master.gain.setTargetAtTime(.76,a.currentTime+(reduced?.03:1.1),reduced?.02:.76)}
  setTimeout(()=>{
   window.stageCover=false;front.hidden=true;main.classList.remove('cover');spawn();
   cuePending=true;cueOn=false;cuePhase=0;
   restoreReadingLog(save?.log,save?.edition);window.cbState.restore(save?.cb);receiver.restore(save?.radio);
   terminal.setDone(save?.done);
   memories.forEach(m=>{m.seen=!!save?.seen.includes(m.id);m.el.classList.toggle('read',m.seen)});
   controls.drawer=controls.files=0;[controls.lamp,controls.wall,controls.blinds]=save?.c||[1,1,0];Object.assign(anim,controls);
   if(save){[pos.x,pos.y,yaw,pitch,freeZoom]=save.at;if(pos.x===0&&pos.y===-5.54&&yaw===0&&pitch===-.047&&freeZoom===1)spawn();if(pos.y< -5.773){pos.y=-5.62;if(Math.abs(pitch+.0128)<.0001)pitch=-.044}if(pos.x<-.37&&pos.x>-2.68&&pos.y< -5.25)pos.y=-5.23;refresh=true}
   // Prime the hit regions before the transition hands input to the player,
   // even when the GPU hasn't finished presenting its first frame.
   calcCamera();scene.updateMatrixWorld(true);updatePins();
   running=true;refresh=true;
  },reduced?5:1220);
  setTimeout(()=>{swapping=false;screen.hidden=true;main.classList.remove('swapping');refresh=true;can.focus({preventScroll:true});capture();if(!resuming)guide(true)},reduced?65:3040)
 }
 let validating=false;
 let ticketSound;
 function paperRip(){
  if(!pref.volume)return;
  try{
   const c=ticketSound??=new (window.AudioContext||window.webkitAudioContext)();
   if(c.state==='suspended')c.resume();
   const b=c.createBuffer(1,Math.ceil(c.sampleRate*.86),c.sampleRate),a=b.getChannelData(0);
   let bass=0,p=0,mix=0;
   for(let i=0;i<a.length;i++){
    const t=i/c.sampleRate,u=Math.min(1,Math.max(0,(t-.055)/.525)),phase=23*(.5-.5*Math.cos(u*Math.PI));
    const n=2*Math.random()-1;
    bass+=.19*(n-bass);mix+=.67*(n-mix);
    const v=(u>0&&u<1?.15+.85*Math.exp(-5.8*(phase%1)):0)*(.68+.32*Math.sin(u*Math.PI));
    a[i]=(.19*(mix-bass)+.21*bass)*v+.08*bass*Math.exp(-((t-.62)**2)/.003)+.09*bass*Math.exp(-((t-.035)**2)/.00045);
   }
   let src=c.createBufferSource();src.buffer=b;src.connect(c.destination);src.start();
  }catch{}
 }
 function validateTicket(){
  if(validating||page||swapping)return;
  if(reduced){opts.classList.add('usedStub');open('series');return}
  validating=true;paperRip();
  const stub=opts.firstElementChild,half=stub.firstElementChild,bodyTicket=opts.querySelector('.ticketPage');
  const rip=half.cloneNode(true);
  rip.setAttribute('aria-hidden','true');rip.style.pointerEvents='none';stub.appendChild(rip);
  opts.classList.add('ripping');const begin=performance.now();
  const deckle=Array.from({length:115},(_,i)=>((i%5===2)?1.35:Math.random()*.92).toFixed(2)+'% '+(100*i/115).toFixed(2)+'%');
  rip.style.clipPath='polygon(100% 0,100% 100%,0 100%,'+deckle.reverse().join(',')+')';
  function ripFrame(t){
   const ms=t-begin,q=clamp((ms-55)/525,0,1),p=(.5-.5*Math.cos(q*PI)),f=clamp((ms-580)/455,0,1);
   const dy=50*f*f,cut=100*p;
   half.style.clipPath='inset('+cut+'% 0 0 0)';
   rip.style.clipPath='polygon(100% 0,100% '+cut+'%,0 '+cut+'%,'+deckle.slice(Math.floor(115*(1-p))).join(',')+(p?'':"0 0")+')';
   rip.style.transformOrigin='0 '+cut+'%';
   rip.style.transform='translate('+ (f*56)+'%,'+(dy*2.1-3*f)+'%) rotate('+(f*24)+'deg) skewX('+(-13*q*(1-f))+'deg)';
   rip.style.filter='brightness('+(1+.12*p-.17*f)+')';
   bodyTicket.style.transform='translateX('+(-.49*Math.sin(Math.PI*f))+'%) rotate('+(-.52*Math.sin(Math.PI*f))+'deg)';
   if(ms<990){requestAnimationFrame(ripFrame);return}
   opts.classList.add("usedStub");validating=false;open('series');rip.remove();
   half.removeAttribute('style');bodyTicket.removeAttribute('style');opts.classList.remove('ripping')
  }
  requestAnimationFrame(ripFrame)
 }
 function go(id){
  if(validating)return;
  if(id==='series'&&window.stageCover){validateTicket();return}

  if(id==='start'){if(saved)open('newgame');else enter(false)}
  else if(id==='confirm'&&page==='newgame'&&!swapping){
    saved=null;try{localStorage.removeItem(storage)}catch{}
    enter(false)
  }
  else if(id==='resume')enter(true);
  else if(id==='continue')dismiss();
  else if(id==='recenter'){dismiss();spawn()}
  else if(id==='cover')title();
  else if(id==='full'){if(document.fullscreenElement)document.exitFullscreen();else if(document.documentElement.requestFullscreen)document.documentElement.requestFullscreen().catch(()=>{});else toast('请使用浏览器全屏选项')}
  else open(id)
 }
 for(let layer of [inside,front])layer.addEventListener('click',e=>{
  let k=e.target.closest('[data-go]');if(k&&!k.disabled)go(k.dataset.go);
  const b=e.target.closest('[data-pref]');if(b){
   let f=b.dataset.pref;pref[f]=Number(b.dataset.v);persist(prefKey,pref);syncLabels();if(f==='volume'&&!window.stageCover){ensureAudio();stageMusic.sync()}if(f==='music')stageMusic.option(pref.music);if(f==='quality')size();
   for(let c of body.querySelectorAll('[data-pref="'+f+'"]'))c.setAttribute('aria-pressed',+c.dataset.v===pref[f]);turnPage()
  }
 });
 const clearMark=()=>opts.querySelectorAll('button').forEach(b=>b.classList.remove('picked'));
 opts.firstElementChild.classList.add('picked');opts.onpointermove=clearMark;opts.onmouseleave=clearMark;
 window.addEventListener('keydown',e=>{
  if(document.body.classList.contains('needsRotation'))return;if(page||window.stageCover||swapping){
   if(page&&e.code==='Escape'){e.preventDefault();const collapse=body.querySelector('.flOpen .flDismiss');if(collapse&&collapse.offsetWidth)collapse.click();else back()}
   if(!page&&window.stageCover&&!swapping&&['ArrowUp','ArrowDown','Enter','Space'].includes(e.code)){
    e.preventDefault();const available=[...opts.querySelectorAll('button:not(:disabled)')],idx=available.indexOf(document.activeElement);
    clearMark();if(e.code==='Enter'||e.code==='Space')available[Math.max(0,idx)].click();else available[(Math.max(0,idx)+(e.code==='ArrowUp'?-1:1)+available.length)%available.length].focus()
   }
   if(e.code==='Tab'){const a=[...(page?inside:front).querySelectorAll('button:not(:disabled), input')].filter(b=>b.getClientRects().length);if(a.length){e.preventDefault();let i=a.indexOf(document.activeElement);a[i<0?0:(i+a.length+(e.shiftKey?-1:1))%a.length].focus()}}
   if(!page||!['ArrowRight','ArrowLeft'].includes(e.key))e.stopImmediatePropagation();return
  }
  if(e.code==='Tab'&&!observed&&!officeCase.active&&!receiver.active){e.preventDefault();tab=true;refresh=true}
 },true);
 window.addEventListener('keyup',e=>{if(e.code==='Tab'){tab=false;refresh=true}});
 window.addEventListener('blur',()=>{tab=false;refresh=true;capture()});
 window.addEventListener('pagehide',capture);document.addEventListener('visibilitychange',()=>{if(document.hidden)capture()});
 setInterval(()=>{if(running)capture()},1500);
 function endHints(){clearTimeout(timer);tab=false;pencil.cancel();pencil.hide();main.classList.remove('marking');refresh=true}
 function showPins(ms){tab=true;refresh=true;clearTimeout(timer);timer=setTimeout(()=>{tab=false;refresh=true},ms)}
 $('#trace').onclick=()=>showPins(3400);
 const d=$('#motes');for(let i=0;i<50;i++){
  const u=document.createElement('i'),s=Math.random()*1.9+.4;
  u.style.cssText='width:'+s+'px;height:'+s+'px;left:'+Math.random()*97+'%;top:'+Math.random()*106+'%;animation-duration:'+(10+Math.random()*19)+'s;animation-delay:-'+Math.random()*29+'s;';d.appendChild(u)
 }
 const turn=nodes['Occurrence book'];
 const leaf=new THREE.PlaneGeometry(.101,.119,13,15);
 const corner=new THREE.Mesh(leaf,new THREE.MeshStandardMaterial({color:0xe1c9a1,roughness:.9,side:THREE.DoubleSide}));
 const lp=leaf.attributes.position;
 const orig=lp.array.slice();corner.position.set(.0575,-.087,.01756);corner.visible=false;turn?.add(corner);
 function cameraMotion(dt){
   if(turn&&!reduced){
     const a=(t+7.4)%14,lift=a>10&&a<12.7?Math.pow(Math.sin((a-10)*PI/2.7),3)*(.75+.2*Math.sin(a*7)):0;
     corner.visible=lift>.003&&!focal&&!drawerMode;
     if(corner.visible){
       for(let i=0;i<lp.count;i++){
        const x=orig[i*3],y=orig[i*3+1],k=Math.pow(Math.max(0,(x-y-.029)/.081),2);
        lp.setXYZ(i,x-.014*lift*lift*k*k,y+.014*lift*lift*k*k,.051*lift*k);
       }
       lp.needsUpdate=true;leaf.computeVertexNormals()
     }
   }
 }
 function updateMarks(){
  const active=running&&!window.stageCover&&!observed&&!officeCase.active&&!swapping&&!page;
  main.classList.toggle('marking',active&&tab);
  if(!page&&!swapping&&!window.stageCover&&pencil.pulse())return;
  if(!active){pencil.hide();return}

  const k=gesture?(gesture.moved?null:gesture.item):(hover||locked)?aimed:null;
  const hi=k&&inReach(k)?k:null;
  const ids=tab?(drawerMode?['flyer','key']:memories.map(m=>m.id).filter(id=>!['flyer','key'].includes(id)).concat(['wall','blinds'])):hi?[hi]:[];
  if(ids.length)pencil.draw(ids,hi);else pencil.hide()
 }
 syncLabels();
 return {enter,camera:cameraMotion,updateMarks,open,endHints,hasRead,canReturnToMirror,get quality(){return pref.quality},freeze:()=>!!(page||window.stageCover),get gain(){return pref.sensitivity},get suspended(){return !!page||swapping}}
})();

;(()=>{
 for(const [textId,boxId] of [['cbWords','cbNext']]){
   const text=document.getElementById(textId),box=document.getElementById(boxId);
   let req=0;
   const check=()=>{if(req)return;req=requestAnimationFrame(()=>{req=0;box.classList.toggle('showMoreText',text.scrollHeight>text.clientHeight+text.scrollTop+3)})};
   text.addEventListener('scroll',check,{passive:true});
   for(const t of ['wheel','touchmove'])text.addEventListener(t,()=>text.dataset.hand='1',{passive:true});
   if(window.ResizeObserver)new ResizeObserver(check).observe(text);
   new MutationObserver(check).observe(text,{childList:true,subtree:true,characterData:true});
 }
})();


// A separate view of the real radio. No input audio is acquired or recorded.
const receiver=(()=>{
 const title='对讲机',T=THREE, channels=['刑侦科','总台','9527'];
 const intro=[
   '局里头一批配发的对讲机，年头久了，外壳上的黑漆磨得七七八八。侧边那枚通话键也不大灵光，须得拿拇指抵着，使上些力气，才能勉勉强强地将声音递到另一头去。',
   '你同张呈刚领到这玩意儿那阵子，稀罕得不得了，明明隔着张桌子便能瞧见彼此，偏要一人捧着一部，煞有介事地呼来叫去。'
 ];
 const callouts=['“9527，9527，收到请回答。”','“张呈，别闹了，收到回个话。”','“张呈，张呈。”\n“我是雷淞然。”',''];
 const epilogue=[
   '念警校那会儿，你头一回用对讲机，闹过一个天大的笑话。',
   '彼时张呈奉命守在操场另一头，你捧着那只黑黢黢的机器，扯着嗓子喊了足有十来分钟，眼瞧着远处那人急得直跳脚，又是挥手又是跺脚的，偏生耳朵里听不着半点动静。末了张呈实在没了法子，顶着大太阳横穿了大半个操场，跑到你跟前时，额角的汗珠子顺着下颌直往下淌，气都没喘匀，劈头盖脸便是一顿数落。',
   '“雷淞然，你倒是松手啊！你一直摁着，我这头说话你听得见吗！”',
   '为着这桩蠢事，你足足叫他笑话了十几年。',
   '现在的你早已将这东西使得得心应手，闭着眼睛也能将上头大大小小的按键摸个分明，却仍旧在每一回呼叫过后，低下头去，仔仔细细地瞧一瞧自己的拇指。',
   '你多希望，方才又是自己忘了松手。'
 ];
 const root=document.createElement('section');
 root.id='radioView';root.hidden=true;root.setAttribute('role','dialog');root.setAttribute('aria-modal','true');root.setAttribute('aria-label',title);
 root.innerHTML=[
  '<div id="rxTop"><span>对讲机 <small>TRANSCEIVER</small></span><button id="rxExit" aria-label="放回原处">放回原处　×</button></div>',
  '<div id="rxTray"><div id="rxObject"><canvas id="rxCanvas" tabindex="0" aria-label="拖动旋转模型，轻触顶部旋钮调台，按住机身左侧通话键呼叫"></canvas></div>',
  '<aside id="rxPanel"><div id="rxTuner"><button id="rxPrev" aria-label="上一频道">‹</button><span><i></i> CH <strong id="rxCH">01</strong></span><button id="rxNext" aria-label="下一频道">›</button></div>',
  '<p id="rxGuide">拖动查看机身</p><div id="rxMenu" hidden>',
  '<button data-ch="1"><b>01</b>呼叫刑侦科</button><button data-ch="2"><b>02</b>呼叫总台</button><button data-ch="3"><b>03</b>呼叫9527</button><button data-ch="4"><b>04</b>放回原处</button></div>',
  '<div id="rxStatus" aria-live="polite"></div>',
  '<button id="rxPTT" hidden aria-label="按住通话"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10v4m4-8v12m5-16v20m5-15v10m4-7v4"/></svg><span>按住通话</span></button></aside></div>',
  '<div id="rxCard"><b id="rxCaption"></b><div id="rxProse" tabindex="0"></div><div id="rxReplies" hidden></div><button id="rxTurn">继续　▸</button></div>'
 ].join('');
 main.append(root);
 const $r=k=>root.querySelector('#rx'+k);
 const panel=$r('Panel'),view=$r('Canvas'),channelText=$r('CH'),ptt=$r('PTT'),menu=$r('Menu'),turn=$r('Turn'),words=$r('Prose'),card=$r('Card'),replies=$r('Replies'),status=$r('Status');
 let active=false,channel=1,attempt=0,introRead=false,mode='',advance=null,hold=null,drag=null,utterance=null;
 let graphic=null,squelch=null;
 const alarms=new Set();
 function after(ms,fn){const id=setTimeout(()=>{alarms.delete(id);if(active)fn()},ms);alarms.add(id);return id}
 function clearTimers(){alarms.forEach(clearTimeout);alarms.clear()}
 function initModel(){
   const renderer=new T.WebGLRenderer({canvas:view,alpha:true,antialias:true,powerPreference:'low-power'});
   renderer.outputColorSpace=T.SRGBColorSpace;renderer.setClearColor(0x000000,0);
   const scene=new T.Scene(),cam=new T.PerspectiveCamera(23,1,.025,2.8);
   cam.up.set(0,0,1);
   const radio=nodes.Radio.clone(true);radio.position.set(0,0,0);radio.rotation.set(0,0,0);
   const knob=radio.getObjectByName('RadioKnob'),led=radio.getObjectByName('RadioLED'),side=radio.getObjectByName('RadioPTT');
   const savedAngle=knob?.rotation.z||0,x0=side?.position.x;
   const lightMat=new T.MeshBasicMaterial({color:0xff2c0f});
   const coat=new Map();
   radio.traverse(part=>{
     if(!part.isMesh)return;
     const src=part.material;
     if(src.map&&src.isMeshBasicMaterial)return;
     if(!coat.has(src)){
       const metal=src.metalness>.3||src.shininess>40;
       coat.set(src,new T.MeshStandardMaterial({color:0xffffff,roughness:metal ? .3 : .53,metalness:metal ? .47 : .045,vertexColors:!!part.geometry.attributes.color,side:T.DoubleSide}));
     }
     part.material=coat.get(src)
   });
   led?.traverse(p=>{if(p.isMesh)p.material=lightMat});
   const dims=new T.Box3().setFromObject(radio),center=dims.getCenter(new T.Vector3()),size=dims.getSize(new T.Vector3());
   const glow=new T.PointLight(0xff371b,.00016,.032,1.55);
   glow.position.set(0,-.005,0);led?.add(glow);
   const pivot=new T.Group();pivot.add(radio);radio.position.sub(center);scene.add(pivot);
   const sun=(c,w,x,y,z)=>{const l=new T.DirectionalLight(c,w);l.position.set(x,y,z);scene.add(l)};
   const amb=new T.HemisphereLight(0xfff6ed,0xbd8e6a,1.42);amb.position.set(0,0,1);scene.add(amb);
   sun(0xffedd4,2.8,-.7,-.55,.91);sun(0xffaa59,4.1,.9,.7,.44);sun(0xadcbeb,.85,.6,-.55,.16);
   let spin=.52,pitch=.1,raf=0;
   const ray=new T.Raycaster(),coord=new T.Vector2();
   const anchor=(group,fallback)=>group?new T.Box3().setFromObject(group).getCenter(new T.Vector3()):radio.localToWorld(new T.Vector3(...fallback));
   function draw(){if(!active)return;
     pivot.rotation.set(pitch,0,spin,'ZXY');
     if(side)side.position.x=x0+(hold ? .0025 : 0);
     if(knob)knob.rotation.z=savedAngle-(channel-1)*.61;
     renderer.render(scene,cam)
   }
   function redraw(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;draw()})}
   function layout(){
     if(!active)return;
     const w=view.clientWidth,h=view.clientHeight;
     if(w<1||h<1)return;
     const pr=Math.min(devicePixelRatio||1,touch&&playhouse.quality!==2?3:2,Math.sqrt(1750000/(w*h)));
     if(view.width!==Math.floor(w*pr)||view.height!==Math.floor(h*pr)||renderer.getPixelRatio()!==pr)renderer.setDrawingBufferSize(w,h,pr);
     cam.aspect=w/h;
     const dist=Math.max(size.z*1.095,.15/cam.aspect)/(2*Math.tan(cam.fov*Math.PI/360));
     cam.position.set(0,-dist,.009);cam.lookAt(0,0,0);cam.updateProjectionMatrix();draw()
   }
   function pick(e){
     const r=view.getBoundingClientRect(),x=e.clientX-r.x,y=e.clientY-r.y;
     coord.set(2*x/r.width-1,1-2*y/r.height);ray.setFromCamera(coord,cam);
     let hit=ray.intersectObject(pivot,true)[0]?.object;
     while(hit){if(hit===side)return 'ptt';if(hit===knob)return 'knob';hit=hit.parent}
     const near=(obj,loc,tol)=>{
       const p=anchor(obj,loc).project(cam);
       return Math.hypot(x-(p.x+1)*r.width*.5,y-(1-p.y)*r.height*.5)<tol
     };
     if(Math.sin(spin)>-.18&&near(side,[-.037,-.008,.118],Math.max(15,r.height*.052)))return 'ptt';
     if(near(knob,[.022,0,.161],Math.max(14,r.height*.04)))return 'knob';
     return ''
   }
   function signal(green){
     lightMat.color.setHex(green?0x60ff83:0xff4021);glow.color.setHex(green?0x1aff62:0xff2006);redraw()
   }
   function rotate(x,y){spin+=x;pitch=Math.min(.98,Math.max(-.95,pitch+y));redraw()}
   function reset(){spin=.52;pitch=.10;layout()}
   return {redraw,reset,layout,pick,rotate,signal};
 }
 // A narrow-band receiver bus. The transmitter button only changes playback.
 function startAudio(){
  if(!sound?.enabled)return;
  const {a,master}=sound;
  const output=a.createGain(),air=a.createGain(),band=a.createBiquadFilter();
  output.gain.value=.8;output.connect(master);band.type='bandpass';band.frequency.value=1940;band.Q.value=.86;
  const hiss=a.createBuffer(1,Math.floor(a.sampleRate*2),a.sampleRate),v=hiss.getChannelData(0);
  for(let i=0;i<v.length;i++)v[i]=(Math.random()-.5)*2;
  const loop=a.createBufferSource();loop.buffer=hiss;loop.loop=true;loop.connect(band).connect(air).connect(output);air.gain.value=.024;loop.start();
  function gain(level){air.gain.setTargetAtTime(level,a.currentTime,.033)}
  function hit(delay,len,vol,hz,tone=false){
    const src=tone?a.createOscillator():a.createBufferSource(),env=a.createGain(),s=a.currentTime+delay;
    if(tone){src.type='sine';src.frequency.value=hz;src.connect(env)}
    else{const f=a.createBiquadFilter();src.buffer=hiss;f.type='bandpass';f.frequency.value=hz;f.Q.value=1.26;src.connect(f).connect(env)}
    env.gain.setValueAtTime(.0001,s);env.gain.linearRampToValueAtTime(vol,s+.007);
    env.gain.exponentialRampToValueAtTime(.0001,s+len);env.connect(output);src.start(s);src.stop(s+len+.01)
  }
  function staticBurst(){hit(0,.23,.43,1510);hit(.105,.14,.22,3160);hit(.15,.085,.041,1090,true)}
  function busy(){for(let i=0;i<3;i++)hit(i*.42,.32,.069,470,true)}
  function keyclicks(){
    for(let i=0;i<17;i++){
     const d=.11+i*.121+Math.random()*.074;hit(d,.081,.27,950+Math.random()*1550);hit(d,.05,.081,227,true)
    }
    for(const d of [2.2,2.93,3.77])for(let i=0;i<7;i++)hit(d+.056*i,.22,.062+Math.sin(i*.5)*.065,900+i*330)
  }
  function fragment(n){
    // Unintelligible distant dispatches: short irregular formant-filtered syllables.
    const s=a.currentTime,voice=a.createOscillator();voice.type='sawtooth';
    const bands=[480,1280,2110].map((hz,i)=>{
      const f=a.createBiquadFilter(),g=a.createGain();f.type='bandpass';f.frequency.value=hz;f.Q.value=4.3;
      voice.connect(f).connect(g).connect(output);g.gain.value=0;return [f,g,hz,i]
    });
    let t=s+.02;
    for(let i=0;i<n;i++){
      const len=.09+Math.random()*.13;
      voice.frequency.setValueAtTime(116+Math.random()*55,t);voice.frequency.linearRampToValueAtTime(92+Math.random()*65,t+len);
      for(const [f,g,hz,k] of bands){
        f.frequency.setTargetAtTime(hz*(.66+Math.random()*.67),t,.033);
        g.gain.setValueAtTime(.00001,t);g.gain.linearRampToValueAtTime([.034,.029,.017][k],t+len*.37);g.gain.linearRampToValueAtTime(.00001,t+len)
      }
      t+=len+.018+Math.random()*.04
    }
    voice.start(s);voice.stop(t)
  }
  function chatter(){if(!active)return;if((mode==='intro'||mode==='ready')&&channel!==3&&!hold){staticBurst();fragment(4+Math.floor(Math.random()*3))}
    after(8100+Math.random()*9400,chatter)}
  after(1250,chatter);staticBurst();
  return {gain,staticBurst,busy,keyclicks,fragment,stop(){output.gain.setTargetAtTime(.0001,a.currentTime,.02);loop.stop(a.currentTime+.1);setTimeout(()=>output.disconnect(),150)}}
 }
 function dailyVoice(){
   if(!squelch)return;
   try{
    const ss=window.speechSynthesis;
    const local=ss?.getVoices().find(v=>v.localService&&/^zh[-_]/i.test(v.lang));
    if(local&&!ss.speaking&&!ss.pending){
      const v=new SpeechSynthesisUtterance('总台通报。今日刑侦科值班，雷淞然。');v.voice=local;v.lang=local.lang;v.volume=.45;v.rate=.97;
      v.onend=v.onerror=()=>{if(utterance===v)utterance=null};utterance=v;ss.speak(v);return
    }
   }catch{}
   squelch.fragment(8)
 }
 function stopVoice(){if(utterance){window.speechSynthesis?.cancel();utterance=null}}


 function panelMode(state,s='',green=false){
   mode=state;root.dataset.mode=state;
   const available=state==='ready',tx=state==='tx',idle=state==='listen';
   root.classList.toggle('rxGreen',green);graphic?.signal(green);
   menu.hidden=!available&&!tx;ptt.hidden=!available&&!tx;
   $r('Guide').hidden=state!=='intro';status.textContent=s;
   for(const id of ['Prev','Next'])$r(id).disabled=!available;
   ptt.classList.toggle('rxDown',tx);ptt.setAttribute('aria-pressed',String(tx));
   ptt.querySelector('span').textContent=tx?'松开接收':'按住通话';
   $r('Tray').classList.toggle('rxPlain',idle||state==='story');
   caption()
 }
 function caption(){
   channelText.textContent='0'+channel;
   for(const el of menu.children)el.setAttribute('aria-pressed',String(+el.dataset.ch===channel))
 }
 function line(text,next=null,head=title,record=true,label='继续　▸'){
   window.inkForget(words);advance=next;
   $r('Caption').textContent=head;replies.replaceChildren();replies.hidden=true;
   turn.hidden=!next;turn.textContent=label;turn.disabled=!next;
   words.scrollTop=0;words.dataset.hand='';words.hidden=false;
   card.classList.toggle('rxPrompt',!record);card.classList.remove('rxAnswers');
   card.hidden=false;words.textContent='';
   if(record)window.inkRead(words,text,head);else words.textContent=text;
   words.scrollTop=0;
 }
 function step(){
   if(mode==='tx'||mode==='ready'||hold)return;
   if(window.inkTurn(words))return;
   const cb=advance;advance=null;cb?.()
 }
 const callTitle=()=>title+' · '+channels[channel-1];
 function readSeries(list,done,state='story',i=0){
   panelMode(state,'',state==='story');squelch?.gain(state==='story' ? .015 : .022);
   line(list[i],()=>i+1<list.length?readSeries(list,done,state,i+1):done(),title,true,state==='story'&&i===list.length-1?'放回原处　◇':'继续　▸')
 }
 function options(rows){
   window.inkFinish(words);advance=null;
   panelMode('answer','通话中',true);
   card.classList.add('rxAnswers');turn.hidden=true;replies.hidden=false;replies.replaceChildren();
   rows.forEach(([label,fn],i)=>{
     const b=document.createElement('button');b.dataset.choice=String(i+1);
     b.innerHTML='<small>0'+(i+1)+'</small>'+label;
     b.onclick=e=>{
       e.stopPropagation();
       if(mode!=='answer')return;
       noise(975,.036,.035);
       const trace=document.createElement('span');
       window.inkRead(trace,label,callTitle());window.inkFinish(trace);
       fn()
     };
     replies.append(b)
   })
 }
 function dialogue(text,next=null,action='继续　▸'){
   panelMode('listen','接收中',true);
   line(text,next,callTitle(),true,action)
 }
 function dispatch(){
   squelch?.staticBurst();
   dialogue('张叔：“收到，雷队长！”');
   after(2000,()=>{
     squelch?.staticBurst();
     dialogue('张叔：“那个……雷队长？”',()=>{
       dialogue('雷淞然：“怎么了？”',()=>{
         dialogue('张叔：“这回我能走着来吗？”',()=>options([
          ['准许。',()=>dialogue('张叔：“谢谢领导体恤！”',busy,'结束通话　◇')],
          ['匍匐准备！',()=>dialogue('张叔：“……”',()=>dialogue('张叔：“雷队长，我申请退休。”',busy,'结束通话　◇'))]
         ]),'回答　▸')
       })
     })
   })
 }
 function busy(){
   panelMode('listen','通话结束',true);turn.hidden=true;advance=null;squelch?.busy();after(1190,()=>standby())
 }
 function query(){
   dialogue('总台：“请稍等，正在为您查询。”');status.textContent='查询中';squelch?.keyclicks();
   after(5000,()=>{
     squelch?.staticBurst();
     dialogue('总台：“抱歉，未查询到该警员资料，请确认警员编号。”',()=>{
       dialogue('雷淞然：“九、五、二、七。”',()=>{
         dialogue('总台：“抱歉，未查询到该警员资料。”',()=>{
           dialogue('总台：“请问还有什么可以帮您？”',()=>options([
             ['没有了，谢谢。',()=>{line('没有了，谢谢。',null,callTitle(),false);busy()}]
           ]),'回答　▸')
         })
       })
     })
   })
 }
 function hq(){
   squelch?.staticBurst();
   dialogue('总台：“总台收到，请讲。”',()=>options([
     ['查询今日值班人员。',()=>{dailyVoice();dialogue('总台：“今日刑侦科值班，雷淞然。”',()=>{stopVoice();busy()},'结束通话　◇')}],
     ['查询警员9527。',query]
   ]),'回答　▸')
 }
 function standby(prompt=''){
   root.classList.remove('rxSilence');
   panelMode('ready');squelch?.gain(.023);
   line(prompt||'选择频道，长按机身左侧的通话键或「按住通话」，松开接收。',null,'呼叫'+channels[channel-1],false);
 }
 function tune(n){
   if(mode!=='ready'||hold)return;
   if(n===4){close();return}
   channel=n;graphic?.redraw();noise(720+n*140,.05,.062);squelch?.staticBurst();
   standby()
 }
 function shift(n){tune((channel-1+n+3)%3+1)}
 const phrase=()=>channel===1?'雷淞然：“小张小张，来三楼一趟。”':channel===2?'雷淞然：“九龙分局呼叫总台，收到请回答。”':callouts[attempt];
 function press(id){
   if(!active||mode!=='ready'||hold)return;
   const text=phrase(),start=performance.now();
   hold={id,start,text,raf:0};const h=hold;
   panelMode('tx','发话中');noise(318,.065,.073);squelch?.gain(.009);
   line('',null,callTitle(),false);
   card.classList.remove('rxPrompt');
   root.classList.toggle('rxSilence',!text);
   if(!text){card.hidden=true;return}
   const type=()=>{
     if(hold!==h)return;
     const n=Math.min(text.length,Math.max(1,Math.floor((performance.now()-start)/43)));
     if(h.last!==n){h.last=n;words.textContent=text.slice(0,n)}
     if(n<text.length)h.raf=requestAnimationFrame(type)
   };type()
 }
 function release(id,valid=true){
   if(!hold||hold.id!==id)return;
   const {start,text,raf}=hold;
   hold=null;cancelAnimationFrame(raf);graphic?.redraw();root.classList.remove('rxSilence');
   if(!active)return;
   if(!valid||performance.now()-start<360){standby('请按住通话键，稍后再松开。');return}
   squelch?.staticBurst();squelch?.gain(.05);
   panelMode('listen','接收中',true);
   if(text){line(text,null,callTitle());window.inkFinish(words);words.scrollTop=0}
   if(channel===1){after(1050,dispatch);return}
   if(channel===2){after(1330,hq);return}
   if(attempt<3){
     attempt++;
     after(1170,()=>{panelMode('ready','',true);squelch?.gain(.034)});
     return
   }
   card.hidden=true;root.classList.add('rxSilence');
   after(1840,()=>{
      root.classList.remove('rxSilence');
      readSeries(epilogue,()=>{attempt=0;close()})
   })
 }
 function open(){
   if(active)return;
   releaseAll();if(document.pointerLockElement)document.exitPointerLock();
   hideLabel();guide(false);hover=null;aimed=null;pencil.hide();
   const m=aimFor.get('radio');if(m){m.seen=true;m.el.classList.add('read')}
   root.hidden=false;active=true;main.classList.add('inRadio');
   if(!graphic)graphic=initModel();graphic.reset();
   squelch=startAudio();
   if(!introRead||!playhouse.hasRead(title,intro))readSeries(intro,()=>{introRead=true;standby()},'intro');else standby();
   view.focus({preventScroll:true})
 }
 function close(){
   if(!active)return;active=false;view.classList.remove('hold','hot');
   if(hold)release(hold.id,false);
   clearTimers();advance=null;drag=null;
   window.inkForget(words);stopVoice();squelch?.stop();squelch=null;
   root.hidden=true;root.classList.remove('rxSilence');
   main.classList.remove('inRadio');mode='';releaseAll();can.focus({preventScroll:true});refresh=true
 }
 function startButton(e){
   if(e.button>0||hold||mode!=='ready')return;
   e.preventDefault();e.currentTarget.setPointerCapture(e.pointerId);press(e.pointerId)
 }
 ptt.addEventListener('pointerdown',startButton);
 view.onpointerdown=e=>{
   if(drag||hold||!active||e.button>0)return;
   const hit=graphic.pick(e);
   if(hit==='ptt'&&mode==='ready'){startButton(e);return}
   e.preventDefault();view.setPointerCapture(e.pointerId);view.classList.add('hold');
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,hit,distance:0};
 };
 view.onpointermove=e=>{
   if(!drag){
     if(e.pointerType==='mouse'&&active)view.classList.toggle('hot',mode==='ready'&&!!graphic.pick(e));
     return
   }
   if(drag.id!==e.pointerId)return;
   const x=e.clientX-drag.x,y=e.clientY-drag.y;
   drag.x=e.clientX;drag.y=e.clientY;drag.distance+=Math.hypot(x,y);
   const ratio=3.6/Math.max(120,view.clientWidth);
   graphic.rotate(x*ratio,y*ratio)
 };
 for(const el of [ptt,view]){
   const end=e=>{
     const valid=e.type==='pointerup';
     release(e.pointerId,valid);
     if(drag?.id===e.pointerId){if(valid&&drag.hit==='knob'&&drag.distance<7)shift(1);drag=null;view.classList.remove('hold')}
   };
   for(const k of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(k,end);
 }
 $r('Prev').onclick=()=>shift(-1);$r('Next').onclick=()=>shift(1);
 $r('Exit').onclick=close;
 menu.onclick=e=>{const el=e.target.closest('[data-ch]');if(el)tune(+el.dataset.ch)};
 card.onclick=e=>{if(!e.target.closest('#rxReplies')&&!card.classList.contains('rxAnswers'))step()};
 for(const k of ['wheel','touchmove'])words.addEventListener(k,()=>words.dataset.hand='1',{passive:true});
 root.addEventListener('contextmenu',e=>e.preventDefault());
 for(const k of ['pointerdown','pointerup','pointermove','contextmenu','wheel','click'])root.addEventListener(k,e=>e.stopPropagation());
 window.addEventListener('keydown',e=>{
   if(!active||e.metaKey||e.ctrlKey||e.altKey)return;
   e.stopImmediatePropagation();
   if(e.key==='Tab'){
     e.preventDefault();const a=[...root.querySelectorAll('button:not(:disabled),canvas')].filter(el=>el.getClientRects().length);
     if(a.length)a[(a.indexOf(document.activeElement)+(e.shiftKey?-1:1)+a.length)%a.length].focus({preventScroll:true});
     return
   }
   if(e.code==='Escape'){e.preventDefault();if(!e.repeat)close();return}
   if(e.code==='Space'&&(mode==='ready'||mode==='tx')){
     e.preventDefault();if(!e.repeat)press('keyboard');return
   }
   if(hold||e.repeat)return;
   const n=+e.key;
   if(mode==='answer'&&n>0&&n<=replies.children.length){replies.children[n-1].click();return}
   if(e.key==='Enter'&&document.activeElement?.tagName==='BUTTON'&&root.contains(document.activeElement)&&document.activeElement.getClientRects().length)return;
   if(mode==='ready'){
     if(n>=1&&n<=4)tune(n);
     if(e.key==='ArrowLeft'||e.key==='ArrowRight')shift(e.key==='ArrowLeft'?-1:1)
   }else if(['Enter','Space','KeyE','ArrowRight'].includes(e.code)){e.preventDefault();step()}
 },true);
 window.addEventListener('keyup',e=>{if(active&&e.code==='Space'){e.preventDefault();e.stopImmediatePropagation();release('keyboard')}},true);
 function abortPress(){if(hold)release(hold.id,false);drag=null;view.classList.remove('hold')}
 window.addEventListener('blur',abortPress);
 document.addEventListener('visibilitychange',()=>{if(document.hidden){abortPress();stopVoice()}});
 window.addEventListener('resize',()=>graphic?.layout());
 if(window.ResizeObserver)new ResizeObserver(()=>graphic?.layout()).observe(view);
 return {open,close,get active(){return active},
    intro,epilogue,
    allStoriesRead:()=>playhouse.hasRead(title,[...intro,...callouts.slice(0,3),...epilogue,...["张叔：“谢谢领导体恤！”","张叔：“雷队长，我申请退休。”","总台：“今日刑侦科值班，雷淞然。”","没有了，谢谢。"]]),
    save:()=>({channel,attempt,introRead}),
    restore(s){channel=[1,2,3].includes(s?.channel)?s.channel:1;attempt=[1,2,3].includes(s?.attempt)?s.attempt:0;introRead=!!s?.introRead}
 };
})();



/* Keep the same view, selection, paragraph and world through rotation. */
(()=>{
 const root=document.documentElement, tip=$('#turnDevice'), turn=$('#requestTurn');
 const isPhone=touch||matchMedia('(pointer:coarse)').matches;
 const vv=window.visualViewport;
 let vertical=null;
 function checkDirection(){
   const next=isPhone && window.innerHeight>window.innerWidth;
   root.style.setProperty('--visualTop',(vv?.offsetTop||0)+'px');
   root.style.setProperty('--visualH',(vv?.height||window.innerHeight)+'px');
   if(vertical===next)return;
   vertical=next;
   document.body.classList.toggle('needsRotation',next);
   main.inert=next;tip.setAttribute('aria-hidden',String(!next));
   if(next){
     releaseAll();if(document.pointerLockElement)document.exitPointerLock?.();
     window.dispatchEvent(new Event('blur'));
   }else{refresh=true}
 }
 if(isPhone&&document.fullscreenEnabled&&root.requestFullscreen&&typeof screen.orientation?.lock==='function'){
   turn.hidden=false;
   turn.onclick=async()=>{
     try{
       if(!document.fullscreenElement)await root.requestFullscreen();
       await screen.orientation.lock('landscape');
     }catch(err){turn.hidden=true;$('#orientationHint').textContent='请关闭方向锁定，手动横转手机'}
     checkDirection();
   };
 }
 window.addEventListener('keydown',e=>{if(vertical && e.key!=='Enter'&&e.key!=='Tab'&&e.key!==' '&&e.key!=='Escape')e.stopImmediatePropagation()},true);
 for(const event of ['orientationchange','resize','pageshow'])window.addEventListener(event,checkDirection);
 vv?.addEventListener('resize',checkDirection);vv?.addEventListener('scroll',checkDirection);
 checkDirection();
})();


spawn();size();frameLoop(performance.now());

 if(touch&&renderer.extensions.has('KHR_parallel_shader_compile')){
   await breathe(97);
   try{
     await Promise.race([renderer.compileAsync(scene,camera),new Promise(resolve=>setTimeout(resolve,3500))])
   }catch{/* The normal render path can compile on demand. */}
 }
 playhouse.enter(resume);
}
