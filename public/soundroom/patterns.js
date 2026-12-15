// Every pattern draws the same full-screen quad. Only the active programs run.
export const patterns = [
  { id: 'lacquer', name: 'Lacquer', body: `
    // Cut the spectrum into the grooves of a turning record.
    float r = length(p);
    float angle = atan(p.y, p.x + .00001);
    float band = spectrum(r * 1.55);
    float glint = pow(abs(cos(angle + t*.23 + r*.55)), 12.);
    float groove = sin((r + .0015*sin(angle*3.+t)) * 510. - t*1.6);
    float bevel = pow(.5 + .5*cos(r*81. - a.x*1.7), 7.);
    float shine = (.25 + .75*glint) * (.48 + .25*groove + .4*band);
    float rim = light(r - .16 - a.x*.028, .008);
    float wax = smoothstep(.145,.17,r);
    foil = mix(foil,accent.zxy,.42+.32*cos(angle*2.+t*.46));
    vec3 ink = dye(.21 + shine + .22*bevel, shine*glint + bevel*band*.42);
    ink += foil * (.5*rim + glint*.12 + .15*band);
    return mix(base + mid*.14, ink, wax) + foil*light(r,.015);
  ` },
  { id: 'strata', name: 'Strata', body: `
    // Successive ridges occlude the layers behind them.
    vec3 ink = base;
    for (int i=0; i<15; i++) {
      float row = float(i)/14.;
      float x = p.x*5. + row*3. + t*(.09 + row*.17);
      float y = .76 - row*1.52 + .13*sin(x + 4.*row)
        + .06*sin(x*2.1 - row*5. - t*.26) + .018*cos(x*4. + t*.45);
      y += .09*spectrum(row) + a.x*.07*cos(x+row*9.);
      float d = y - p.y;
      float edge = light(d, .004 + .004*a.z);
      float wash = exp(-max(0.,d)*15.);
      vec3 layer = dye(.17 + .65*wash, .42*wash*(.5+.5*sin(row*10.+t*.14)));
      ink = mix(ink, layer + foil*edge*.47, smoothstep(-.003,.001,d));
    }
    return ink;
  ` },
  { id: 'iris', name: 'Iris', body: `
    // Two counter-rotating fans fold around a common opening.
    float r = length(p);
    float theta = atan(p.y,p.x+.00001);
    float petal = cos(theta*12. + t*.36 + r*8.);
    float inner = cos(theta*8. - t*.41 - r*5.);
    float f = r*(4.8 + .84*petal + .7*inner) - t*.13 - a.x*.38;
    float bloom = .5 + .5*cos(6.283*f);
    float cut = pow(bloom, 9.);
    float band = spectrum(.5+.5*petal);
    vec3 ink = dye(.14 + .72*bloom, cut*.53 + .29*band);
    ink += mix(foil,accent.yzx,.6) * (.18+.24*a.z) * pow(.5+.5*cos(f*37.7), 5.) * bloom;
    return mix(base,ink,smoothstep(.035,.16,r));
  ` },
  { id: 'pollen', name: 'Pollen', body: `
    // Staggered planes of drifting grains with depth-dependent parallax.
    vec3 ink = dye(.18 + .19*sin(p.x*5.+p.y*3.+t*.25),0.);
    for (int i=0; i<5; i++) {
      float z = float(i)*.25;
      vec2 q = p*(38.-33.*z) + vec2(t*.34, -t*(.21+z*.31)) + z*19.;
      q.x += sin(p.y*4. + t*.23 + z*3.)*(.63+a.y);
      vec2 id = floor(q);
      float seed = hash(id);
      vec2 center = vec2(seed,hash(id+3.7))*.58 + .21;
      float d = length(fract(q)-center);
      float glow = .5+.5*sin(t*(.3+seed)+seed*60.);
      float size = .018 + .041*z + .044*spectrum(seed);
      float point = 1.-smoothstep(size*.4,size+.018+z*z*.036,d);
      float halo = light(d,size*2.8);
      ink += mix(accent,mix(foil,accent.zxy,.5*z),seed)*(.6*point + halo*.23)*(.18+.82*glow)*(1.-smoothstep(.15,.21,d));
    }
    return ink;
  ` },
  { id: 'fold', name: 'Fold', body: `
    // Offset rows of triangular facets, lit independently by band.
    vec2 q = turn(.26)*p*8. + vec2(t*.12,-t*.09);
    q.x += .5*q.y;
    vec2 cell = floor(q);
    vec2 uv = fract(q);
    float side = step(uv.x,uv.y);
    float seed = hash(cell + side*31.);
    float beat = spectrum(seed);
    float wave = .5+.5*sin(cell.x*.64-cell.y*.88+t*.48+seed*2.+a.x*1.2);
    float shade = .1 + wave*.48 + beat*.31 + seed*.15;
    float crease = light(uv.x-uv.y,.014);
    float edge = min(min(uv.x,uv.y), min(1.-uv.x,1.-uv.y));
    accent = mix(accent,accent.yzx,.62*seed);
    return dye(shade, wave*wave*(.21+.42*side))*(.66+.34*uv.y)
      + foil*(crease*.28 + light(edge,.012)*.14)*wave;
  ` },
  { id: 'swell', name: 'Swell', body: `
    // The gap between the nearest two moving sites forms a caustic.
    vec2 q = turn(.15*sin(t*.15))*p*5.3;
    q += .24*sin(q.yx*2. + t*.32) + .07*cos(q*4. - t*.41);
    vec2 cell = floor(q);
    vec2 f = fract(q);
    float first = 4., second = 4.;
    for (int x=-1; x<=1; x++) for (int y=-1; y<=1; y++) {
      vec2 offset = vec2(float(x),float(y));
      float seed = hash(cell+offset);
      vec2 drift = sin(vec2(seed*23.,seed*43.)+t*.47+a.x*.7);
      vec2 delta = offset + .5 + drift*.39 - f;
      float d = dot(delta,delta);
      second = min(second,max(first,d));
      first = min(first,d);
    }
    float gap = sqrt(second)-sqrt(first);
    float edge = light(gap,.043+.054*a.y);
    float glow = light(gap,.29);
    mid = mix(mid,accent.yzx,.32);
    return dye(.17+.57*glow+first*.25, edge*.67) + foil*edge*(.14+a.z*.33);
  ` },
  { id: 'silk', name: 'Silk', body: `
    // Fine threads follow several independently curling ribbons.
    vec3 ink = base;
    vec2 q = turn(-.55)*p;
    for (int i=0; i<7; i++) {
      float k = float(i);
      float x = q.x*3. + .4*k + t*.24;
      float bend = .25*sin(x) + .09*sin(x*2.3 - t*.43 + k);
      float d = q.y - (k-3.)*.16 - bend - .08*a.x*cos(x+k);
      float width = .045 + .045*(1.+cos(x)) + .076*spectrum(k/6.);
      float weave = .5+.5*sin(d*275. + k*11. + t*.6);
      float sheet = light(d,width);
      ink += mix(mid,mix(accent,accent.zxy,k*.13),.5+.5*cos(k+t*.17))*sheet*(.18+.29*weave);
      ink += foil*light(abs(d)-width,.004)*.26;
    }
    return ink;
  ` },
  { id: 'moire', name: 'Moiré', body: `
    // Two off-centre print screens drift in and out of registration.
    vec2 origin = vec2(.31*cos(t*.07),.22*sin(t*.083));
    float left = length(p-origin);
    float right = length(p+origin);
    float x = cos(left*140. + t*.57 + a.x*2.);
    float y = cos(right*(132.+a.y*4.) - t*.61);
    float dots = smoothstep(.34,.94,x*y);
    float fringe = .5+.5*cos((left-right)*18.+t*.36);
    return dye(.17 + (x+y+2.)*.17, dots*(.25+.48*fringe))
      + foil*dots*(.18+.21*a.z);
  ` },
  { id: 'relief', name: 'Relief', body: `
    // Perspective slices of the spectrum. Older ridges recede into the distance.
    vec2 uv = v_uv - .5 - (u_pointer-.5)*u_pointerWeight*.12;
    vec3 col = base + mid*.17*(.5+uv.y);
    for(int i=0;i<20;i++) {
      float age = float(19-i)/19.;
      float x = uv.x*(.82+age*.85) + .15*age*sin(t*.2);
      float power = memory(.5+x,age);
      float y = .8*age-.47 + .08*cos(x*7.+t*.3+age*3.) + power*.27;
      float d = y-uv.y;
      float end = 1.-smoothstep(.49,.51,abs(x));
      float edge = light(d,.003+.003*power);
      vec3 line = dye(.15+.46*exp(-max(d,0.)*42.),power*.72);
      line += foil*edge*(.44+.48*power);
      col = mix(col,line*(1.-.53*age),smoothstep(-.005,.001,d)*end);
    }
    return col;
  ` },
  { id: 'echo', name: 'Echo', body: `
    // Read the spectrum around each arc and its recent past along the radius.
    float r = length(p);
    float angle = atan(p.y,p.x+.00001);
    float phase = angle + t*.13 + 2.*r;
    float band = .5+.5*cos(phase*3.);
    float age = clamp((r-.055)*1.13,0.,1.);
    float energy = memory(band,age);
    float trail = memory(band,age-.055);
    float ridge = abs(energy-trail);
    float arc = r*13. - .18*t + .16*sin(phase*6.) - .44*energy;
    float line = light(fract(arc)-.5,.045+ridge*.22);
    vec3 col = dye(.16+energy*.68+line*.32,ridge*.82+line*.35);
    col += foil*line*(.12+.48*energy) + accent.zxy*ridge*.38;
    col *= smoothstep(.046,.105,r);
    return col + foil*light(r-.066-.014*hit,.004)*.67;
  ` },
  { id: 'sand', name: 'Sand', body: `
    // Intersect two vibrating plate modes. Grains gather along the nodes.
    vec2 q = turn(.13*t)*p*6.283;
    float m = 2.+.4*sin(t*.17)+.24*a.x;
    float n = 3.5+.5*cos(t*.12)+.25*a.y;
    float field = sin(q.x*m)*sin(q.y*n)-sin(q.y*m)*sin(q.x*n);
    float dust = hash(floor(gl_FragCoord.xy*.67));
    float vein = light(field,.08+.07*hit);
    float cloud = light(field,.3+.08*a.z);
    vec3 grains = mix(accent.zxy,foil,dust);
    return base + mid*cloud*.42 + grains*(.27*vein+.84*step(1.-cloud*.67,dust)*dust);
  ` },
  { id: 'orbit', name: 'Orbit', body: `
    // Helical strands in perspective around a deep central aperture.
    float r = max(.018,length(p));
    float theta = atan(p.y,p.x+.00001);
    float z = -.57*log(r);
    vec3 col = base;
    for(int i=0;i<4;i++) {
      float k = float(i);
      float angle = theta+t*.19+k*1.57+z*3.;
      float amp = memory(.5+.5*cos(theta+k),z*.6);
      float f = angle*2.+sin(theta*3.-t*.23+k)*(.54+amp*.67);
      float sweep = .5+.5*cos(z*10.+k*2.-t*.52);
      float wire = light(sin(f),.025+.042*amp);
      float tube = light(sin(f),.22+.10*a.x);
      vec3 tint = mix(mid,accent.zxy,k*.24);
      col += (tint*tube*.55 + foil*wire*.66)*(.24+sweep*.76);
    }
    return mix(base,col,smoothstep(.04,.27,r));
  ` },
  { id: 'liquid', name: 'Liquid' },
];

export const patternShader = `
uniform sampler2D u_bands;
uniform float u_hit;
float hit;
float memory(float x,float age) {
  return texture2D(u_bands,vec2((clamp(x,0.,1.)*47.+.5)/48.,(clamp(age,0.,1.)*63.+.5)/64.)).r*u_intensity;
}
float spectrum(float x) { return memory(x,0.); }
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  q += dot(q,q.yzx+33.33);
  return fract((q.x+q.y)*q.z);
}
mat2 turn(float angle) {
  float c=cos(angle), s=sin(angle);
  return mat2(c,-s,s,c);
}
float light(float d, float width) {
  float x = d/width;
  return 1./(1.+x*x);
}
vec3 base, mid, accent, foil;
vec3 dye(float wash, float gleam) {
  return mix(mix(base,mid,clamp(wash,0.,1.)),accent,clamp(gleam,0.,1.));
}
vec3 paint(vec2 p, float t, vec4 a) {
  PATTERN_BODY
}
void main() {
  vec2 scale = u_resolution/min(u_resolution.x,u_resolution.y);
  vec2 p = (v_uv-.5)*scale;
  p -= (u_pointer-.5)*.22*u_pointerWeight;
  base = u_paletteBase;
  mid = u_paletteMid;
  accent = u_paletteAccent;
  foil = mix(accent,vec3(1.,.96,.88),.57);
  hit = u_hit*u_intensity;
  p *= 1.-.023*hit;
  vec3 color = paint(p,u_time,u_audio*u_intensity);
  float grain = hash(gl_FragCoord.xy)-.5;
  float shade = 1.-.32*dot(v_uv-.5,v_uv-.5);
  gl_FragColor = vec4(color*shade*(.89+u_audio.w*u_intensity*.26)+grain*.038,1.);
}`;
