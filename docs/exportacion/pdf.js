import '../vendor/pdf/jspdf.umd.min.js';
import { identidad } from '../modelo.js';
import {Regular,Bold} from '../vendor/pdf/fuentes.js';
import { imagenesDelBloque } from '../adjuntos-informe.js?v=18.1';

const tinta='#102F32', verde='#126557', gris='#50696B', claro='#EAF3EE', lima='#C7EA80', blanco='#FFFFFF';
const fecha=s=>s?s.split('-').reverse().join('/'):'';
const iniciales=s=>s.trim().split(/\s+/).map(p=>p[0]).join('').slice(0,3).toUpperCase();
import {posiciones, principales as orden} from '../posiciones.js';
const tiene=b=>b.comentarios?.trim() || imagenesDelBloque(b).length;
function cruce(i,p) {
  const equipos=[i.equipo||'Equipo analizado',p.rival||'Por determinar'];
  if(p.localia==='Visitante') equipos.reverse();
  return equipos.join(' - ');
}

// Normaliza fotos y adjuntos antes de dibujar. El ancho de pantalla no interviene.
async function imagen(src, circular=false) {
  if(!src) return null;
  const img=new Image();
  img.src=src;
  try { await img.decode(); } catch { throw Error('No se pudo leer una imagen. Comprueba el formato.'); }
  const c=document.createElement('canvas'), ctx=c.getContext('2d');
  if(circular) {
    c.width=c.height=160;
    const lado=Math.min(img.width,img.height);
    ctx.beginPath();ctx.arc(80,80,80,0,Math.PI*2);ctx.clip();
    ctx.drawImage(img,(img.width-lado)/2,(img.height-lado)/2,lado,lado,0,0,160,160);
  } else {
    const k=Math.min(1,1800/Math.max(img.width,img.height));
    c.width=Math.max(1,Math.round(img.width*k));c.height=Math.max(1,Math.round(img.height*k));
    ctx.drawImage(img,0,0,c.width,c.height);
  }
  return {url:c.toDataURL('image/png'),ratio:c.width/c.height};
}

export async function crearPDF(i, seleccion, recursos={}, colorClub=verde) {
  const incluir=k=>seleccion.includes(k);
  const competicion=i.competicion?.nombre??i.liga;
  const doc=new window.jspdf.jsPDF({unit:'mm',format:'a4',orientation:'portrait',compress:true,putOnlyUsedFonts:true});
  for(const [tipo,archivo] of [['normal',Regular],['bold',Bold]]) {
    doc.addFileToVFS(tipo+'.ttf',archivo);
    doc.addFont(tipo+'.ttf','Informe',tipo);
  }
  doc.setProperties({title:i.titulo||i.equipo});
  const fotos=new Map(), logos={};
  if(['plantilla','partidos','once'].some(incluir)) for(const j of i.plantilla) {
    const src=recursos['foto-'+identidad(j)] || j.foto;
    if(src) fotos.set(identidad(j),await imagen(src,true));
  }
  for(const nombre of ['propio','rival','competicion']) logos[nombre]=await imagen(recursos[nombre]);
  const rect=(x,y,w,h,color)=>doc.setFillColor(color).rect(x,y,w,h,'F');
  const linea=(x,y,u,v,c='#C7D8D5',w=.25)=>doc.setDrawColor(c).setLineWidth(w).line(x,y,u,v);
  const fuente=(n,b)=>doc.setFont('Informe',b?'bold':'normal').setFontSize(n);
  function texto(s,x,y,t=10,b=false,color=tinta,alinear='left',max=182) {
    if(s==null||s==='')return;
    s=String(s).replace(/[\r\n]+/g,' ');
    fuente(t,b);
    const ancho=doc.getTextWidth(s);
    if(ancho>max) doc.setFontSize(t*max/ancho);
    doc.setTextColor(color).text(s,x,y,{align:alinear});
  }
  const envolver=(s,w,n=11)=>{fuente(n,false);return doc.splitTextToSize(s||'',w);};
  function poner(img,x,y,w,h) {
    const a=Math.min(w,h*img.ratio), alto=a/img.ratio;
    doc.addImage(img.url,'PNG',x+(w-a)/2,y+(h-alto)/2,a,alto);
  }
  function emblema(tipo,s,x,y,r) {
    if(logos[tipo])return poner(logos[tipo],x-r,y-r,2*r,2*r);
    if(tipo==='competicion'){
      doc.setFillColor(lima).circle(x,y,r,'F');
      texto(iniciales(s),x,y+.17*r,r*1.35,true,tinta,'center',r*1.55);
      return;
    }
    const col=tipo==='propio'?colorClub:'#1B405B',acento=tipo==='propio'?lima:'#F1BC5D';
    doc.setFillColor(col).lines([[1.7*r,0],[0,r],[-.25*r,.5*r],[-.6*r,.4*r],[-.6*r,-.4*r],[-.25*r,-.5*r]],x-.85*r,y-.9*r,[1,1],'F',true);
    rect(x-.7*r,y-.74*r,1.4*r,.1*r,acento);
    texto(iniciales(s),x,y-.05*r,1.6*r,true,blanco,'center',1.45*r);
    for(const a of [-.32,0,.32])rect(x+(a-.07)*r,y+.12*r,.14*r,(a===0?.6:.4)*r,acento);
  }
  let paginas=0,y=0,capitulo='';
  const nueva=()=>{if(paginas++)doc.addPage();};
  function pagina(titulo) {
    nueva();capitulo=titulo;
    emblema('propio',i.club,18,14,4.7);
    texto(i.equipo,26,15.5,10,true,tinta,'left',112);
    texto([i.temporada,i.jornada&&'JORNADA '+i.jornada].filter(Boolean).join('     /     '),196,15.5,9,true,verde,'right',54);
    linea(14,22,196,22);
    texto(titulo,14,36,23,true);
    y=44;
  }
  function espacio(h) { if(y+h>275) pagina(capitulo); }
  function parrafo(s,t=11) {
    if(!s?.trim())return;
    for(const l of envolver(s,181,t)) {espacio(6);texto(l,14,y+4,t);y+=t*.5;}
    y+=3;
  }
  function titulo(s) {
    espacio(20);rect(14,y,1.2,6,verde);texto(s,18,y+4.8,14,true,verde);y+=10;
  }
  function retrato(j,x,cy,r) {
    doc.setFillColor('#E0EBE9').circle(x,cy,r,'F');
    const foto=fotos.get(identidad(j));
    if(foto) poner(foto,x-r,cy-r,2*r,2*r);
    else {
      doc.setFillColor('#6A8987').circle(x,cy-r*.29,r*.37,'F');
      doc.ellipse(x,cy+r*.48,r*.66,r*.35,'F');
    }
    doc.setLineWidth(.25).setDrawColor(blanco).circle(x,cy,r);
  }
  // Coordenadas relativas idénticas a las del editor, incluido el sentido de ataque.
  function campo(c,x,top,w,h) {
    const u=w/100,v=h/100;
    for(let n=0;n<10;n++)rect(x+n*w/10,top,w/10+.01,h,n%2?'#307857':'#276F50');
    doc.setDrawColor('#B2D3B7').setLineWidth(.22);
    doc.rect(x+2*u,top+3*v,96*u,94*v);
    doc.line(x+50*u,top+3*v,x+50*u,top+97*v);
    doc.circle(x+50*u,top+50*v,Math.min(w*.085,h*.17));
    for(const lado of [0,1]) {
      doc.rect(x+(lado?83:2)*u,top+21*v,15*u,58*v);
      doc.rect(x+(lado?93:2)*u,top+36*v,5*u,28*v);
    }
    const k=Math.min(w/120,h/62);
    for(const puesto of c.puestos) {
      const px=x+(c.direccion==='izquierda'?100-puesto.x:puesto.x)*u, py=top+puesto.y*v;
      const j=puesto.jugador;
      retrato(j,px,py-1.6*k,3.55*k);
      doc.setFillColor(lima).circle(px+3.1*k,py-3.5*k,1.95*k,'F');
      texto(j?.dorsal??'–',px+3.1*k,py-2.78*k,6*k,true,tinta,'center',3.65*k);
      rect(px-7.45*k,py+1.6*k,14.9*k,3.9*k,tinta);
      texto(j?.nombre||'Vacante',px,py+4.45*k,7.8*k,true,blanco,'center',14*k);
    }
  }

  if(incluir('portada')) {
    nueva();
    rect(0,0,210,297,'#F5F7F1');
    rect(0,0,210,4,colorClub);
    emblema('propio',i.club,22,21,6);
    texto(i.club,32,22.5,11,true,tinta,'left',90);
    texto(competicion,179,22.5,10,true,verde,'right',51);
    if(competicion||logos.competicion)emblema('competicion',competicion,189,21,6);
    linea(15,35,195,35);
    texto('I N F O R M E   D E   R I V A L',105,58,11,true,verde,'center');
    doc.setLineWidth(.35).setDrawColor('#D6E4DC').circle(105,106,38);
    emblema('rival',i.equipo,105,106,30);
    texto(i.equipo,105,168,36,true,tinta,'center',180);
    texto(i.contexto||i.titulo,105,182,14,false,gris,'center',179);
    rect(0,218,210,79,tinta);
    rect(15,218,30,2,lima);
    for(const [n,[k,v]] of [['TEMPORADA',i.temporada],['JORNADA',i.jornada],['PARTIDO',fecha(i.fechaPartido)]].entries()){
      texto(k,15+n*62,239,9,true,lima);
      texto(v,15+n*62,253,20,true,blanco,'left',56);
    }
    linea(15,270,195,270,'#48605F');
    texto(i.fecha?'Informe del '+fecha(i.fecha):'',195,282,9,false,blanco,'right');
  }
  if(incluir('resumen')){
    pagina('Datos generales');
    texto(i.titulo,14,y+4,13,true,verde);y+=9;
    parrafo([i.contexto,fecha(i.fechaPartido),competicion].filter(Boolean).join('   ·   '));
    parrafo(i.resumen);
  }
  if(incluir('plantilla') && (i.plantilla.length || i.notasEquipo)){
    if(!capitulo||y>210)pagina('Plantilla rival');else { y+=3; titulo('Plantilla rival'); }
    parrafo(i.notasEquipo);
    const cabecera=()=>{
      rect(14,y,182,9,tinta);
      for(const [x,s] of [[17,'FOTO'],[36,'DORSAL'],[61,'JUGADOR'],[111,'POSICIÓN'],[158,'PIE']])texto(s,x,y+6,8,true,blanco);
      y+=9;
    };
    if(i.plantilla.length){espacio(22);cabecera();}
    const jugadores=[...i.plantilla].sort((a,b)=>orden.indexOf(a.posicion)-orden.indexOf(b.posicion)||a.dorsal-b.dorsal);
    jugadores.forEach((j,n)=>{
      if(y+11.5>275){pagina('Plantilla rival');cabecera();}
      if(n%2===0)rect(14,y,182,11.5,claro);
      retrato(j,22,y+5.75,4.35);
      texto(j.dorsal??'–',41,y+7.2,10,true,verde);
      texto(j.nombre,61,y+7.2,10,true,tinta,'left',47);
      texto(posiciones[j.posicion]||j.posicion,111,y+7.2,10);
      texto(j.pie,158,y+7.2,10);y+=11.5;
    });
  }
  if(incluir('partidos') && i.partidos.length) {
    const campos=i.partidos.flatMap(p=>p.campos.map(c=>({p,c})));
    const extras=[];
    if(campos.length) {
      pagina('Partidos analizados');
      const n=campos.length;
      const columnas=n<=3?1:Math.ceil(Math.sqrt(n*.54));
      const filas=Math.ceil(n/columnas), alto=230/filas, ancho=186/columnas-4;
      campos.forEach(({p,c},indice)=>{
        const x=14+(indice%columnas)*(ancho+4), top=44+Math.floor(indice/columnas)*alto;
        const lateral=columnas===1 && n>1;
        const anchoTexto=lateral?55:ancho;
        const k=Math.min(1,alto/85,ancho/81);
        const etiqueta=(s,dy,t,b=false,color=tinta)=>texto(s,x,top+dy*k,t*k,b,color,'left',anchoTexto);
        linea(x,top,x+ancho,top,verde,.45);
        etiqueta([p.jornada&&'J'+p.jornada,p.tipo,fecha(p.fecha),p.localia].filter(Boolean).join('   ·   '),6,9,true,verde);
        const lineas=envolver(cruce(i,p),anchoTexto,12*k);
        const compacto=lineas.length>2;
        (compacto?[cruce(i,p)]:lineas).forEach((l,a)=>etiqueta(l,13+5*a,12,true));
        etiqueta([p.resultado,c.nombre,c.sistema].filter(Boolean).join('   /   '),25,10,true,verde);
        const altoMax=lateral?Math.min(alto-8,78):Math.min(alto-32*k,115);
        const w=Math.min(lateral?123:ancho,altoMax*2);
        const cy=lateral?top+4:top+29*k;
        const h=Math.min(altoMax,w*.63);
        campo(c,lateral?196-w:x+(ancho-w)/2,cy,w,h);
        let cursor=lateral?top+33*k:cy+h+5*k;
        const comentario=[p.campos[0]===c?p.notas:'',c.comentarios].filter(Boolean).join(' ');
        const frases=envolver(comentario,anchoTexto,10*k);
        if(comentario && cursor+(frases.length-1)*4.7*k>top+alto-3) {
          extras.push([cruce(i,p)+' · '+c.nombre,comentario]);
        } else if(comentario) for(const frase of frases){
          texto(frase,x,cursor,10*k,false,gris,'left',anchoTexto);cursor+=4.7*k;
        }
      });
    }
    for(const p of i.partidos.filter(p=>!p.campos.length)){
      extras.push([cruce(i,p),[p.jornada&&'J'+p.jornada,fecha(p.fecha),p.tipo,p.localia,p.resultado,p.notas].filter(Boolean).join(' · ')]);
    }
    if(extras.length) {
      pagina('Notas de los partidos');
      for(const [t,s] of extras){titulo(t);parrafo(s);}
    }
  }
  if(incluir('contexto') && [i.comentariosPartidos,i.motivos,i.generales,...i.bajas].some(Boolean)){
    pagina('Contexto deportivo');
    parrafo(i.comentariosPartidos);
    const bajas=i.plantilla.filter(j=>i.bajas.includes(identidad(j))).map(j=>(j.dorsal??'S/D')+' · '+j.nombre);
    if(bajas.length||i.motivos){titulo('Bajas y dudas');parrafo(bajas.join('     '));parrafo(i.motivos);}
    parrafo(i.generales);
  }
  if(incluir('once')){
    if(capitulo!=='Contexto deportivo'||y>111) pagina('Posible once rival');
    else {y+=5;titulo('Posible once rival');}
    const c=i.prevista;
    texto([c.nombre,c.sistema,'Ataque hacia la '+c.direccion].filter(Boolean).join('    /    '),14,y+4,11,true);
    y+=10;
    campo(c,14,y,182,112);
    y+=120;
    parrafo(c.comentarios);
  }

  async function bloque(b, fase) {
    if(!tiene(b)) return;
    const imagenes=imagenesDelBloque(b);
    const columnas=b.imagenesPorFila===2?2:1;
    const ancho=columnas===2?88:182;
    async function prepararFila(n){
      const fila=[];
      for (const adjunto of imagenes.slice(n,n+columnas)) {
        if(!adjunto.src)throw Error('Falta una imagen del informe. Vuelve a abrirlo antes de exportar.');
        const foto=await imagen(adjunto.src);
        fila.push({foto,alto:Math.min(111,ancho/foto.ratio),
          pie:adjunto.pie?.trim()?envolver(adjunto.pie,ancho-2,9):[]});
      }
      return {fila,alto:Math.max(...fila.map(item=>item.alto)),
        lineas:Math.max(...fila.map(item=>item.pie.length))};
    }
    const primera=imagenes.length?await prepararFila(0):null;
    const comentario=b.comentarios?.trim()?envolver(b.comentarios,181):[];
    fuente(12,true);
    const subtitulo=doc.splitTextToSize(b.titulo.trim()||'Subapartado',181);
    const encabezados=(fase?10:0)+subtitulo.length*6+2;
    const conPrimera=primera?primera.alto+Math.min(primera.lineas,1)*4.5+7:0;
    const grupo=encabezados+comentario.length*5.5+(comentario.length?3:0)+conPrimera;
    const margen=(275-44);
    espacio(grupo<=margen?grupo:Math.min(margen,(fase?10:0)+
      Math.min(subtitulo.length,2)*6+2+(comentario.length?6:conPrimera)));
    if(fase){
      rect(14,y,1.2,6,verde);
      texto(fase,18,y+4.8,14,true,verde);
      y+=10;
    }
    for (const [indice,lineaTitulo] of subtitulo.entries()) {
      espacio(indice===subtitulo.length-1&&comentario.length?12:6);
      texto(lineaTitulo,14,y+4,12,true);
      y+=6;
    }
    y+=2;
    parrafo(b.comentarios);
    for(let n=0;n<imagenes.length;n+=columnas){
      const {fila,alto,lineas}=n===0?primera:await prepararFila(n);
      const reserva=alto+lineas*4.5+7;
      // La primera fila ya se reservó junto al texto cuando el conjunto cabía.
      espacio(n===0&&grupo<=margen?conPrimera:reserva<=margen?reserva:alto+Math.min(lineas,1)*4.5+7);
      fila.forEach(({foto,alto:altoFoto},columna)=>poner(foto,14+columna*94,y,ancho,altoFoto));
      y+=alto+2;
      for(let lineaPie=0;lineaPie<lineas;lineaPie++){
        espacio(5);
        fila.forEach(({pie},columna)=>texto(pie[lineaPie],14+columna*94,y+3.5,9,false,gris,'left',ancho));
        y+=4.5;
      }
      y+=5;
    }
    espacio(6);
    linea(14,y,196,y);y+=6;
  }
  // Los capítulos se componen por separado para poder cambiar el orden en otra edición.
  for(const [id,nombre,fases,general] of [
    ['analisis','Análisis táctico',i.tactica,[]],
    ['propuesta','Propuesta de partido',i.propuesta,i.planGeneral]
  ]){
    const activas=fases.filter(g=>g.bloques.some(tiene));
    if(!incluir(id)||(!activas.length&&!general.some(tiene)))continue;
    pagina(nombre);
    for(const b of general)await bloque(b);
    for(const g of activas){
      for(const [indice,b] of g.bloques.filter(tiene).entries())await bloque(b,indice===0?g.grupo:null);
    }
  }
  if(!paginas)throw Error('Los apartados seleccionados están vacíos.');
  for(let n=1;n<=paginas;n++){
    doc.setPage(n);
    const portada=n===1&&incluir('portada');
    if(!portada)linea(14,280,196,280);
    texto(i.analista,portada?15:14,portada?282:287,8,false,portada?blanco:gris,'left',122);
    if(!portada)texto(n+' / '+paginas,196,287,9,true,verde,'right');
  }
  return doc.output('blob');
}
