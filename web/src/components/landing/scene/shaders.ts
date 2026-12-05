/**
 * 욕실 장면 셰이더 (GLSL ES 3.00). 승인 시안 V3.2(docs/landing-scroll-v3-2.html)의 그림체를 그대로 옮겼다.
 * 라벨 인쇄 느낌 = 잉크 외곽선(INK) + 푸른 부드러운 그림자 + 가장 어두운 곳의 잔망점(MAIN).
 */
const PLACE = `uniform mat4 uM;uniform float uWide,uDeep,uFull,uWallY,uFur,uSolo;uniform vec3 uLook;
    vec3 place(vec3 p,vec3 n,vec3 id){ float g=id.z;p+=n*uFur; if(id.y>5.5&&id.y<6.5){if(abs(id.x-123.)<.5)p.xy+=uLook.xy;p.y=1.+(p.y-1.)*uLook.z;}
      if(g>.5&&g<1.5){p.x*=uWide;p.y*=uWallY;} else if(g>1.5&&g<2.5){p.x*=uWide;p.z*=uDeep;} else if(g>2.5&&(g<4.5&&uFull<.5||g>3.5&&uSolo>.5))p=vec3(0.,-.03,.3);
      return (uM*vec4(p,1.)).xyz; }`;

/** 그림자 지도(깊이만) */
export const SHADOW_VS = `in vec3 aP,aN;in vec3 aI;uniform mat4 uLV;${PLACE} void main(){gl_Position=uLV*vec4(place(aP,aN,aI),1.);}`;
export const SHADOW_FS = 'void main(){}';

/** 물체: 색 + 외곽선 계산에 쓸 물체 번호·법선 */
export const MAIN_VS = `in vec3 aP,aN,aC,aI;uniform mat4 uPV;uniform mat3 uView;out vec3 vP,vN,vC,vV,vL;flat out vec2 vI;${PLACE}
    void main(){vec3 p=place(aP,aN,aI);vP=p;vL=aP;vN=normalize(mat3(uM)*aN);vV=uView*vN;vC=aC;vI=aI.xy;gl_Position=uPV*vec4(p,1.);}`;
export const MAIN_FS = `in vec3 vP,vN,vC,vV,vL;flat in vec2 vI;layout(location=0)out vec4 o0;layout(location=1)out vec4 o1;
    uniform vec3 uL,uTint,uEye;uniform mat4 uLV;uniform sampler2DShadow uSh;uniform sampler2D uShD;uniform float uPx,uIdAdd,uFurT,uWpp,uSelf;uniform float uFull2,uFur2,uSolo2;
    uniform vec4 uSpot[5],uOcc[14];uniform vec2 uMark[5];uniform int uHero;uniform vec4 uWipe;
    float h(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
    float ns(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}
    float grid(vec2 p,float w){vec2 f=abs(fract(p-.5)-.5),d=fwidth(p);vec2 l=smoothstep(d*(w+.7),d*(w-.3),f);return max(l.x,l.y)*(1.-smoothstep(.15,.5,max(d.x,d.y)));}
    vec2 disk(int i,float n,float a){float t=float(i)*2.39996+a;return sqrt((float(i)+.5)/n)*vec2(cos(t),sin(t));}
    // 가까우면 또렷하고 멀어질수록 흐려지는 그림자(가린 물체까지의 거리로 번짐 폭을 정한다)
    float soft(vec3 s,float a){
      float z=0.,n=0.;
      for(int i=0;i<10;i++){float d=texture(uShD,s.xy+disk(i,10.,a)*.026).r;if(d<s.z-.0016){z+=d;n++;}}
      if(n<.5)return 1.;
      float r=clamp((s.z-z/n)*8.*.085,.0016,.034),v=0.;
      for(int i=0;i<20;i++)v+=texture(uSh,vec3(s.xy+disk(i,20.,a)*r,s.z-.0016-r*.03));
      return v/20.;
    }
    // 표면에 붙은 잔망점: 확대해도 점 크기는 같고, 빈자리에 새 점이 천천히 생긴다(미끄러지지 않는다)
    float dotAt(vec2 p,float r){p=mat2(.7071,-.7071,.7071,.7071)*p;float l=log2(1./(8.4*uPx*uWpp)),f=exp2(floor(l)),b=fract(l);
      vec2 q=(fract(p*f+.5)-.5)/f/uWpp,k=(fract(p*f*2.+.5)-.5)/f/2./uWpp;float e=.6;
      return max(smoothstep(r+e,r-e,length(q)),smoothstep(r*b+e,r*b-e,length(k))*smoothstep(0.,.25,b));}
    float dots(vec3 p,vec3 n,float r){vec3 w=pow(abs(n),vec3(6.));w/=w.x+w.y+w.z;return dotAt(p.zy,r)*w.x+dotAt(p.xz,r)*w.y+dotAt(p.xy,r)*w.z;}
    // 창문 하나가 있는 방: 도자기와 금속에 비치는 빛
    float window(vec3 R,vec3 L,float s){vec3 t=normalize(cross(vec3(0,1,0),L)),b=cross(L,t);vec2 q=vec2(dot(R,t),dot(R,b)-.05);vec2 e=smoothstep(vec2(.30,.38)+s,vec2(.30,.38)-s,abs(q));return e.x*e.y*step(0.,dot(R,L))*mix(1.,smoothstep(.012,.012+s,abs(q.x)),.6);}
    // 마른 물방울 자국: 가장자리만 하얗게 남은 고리
    float rings(vec2 p,float s,float amt){vec2 g=floor(p/s),f=fract(p/s);float v=0.;for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){vec2 o=vec2(x,y);vec3 k=vec3(g+o,7.);float a=h(k*1.7+2.),r=.12+.28*a;vec2 c=o+.2+.6*vec2(h(k+1.3),h(k*2.1+5.));float d=length(f-c);if(h(k*3.3+9.)<amt)v=max(v,smoothstep(.07,.02,abs(d-r))+.28*step(d,r));}return min(v,1.);}
    // 머리카락: 가는 곡선 몇 가닥
    float hairs(vec2 p){float v=0.,e=fwidth(p.x)+fwidth(p.y);for(int i=0;i<9;i++){float a=float(i)*2.4;vec2 c=vec2(cos(a)*.17,sin(a*1.7)*.06+.03);float r=.045+.018*float(i%3);vec2 q=p-c;float t=atan(q.y,q.x)+a;v=max(v,smoothstep(.0019+e,.0010,abs(length(q)-r+.006*sin(t*3.)))*step(0.,sin(t*.5+.4*float(i))));}return v;}
    void main(){
      vec3 c=vC,n=normalize(vN),V=normalize(uEye-vP);float m=vI.y;
      if(uFurT>0.&&(vL.z>.5&&abs(vL.y-1.)<.5&&abs(vL.x)<.75||ns(normalize(vL-vec3(0,.86,0))*21.)*.75+ns(normalize(vL-vec3(0,.86,0))*47.)*.25<uFurT))discard;
      bool obj=m<4.5||m>6.5&&m<9.5;
      if(m>4.5&&m<5.5)c=uTint;
      if(m>.5&&m<1.5&&abs(n.z)>.5){c*=.985+.03*h(vec3(floor(vP.xy/.206),2.));c=mix(c,vec3(.80,.77,.69),grid(vP.xy/.206,1.1*uPx));}
      if(m>1.5&&m<2.5&&n.y>.5){c*=.975+.04*h(vec3(floor((vP.xz+vec2(0,.02))/.24),5.));c=mix(c,vec3(.69,.66,.58),grid((vP.xz+vec2(0,.02))/.24,1.1*uPx));}
      if(m>3.5&&m<4.5&&n.y>.5)c=mix(c,vec3(.55,.66,.86),grid(vP.xz/.1,.9*uPx));
      if(m>2.5&&m<3.5&&abs(n.z)>.5){
        // 거울: 보는 각도에 따라 빛줄기가 움직인다
        float s=fract((vP.x+vP.y*.8)*1.35+.1+V.x*.42-V.y*.2);
        {c=mix(vec3(.80,.885,.955),vec3(.92,.955,.985),smoothstep(1.2,1.95,vP.y+V.x*.25));float k=smoothstep(0.,.012,s)*smoothstep(.13,.118,s)+.8*smoothstep(.165,.172,s)*smoothstep(.2,.193,s);c=mix(c,vec3(1.),k*.85);}
      }
      // 고른 곳은 형광펜처럼 노랗게, 안 닦은 곳은 얼룩
      float hit=0.,mk=0.,film=0.,hair=0.,lime=0.;
      if(obj&&vP.z>-.004)for(int i=0;i<5;i++){
        vec3 q=vP-uSpot[i].xyz; if(i==4||i==3)q.z*=i==4?1.:.42; if(i==4)q.x*=.42; if(i==3)q.x*=1.3;
        float d=length(q)/uSpot[i].w+(ns(vP*26.)-.5)*.16;
        if(uMark[i].x>0.)mk=max(mk,step(d,1.05*uMark[i].x));
        float a=uMark[i].y;if(a<=0.||d>1.2||(i==uHero&&dot(vP,uWipe.xyz)<uWipe.w))continue;
        if(i<2){
          float k=ns(vP*95.+float(i)*7.)*.65+ns(vP*38.)*.35;film=max(film,a*.34*smoothstep(1.1,.3,d));
          hit=max(hit,step(.60+.30*d*d+(1.-a)*.5,k)*step(d,1.15));if(i==0&&n.y>.5)hair=max(hair,hairs(vP.xz-vec2(-1.22,.1))*step(.5,a));
        }else if(i!=4||m>2.5&&m<3.5)lime=max(lime,rings(i==2?vP.xz:i==3?vP.zy:vP.xy,i==2?.017:.030,a*.8*smoothstep(1.15,.5,d)));
      }
      c=mix(c,vec3(.60,.55,.47),film);c=mix(c,vec3(1.,.83,.23),mk);c=mix(c,vec3(.43,.38,.29),hit*.85);c=mix(c,vec3(.20,.15,.13),hair);
      c=mix(c,mk>.5?vec3(1.,.97,.80):m>2.5&&m<3.5?vec3(.99,1.,1.):vec3(.60,.70,.74),lime*.8);
      vec4 s=uLV*vec4(vP+n*.012,1.);s.xyz=s.xyz*.5+.5;float l=dot(n,uL);
      {
        float ig=fract(52.9829*fract(dot(floor(gl_FragCoord.xy),vec2(.06711,.00584))))*6.283;
        float sh=l>-.25?soft(s.xyz,ig):0.,nv=max(0.,dot(n,V)),fr=pow(1.-nv,3.);vec3 R=reflect(-V,n);
        bool dust=m>4.5&&m<5.5,cer=m>7.5&&m<8.5,water=m>9.5,met=m>6.5&&m<7.5;if(cer&&mk<.5)c*=vec3(.955,.965,.985);
        // 맞닿은 곳: 벽과 바닥이 만나는 모서리, 때·기둥이 바닥에 닿는 자리
        float ao=1.;
        if(m>.5&&m<2.5){float e=n.y>.5?vP.z:vP.y;ao*=1.-.20*exp(-max(0.,e)/.07);}
        for(int i=0;i<14;i++){if(uOcc[i].w<=0.||float(i)==uSelf)continue;vec3 q=uOcc[i].xyz-vP;float d=length(q),k=uOcc[i].w/max(d,uOcc[i].w);ao*=1.-.62*k*k*k*clamp(dot(n,q/d)*.9+.25,0.,1.);}
        if(n.y>.5&&vP.y<.02){vec2 q=(vP.xz-vec2(0.,.3))/vec2(.135,.115);ao*=1.-.55*(1.-uSolo2)*exp(-max(0.,length(q)-1.)*3.6);if(uFull2>.5&&uSolo2<.5){q=(vP.xz-vec2(-1.22,.37))/vec2(.14,.2);ao*=1.-.42*exp(-max(0.,length(q)-1.)*3.6);}}
        float lam=dust?smoothstep(-.7,1.,l):cer?smoothstep(-.75,.75,l):smoothstep(-.35,.55,l);
        float lit=lam*mix(dust?.42:.16,1.,sh);
        vec3 shade=dust?vec3(.60,.60,.68):vec3(.655,.735,.90);
        vec3 k=mix(shade,vec3(1.,.998,.988),lit)*mix(vec3(.56,.61,.75),vec3(1.),ao);
        if(met){
          float t=R.y+.16*R.x;vec3 e=mix(vec3(.47,.54,.67),vec3(.84,.89,.95),smoothstep(-.55,-.02,t));e=mix(e,vec3(.60,.67,.79),smoothstep(0.,.05,t)*smoothstep(.55,.1,t));e=mix(e,vec3(.95,.97,1.),smoothstep(.35,.75,t));
          c=mix(e,c,mk)*mix(vec3(.78,.83,.93),vec3(1.),lit)*mix(vec3(.7),vec3(1.),ao)+window(R,uL,.05)*.5*(.3+.7*sh);
        }else{
          c*=k;
          if(cer)c=mix(c,vec3(1.),window(R,normalize(uL+vec3(0,.12,0)),.035)*.92*(.15+.85*sh)*(1.-mk*.5))+vec3(.05,.06,.08)*fr;
          if(m>2.5&&m<3.5)c+=vec3(.10,.11,.12)*fr;
          if(water){c=mix(vec3(.94,.98,1.),vec3(.42,.63,.84),pow(1.-nv,1.25))*mix(vec3(.86,.91,1.),vec3(1.),lit);c=mix(c,vec3(1.),window(R,normalize(uL+V*.5),.05)*.95);}
          if(dust){vec3 q=normalize(vL-vec3(0,.86,0));float g=ns(q*21.)*.75+ns(q*47.)*.25;c*=.80+.30*g+uFur2*.9;c+=uTint*vec3(.24,.23,.22)*pow(1.-nv,1.7);}
          if(m>5.5&&m<6.5)c=mix(c,vec3(1.),window(R,normalize(uL+V*.8),.08)*.95);
        }
        // 가장 어두운 곳에만 잔망점
        if(!met&&m!=6.){float dk=1.-lit*ao,r=uPx*(.55+.75*smoothstep(.45,.9,dk));float a=smoothstep(.45,.66,dk);if(a>0.)c=mix(c,c*vec3(.45,.54,.86),(dust?0.:dots(vP,n,r))*a*.8);}
      }
      o0=vec4(c,1.);o1=vec4((vI.x+uIdAdd)/255.,normalize(vV).xy*.5+.5,1.);
    }`;

/** 잉크 외곽선 + 화면 합성 */
export const INK_VS = `in vec3 aP;void main(){gl_Position=vec4(aP.xy,0.,1.);}`;
export const INK_FS = `uniform sampler2D uA,uB,uD;uniform float uPx,uLine;uniform vec2 uNF;out vec4 o;
    float lin(float d){return uNF.x*uNF.y/(uNF.y-d*(uNF.y-uNF.x));}
    float isDust(float r){float i=floor(r*255.+.5);return i>119.&&i<200.&&mod(i,6.)<.5?1.:0.;}
    void main(){
      ivec2 p=ivec2(gl_FragCoord.xy),S=textureSize(uA,0)-1;vec4 a=texelFetch(uA,p,0),b=texelFetch(uB,p,0);
      float d=texelFetch(uD,p,0).r,z=lin(d),e=0.,f=0.,g=0.,id=b.r*255.;bool soft=id>119.&&id<200.;float fuzz=isDust(b.r);
      for(int i=0;i<16;i++){
        float t=float(i)*.3927;vec2 k=vec2(cos(t),sin(t));float R=(i%2==0?1.4:.75)*uPx*uLine;ivec2 q=ivec2(round(k*R));
        ivec2 u=clamp(p+q,ivec2(0),S);vec4 c=texelFetch(uB,u,0);fuzz=max(fuzz,isDust(c.r));
        g+=step(.5,abs(c.a-b.a));e+=step(.002,abs(c.r-b.r));
        // 물체 안쪽의 꺾인 선은 가늘고 옅게
        if(i%2==0&&c.a>.5&&b.a>.5&&!soft){
          f+=smoothstep(.36,.7,length(c.gb-b.gb)*2.);
          ivec2 v=clamp(p-q,ivec2(0),S);float dd=texelFetch(uD,u,0).r+texelFetch(uD,v,0).r-2.*d;
          f+=.8*smoothstep(.02,.05,abs(dd)*z*z*(uNF.y-uNF.x)/(uNF.x*uNF.y));
        }
      }
      float ink=max(max(smoothstep(0.,.42,g/16.),.9*smoothstep(.1,.5,e/16.)),.5*smoothstep(.12,.6,f/8.));
      ink*=1.-.42*fuzz;vec3 col=mix(a.rgb,mix(vec3(.078,.086,.11),vec3(.20,.16,.11),fuzz),ink);float al=max(a.a,ink);o=vec4(col*al,al);
    }`;

/** 샤워부스 유리와 비치는 벽 */
export const PANE_VS = `in vec3 aP;uniform mat4 uPV;out vec3 vP;void main(){vP=aP;gl_Position=uPV*vec4(aP,1.);}`;
export const PANE_FS = `in vec3 vP;uniform sampler2D uD;uniform vec3 uEye;uniform float uK,uWall,uPx,uDirty,uBlade;out vec4 o;float hh(float x){return fract(sin(x*91.7)*437.5);}
      void main(){if(gl_FragCoord.z>texelFetch(uD,ivec2(gl_FragCoord.xy),0).r)discard;
      vec3 V=normalize(uEye-vP);
      if(uWall>.5){vec2 q=vP.xy/.206,d=fwidth(q),f=abs(fract(q-.5)-.5);vec2 l=smoothstep(d*(.5*uPx+.6),d*(.5*uPx-.4),f);vec2 w=fwidth(vP.xy)*1.1*uPx;
        float edge=max(step(1.75-w.x,abs(vP.x)),step(2.06-w.y,vP.y)),a=max(edge*.9,.07+.13*max(l.x,l.y));o=vec4(vec3(1.)*a,a)*uK;return;}
      float fr=pow(1.-abs(V.x),2.5),s=fract((vP.z*1.1+vP.y*.8)*.9+V.z*.5),k=smoothstep(0.,.012,s)*smoothstep(.11,.098,s)+.7*smoothstep(.15,.157,s)*smoothstep(.185,.178,s);
      float a=mix(.13,.34,fr);vec3 c=mix(vec3(.70,.87,.95),vec3(.93,.97,1.),fr);c=mix(c,vec3(1.),k);a=max(a,k*.5);if(uBlade<8.9){c=mix(vec3(.80,.90,.96),c,.35);a=max(a,.5);}
      if(uDirty>0.&&vP.y<uBlade){float g=0.;for(int j=0;j<2;j++){float u=vP.z*(j==0?27.:41.)+float(j)*.37,id=floor(u)+float(j)*50.,w=abs(fract(u)-.5+.10*sin(vP.y*23.+id*3.)),top=.75+.6*hh(id),len=(.25+.55*hh(id+7.))*uDirty;
        float in1=step(vP.y,top)*step(top-len,vP.y)*step(.35,hh(id+3.));g=max(g,in1*(.35+.45*smoothstep(.04,.0,abs(w-.16)))*step(w,.2));g=max(g,smoothstep(.016,.012,length(vec2((fract(u)-.5+.10*sin((top-len)*23.+id*3.))/(j==0?27.:41.),vP.y-top+len)))*step(.35,hh(id+3.))*.8);}
        g*=smoothstep(.3,.36,vP.z)*smoothstep(.78,.72,vP.z);c=mix(c,mix(vec3(.50,.66,.82),vec3(1.),smoothstep(.45,.85,g)),min(1.,g*1.6));a=max(a,min(.85,g*1.1));}
      o=vec4(c*a,a)*uK;}`;
