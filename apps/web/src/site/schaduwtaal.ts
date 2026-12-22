/** De shaders van de opening. Gras, veld, lucht en regen delen dezelfde lampen, balschaduw en mist. */

export const GEDEELD = /* glsl */ `
uniform vec3 uLamp[4]; uniform vec4 uAan; uniform vec3 uBal; uniform float uBalR; uniform vec3 uKleur; uniform float uTijd; uniform float uHoog;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float ruis(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float ruis3(vec2 p){ return ruis(p)*.55+ruis(p*2.1+7.)*.3+ruis(p*4.3+3.)*.15; }
// Vier lampen geven vier schaduwen onder de bal, zoals bij een avondwedstrijd.
float schaduw(vec3 p, vec3 L){ vec3 n=normalize(L-p); float t=dot(uBal-p,n); if(t<0.) return 1.;
  float d=length(p+n*t-uBal), z=uBalR*.18+t*.045; return smoothstep(uBalR-z,uBalR+z,d); }
float omsluiting(vec3 p){ vec3 d=uBal-p; float a=length(d); return 1.-clamp(uBalR*uBalR/(a*a)*clamp(d.y/a+.25,0.,1.)*1.15,0.,.97); }
float streep(float d,float w,float a){ return 1.-smoothstep(w-a,w+a,abs(d)); }
float kader(vec2 p,vec2 m,float w,float a){ vec2 q=abs(p)-m; float d=max(q.x,q.y); return 1.-smoothstep(w-a,w+a,abs(d)); }
// De belijning. p.x is over de breedte, p.y over de lengte.
float lijnen(vec2 p,float a){ float w=.055+uHoog*.07; float l=0.;
  bool binnen=abs(p.x)<21.+w&&abs(p.y)<32.+w;
  l=max(l,kader(p,vec2(21.,32.),w,a));
  if(binnen){ l=max(l,streep(p.y,w,a)); l=max(l,streep(length(p)-6.,w,a)); l=max(l,1.-smoothstep(.12-a,.12+a,length(p)));
    vec2 q=vec2(p.x,abs(p.y)); l=max(l,kader(q-vec2(0.,32.),vec2(11.,9.),w,a)); l=max(l,kader(q-vec2(0.,32.),vec2(5.5,3.5),w,a));
    l=max(l,1.-smoothstep(.12-a,.12+a,length(q-vec2(0.,25.))));
  } return l; }
vec3 lucht(vec3 r){ float h=max(r.y,0.);
  vec3 c=mix(vec3(.0050,.0105,.0165),vec3(.0006,.0013,.0030),smoothstep(0.,.45,h));
  for(int i=0;i<2;i++){ float d=max(dot(r,normalize(uLamp[i]-cameraPosition)),0.);
    c+=uAan[i]*vec3(.62,.80,1.)*(pow(d,10.)*.0035+pow(d,60.)*.028+pow(d,700.)*.4); }
  return c; }
vec3 mist(vec3 c,vec3 p){ vec3 v=p-cameraPosition; float a=length(v); return mix(lucht(v/a),c,exp(-a*mix(.013,.0008,uHoog))); }
vec3 lampkleur(int i){ return i<2?vec3(.80,.92,1.08):vec3(1.06,1.,.92); }
`;

export const GRAS_V = /* glsl */ `
${GEDEELD}
attribute vec2 aPlek; attribute vec4 aGril;
uniform vec2 uMidden; uniform float uVlak; uniform vec2 uMaat;
varying vec3 vP; varying vec3 vN; varying float vT; varying float vWit; varying float vTint; varying float vZij;
void main(){
  vec2 w=mod(aPlek*uVlak-uMidden,uVlak)-uVlak*.5+uMidden;
  float rand=smoothstep(uVlak*.5,uVlak*.36,length(w-uMidden));
  float t=position.y; vec2 naarBal=w-uBal.xz; float bd=length(naarBal);
  float geplet=uBal.y<uBalR*1.6?smoothstep(uBalR*.95,uBalR*.25,bd):0.;
  float hoogte=uMaat.y*(.55+.75*aGril.x)*rand*(1.-.88*geplet);
  float a=aGril.y*6.2832; vec2 zij=vec2(cos(a),sin(a)), leun=vec2(-zij.y,zij.x);
  float wind=ruis(w*1.7+uTijd*vec2(.35,.2))-.5;
  vec2 buig=leun*(.25+.75*aGril.z)*.62+vec2(.35,.1)*wind;
  if(bd<uBalR*1.3&&uBal.y<uBalR*1.6) buig+=naarBal/max(bd,.001)*smoothstep(uBalR*1.3,uBalR*.4,bd)*.9;
  float breed=uMaat.x*(.7+.6*aGril.w)*(1.-pow(t,2.2));
  vec3 p=vec3(w.x,0.,w.y); p.xz+=zij*position.x*breed+buig*hoogte*t*t; p.y+=hoogte*t*(1.-.22*t*dot(buig,buig));
  vec3 as=normalize(vec3(buig.x*2.*t,1.,buig.y*2.*t));
  vN=cross(vec3(zij.x,0.,zij.y),as)+vec3(zij.x,0.,zij.y)*position.x*1.3;
  vP=p; vT=t; vTint=aGril.w; vZij=position.x; vWit=lijnen(w,.012);
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
}`;

export const GRAS_F = /* glsl */ `
${GEDEELD}
varying vec3 vP; varying vec3 vN; varying float vT; varying float vWit; varying float vTint; varying float vZij;
void main(){
  vec3 V=normalize(cameraPosition-vP), N=normalize(vN); if(dot(N,V)<0.) N=-N;
  vec3 basis=mix(vec3(.004,.020,.008),vec3(.024,.098,.026),vT*vT)*(.5+.95*vTint);
  basis=mix(basis,vec3(.34,.37,.36),vWit*(.35+.65*vT));
  float ao=omsluiting(vP)*mix(.16,1.,vT*vT);
  vec3 c=basis*.10*ao; float dauw=step(.72,fract(vTint*17.3))*smoothstep(.55,.95,vT);
  for(int i=0;i<4;i++){ vec3 l=uLamp[i]-vP; vec3 L=normalize(l); float s=schaduw(vP,L)*uAan[i];
    float d=dot(N,L), voor=max(d,0.), door=max(-d,0.)*(.5+pow(max(dot(-V,L),0.),3.)*2.2);
    vec3 H=normalize(L+V); float g=pow(max(dot(N,H),0.),70.)*(1.1+dauw*5.)*(1.-.6*vWit);
    c+=lampkleur(i)*s*ao*(basis*(voor*.75+door*vec3(1.05,1.2,.6))*1.15+g*.36*vT); }
  c=mist(c,vP); if(!(c.r+c.g+c.b<60.)) c=vec3(0.); gl_FragColor=vec4(min(c,vec3(2.2)),1.);
}`;

export const VELD_V = /* glsl */ `varying vec3 vP; void main(){ vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;
export const VELD_F = /* glsl */ `
${GEDEELD}
varying vec3 vP; uniform sampler2D uTekst; uniform vec4 uTekstVak; uniform float uTekstZ; uniform float uTekstAan;
void main(){
  vec3 V=normalize(cameraPosition-vP); float afst=length(cameraPosition-vP); vec2 p=vP.xz;
  float n=ruis3(p*vec2(38.,24.)), g=ruis3(p*.35), kl=ruis3(p*5.);
  float baan=smoothstep(-.12,.12,sin(p.y*3.14159/4.)); 
  vec3 basis=mix(vec3(.008,.036,.015),vec3(.021,.084,.027),n*.6+kl*.4)*mix(1.,1.35,uHoog);
  basis*=mix(.78,1.18,baan)*mix(.8,1.15,g);
  float aa=max(fwidth(p.x),fwidth(p.y))*.6+.004;
  float buiten=smoothstep(23.,30.,max(abs(p.x),abs(p.y)-11.)); basis*=mix(1.,.45,buiten)*mix(1.,mix(1.,.05,smoothstep(0.,15.,length(max(abs(p)-vec2(18.,29.),0.)))),uHoog);
  basis=mix(basis,vec3(.60,.65,.63),lijnen(p,aa)*(.72+.28*n));
  // Nat gras: de normaal wiebelt, het licht trekt lange strepen.
  vec3 N=normalize(vec3((ruis(p*31.)-.5)*.34,1.,(ruis(p*27.+9.)-.5)*.62));
  float ao=omsluiting(vP); vec3 c=basis*.12*ao; float fres=pow(1.-max(V.y,0.),5.);
  float nabij=smoothstep(.2,3.,afst);
  for(int i=0;i<4;i++){ vec3 L=normalize(uLamp[i]-vP); float s=mix(schaduw(vP,L),1.,uHoog)*uAan[i];
    vec3 H=normalize(L+V); float sp=pow(max(dot(N,H),0.),60.)*(.12+fres*1.5)*nabij;
    vec2 d=p-uLamp[i].xz*.55; float poel=.55+.6*exp(-dot(d,d)/620.);
    c+=lampkleur(i)*s*ao*poel*(basis*max(L.y,.32)*1.05+sp*.55*(1.-uHoog*.8)); }
  // De letters spiegelen in het natte veld.
  vec3 R=reflect(-V,normalize(vec3(N.x*.35,1.,N.z*.25))); float t=(uTekstZ-vP.z)/R.z;
  if(t>0.&&uTekstAan>.01){ vec3 q=vP+R*t; vec2 uv=(q.xy-uTekstVak.xy)/uTekstVak.zw;
    if(uv.x>0.&&uv.x<1.&&uv.y>0.&&uv.y<1.){ vec4 x=textureLod(uTekst,uv,3.5); c+=x.rgb*x.a*fres*.5*uTekstAan*exp(-uv.y*1.6); } }
  c=mist(c,vP); if(!(c.r+c.g+c.b<60.)) c=vec3(0.); gl_FragColor=vec4(min(c,vec3(2.2)),1.);
}`;

export const LUCHT_V = /* glsl */ `varying vec3 vR; void main(){ vR=position; vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.); gl_Position=p.xyww; }`;
export const LUCHT_F = /* glsl */ `
${GEDEELD}
varying vec3 vR;
void main(){ vec3 r=normalize(vR); float a=atan(r.x,-r.z);
  vec3 c=lucht(r); c+=vec3(.0035,.005,.007)*ruis3(vec2(a*3.+uTijd*.01,r.y*9.))*smoothstep(.6,.05,r.y);
  float bomen=.022+.020*ruis3(vec2(a*14.,1.))+.010*ruis(vec2(a*70.,4.)); 
  c=mix(c*.22,c,smoothstep(bomen-.0015,bomen+.0015,r.y)); gl_FragColor=vec4(c,1.); }`;

export const LETTER_V = /* glsl */ `varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vec4 p=modelMatrix*vec4(position,1.); vP=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }`;
export const LETTER_F = /* glsl */ `
${GEDEELD}
varying vec2 vUv; varying vec3 vP; uniform sampler2D uTekst; uniform float uLaag; uniform float uTekstAan; uniform float uVeeg; uniform float uBlijf;
void main(){ vec4 t=texture2D(uTekst,vUv); float w=fwidth(t.a)*.75+.001; float a=smoothstep(.5-w,.5+w,t.a);
  float dicht=smoothstep(.25,1.7,distance(cameraPosition,vP)); a*=step(hash(gl_FragCoord.xy*.37),dicht*uBlijf*1.02);
  if(a<.02) discard; vec3 k=t.rgb/max(t.a,.001);
  float licht=dot(uAan,vec4(.10,.10,.42,.42));
  float veeg=exp(-pow((vUv.x+vUv.y*.25-uVeeg)*5.,2.));
  float grond=smoothstep(0.,.22,vUv.y);
  vec3 c=k*(.012+licht*(.70+.12*vUv.y)*mix(.62,1.,grond))+k*veeg*licht*.22;
  if(uLaag>0.) c=k*(.01+dot(uAan.xy,vec2(.10)))*(1.-uLaag*.6)+vec3(.5,.7,1.)*.05*dot(uAan.xy,vec2(.5));
  gl_FragColor=vec4(mix(lucht(normalize(vP-cameraPosition)),c,.985)*1.,a); }`;

export const REGEN_V = /* glsl */ `
${GEDEELD}
attribute vec3 aZaad; varying float vA; varying float vU;
void main(){ vec3 vak=vec3(9.,7.,11.); vec3 val=vec3(.5,-5.2,.25)*(.75+.5*fract(aZaad.x*9.7));
  vec3 q=aZaad*vak+val*uTijd-cameraPosition-vec3(0.,0.,-4.5); q=mod(q,vak)-vak*.5; vec3 p=q+cameraPosition+vec3(0.,0.,-4.5);
  vec3 as=normalize(val), oog=normalize(cameraPosition-p); vec3 z=normalize(cross(as,oog)); float a=distance(cameraPosition,p);
  vec3 r=normalize(p-cameraPosition); float g=0.;
  for(int i=0;i<2;i++) g+=uAan[i]*pow(max(dot(r,normalize(uLamp[i]-cameraPosition)),0.),7.);
  g+=(uAan.z+uAan.w)*.07;
  vA=g*smoothstep(.5,1.6,a)*smoothstep(6.5,3.,a)*step(0.,p.y)*(1.-uHoog); vU=position.y;
  p+=z*position.x*(.0007+a*.00045)+as*position.y*(.10+.16*fract(aZaad.y*5.3));
  gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }`;
export const REGEN_F = /* glsl */ `varying float vA; varying float vU; void main(){ gl_FragColor=vec4(vec3(.72,.86,1.)*vA*.55*sin(clamp(vU,0.,1.)*3.1416),1.); }`;

export const DRUP_V = /* glsl */ `
${GEDEELD}
attribute vec4 aWorp; uniform float uTrap; uniform float uF; uniform float uSpoor; varying float vA;
void main(){ vec3 p; float g;
  if(aWorp.w<.68){ float t=uTrap*1.5; p=vec3(0.,.02,0.)+aWorp.xyz*t*vec3(1.6,2.6,2.)-vec3(0.,2.6,0.)*t*t; vA=smoothstep(0.,.02,uTrap)*smoothstep(.75,.3,uTrap)*step(0.,p.y); g=.0014+.0042*pow(fract(aWorp.w*91.),3.); }
  else { float t=fract(uTijd*.35+aWorp.w*37.); p=uBal+normalize(aWorp.xyz)*uBalR*(1.+t*2.2)+vec3(.0,-.10*t*t,.22*t); vA=uSpoor*(1.-t)*smoothstep(0.,.06,t); g=.0010+.0024*pow(fract(aWorp.w*91.),2.); }
  vec4 m=viewMatrix*vec4(p,1.); gl_Position=projectionMatrix*m; gl_PointSize=clamp(g*uF/max(-m.z,.05),0.,46.); }`;
export const DRUP_F = /* glsl */ `varying float vA; void main(){ vec2 q=gl_PointCoord*2.-1.; float d=dot(q,q); if(d>1.||vA<.01) discard;
  float rand=smoothstep(.25,1.,d)*.55, glans=smoothstep(.16,.0,length(q-vec2(-.3,-.38)))*2.4, onder=smoothstep(.6,.0,length(q-vec2(.25,.5)))*.35;
  gl_FragColor=vec4(vec3(.75,.88,1.)*(rand*.35+glans*.75+onder*.5)*vA,1.); }`;

export const RING_F = /* glsl */ `
varying vec2 vUv; uniform vec3 uKleur; uniform float uVul; uniform float uZicht;
void main(){ vec2 q=(vUv*2.-1.)*1.3; float r=length(q); float a=atan(q.x,q.y)/6.28318; if(a<0.) a+=1.; float w=fwidth(r)*.9;
  float n=a*60., m=abs(fract(n+.5)-.5)/60.*6.28318*r; bool vijf=mod(floor(n+.5),5.)<.5;
  float bin=vijf?.80:.845; float tik=(1.-smoothstep(.004-w*.5,.004+w,m))*smoothstep(bin-w,bin+w,r)*(1.-smoothstep(.885-w,.885+w,r));
  float aan=step(a,uVul); float baan=smoothstep(.925-w,.925+w,r)*(1.-smoothstep(.950-w,.950+w,r));
  vec3 c=tik*mix(vec3(.16),uKleur*1.25,aan)+baan*mix(vec3(.05),uKleur*1.5,aan);
  float kop=length(q-vec2(sin(uVul*6.28318),cos(uVul*6.28318))*.9375); c+=uKleur*(exp(-kop*kop*900.)*3.+exp(-kop*kop*90.)*.2);
  gl_FragColor=vec4(c*uZicht,1.); }`;
export const UV_V = /* glsl */ `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`;

export const GLOED_F = /* glsl */ `
varying vec2 vUv; uniform float uSterk;
void main(){ vec2 q=vUv*2.-1.; float r=length(q); float k=max(0.,1.-r);
  float c=k*k*k*.075+exp(-r*r*140.)*.8+exp(-q.y*q.y*5200.)*pow(max(0.,1.-abs(q.x)),4.)*.42;
  gl_FragColor=vec4(vec3(.70,.86,1.)*c*uSterk,1.); }`;

export const EIND_F = /* glsl */ `
uniform sampler2D tDiffuse; uniform float uTijd; uniform float uRand; varying vec2 vUv;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
void main(){ vec2 q=vUv-.5; float r=dot(q,q); vec2 s=q*r*.010*uRand;
  vec3 c=vec3(texture2D(tDiffuse,vUv+s).r,texture2D(tDiffuse,vUv).g,texture2D(tDiffuse,vUv-s).b);
  c*=1.-smoothstep(.12,.62,r)*.62*uRand; c=1.-exp(-c*1.75);
  c=max(c-.0025,0.); c=mix(12.92*c,1.055*pow(max(c,vec3(.0031308)),vec3(1./2.4))-.055,step(.0031308,c));
  c=mix(c,c*c*(3.-2.*c),.55);
  c+=(hash(gl_FragCoord.xy+fract(uTijd)*61.)-.5)*.028; gl_FragColor=vec4(c,1.); }`;

/** De bal: een voetbal van 12 vijfhoeken en 20 zeshoeken, met naden, korrel en regendruppels. */
export const BAL_KOP = /* glsl */ `
varying vec3 vObj; uniform vec4 uVlakken[32]; uniform vec3 uKleur; uniform mat3 uDraai; uniform float uNat; uniform mat3 normalMatrix;
vec3 bGrad; float bNaad; float bVijf; vec3 bDruppel; float bNat;
vec3 h33(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx); }
void balVlak(vec3 n){ float a=-9.,b=-9.; vec4 A=vec4(0.),B=vec4(0.);
  for(int i=0;i<32;i++){ vec4 v=uVlakken[i]; float d=dot(n,v.xyz); if(d>a){ b=a;B=A;a=d;A=v; } else if(d>b){ b=d;B=v; } }
  bNaad=a-b; bGrad=A.xyz-B.xyz; bVijf=A.w*(1.-0.)+B.w*0.; if(B.w>.5&&A.w<.5) bVijf=-1.;
  bDruppel=vec3(0.); bNat=0.;
  for(int k=0;k<2;k++){ float s=k==0?11.:23.; vec3 p=n*s, c=floor(p); 
    for(int x=-1;x<=1;x++)for(int y=-1;y<=1;y++)for(int z=-1;z<=1;z++){ vec3 g=c+vec3(x,y,z); vec3 r=h33(g+float(k)*17.); 
      if(r.z>.46) continue; vec3 m=normalize(g+.2+r*.6); vec3 e=(n-m)*s; float d=length(e), R=.13+.30*r.x*r.y; if(abs(length(g+.2+r*.6)-s)>.5) continue;
      if(d<R){ float u=d/R; bDruppel=e/R*(.55+.9*u*u); bNat=1.; } } } }
`;
