import {principales,roles} from './fichas.js';
const clave=s=>String(s??'').trim().normalize('NFC').toLowerCase();
const igual=(a,b)=>clave(a)===clave(b);
const cambios=(actual,datos)=>Object.fromEntries(Object.entries(datos).filter(([k,v])=>v!==''&&v!=null&&String(actual?.[k]??'')!==String(v)));
function numero(s,min,max){
  if(!s) return null;
  const n=Number(s.replace(',','.'));
  if(!Number.isFinite(n)||n<min||n>max||(!Number.isInteger(n)&&min!==0.01)) throw Error('Valor numérico no válido · '+s);
  return n;
}
export function preparar({datos,imagenes},catalogo,jugadores,fechas){
  const estructura=[],filas=[],errores=[],usados=new Set(),mencionados=new Set();
  const copia=structuredClone(catalogo);
  const vistos=new Set(), identidadesNuevas=new Set();
  const multi=new Set(datos.Jugadores.map(r=>r.valores.slice(0,3).map(clave).join('|'))).size>1;
  function archivo(nombre,ruta){
    if(!nombre) return;
    const candidatos=imagenes.filter(i=>{
      const partes=i.ruta.split('/').map(clave);
      const base=partes.pop();
      if(base!==clave(nombre)) return false;
      if(!partes.length) return true;
      const esperada=ruta.map(c=>clave(c).replace('/','-'));
      if(partes.some(p=>/^\d{4}-\d{2}$/.test(p)&&p!==esperada[0])) return false;
      return partes.includes(esperada.at(-1))||(!multi && partes.length===1);
    });
    if(candidatos.length>1) throw Error('Hay varias fotos posibles para '+nombre);
    if(!candidatos.length && nombre) throw Error('Archivo no encontrado · '+nombre);
    const img=candidatos[0];
    if(img && usados.has(img.ruta)) throw Error('Imagen repetida · '+img.ruta);
    if(img) usados.add(img.ruta);
    return img;
  }
  for(const [hoja,rows] of Object.entries(datos)) for(const {n,valores:v} of rows){
    const ref=hoja+' · fila '+n;
    try {
      const [temporada,liga,equipo]=v;
      const periodo=fechas(temporada);
      if(!periodo) throw Error('Temporada no válida');
      const ruta=[periodo.nombre];
      function entidad(lista,nombre,tabla,padres,extras={},foto){
        if(!nombre) throw Error('Falta el nombre de '+tabla);
        let obj=lista.find(x=>igual(x.nombre,nombre));
        if(hoja.toLowerCase()===tabla){
          const key=JSON.stringify([tabla,...ruta.map(clave)]);
          if(vistos.has(key)) throw Error('Registro repetido');
          vistos.add(key);
          const delta=cambios(obj,extras);
          if(!obj||Object.keys(delta).length||foto){
            obj??={nombre,ligas:[],equipos:[]};
            if(!obj.id) lista.push(obj);
            estructura.push({tabla,obj,padres,delta,foto,ref});
          }
        }
        if(!obj) throw Error('No consta '+nombre+'. Añádelo en la hoja '+tabla+'.');
        return obj;
      }
      const t=entidad(copia,periodo.nombre,'temporadas',{},periodo);
      if(hoja==='Temporadas') continue;
      ruta.push(liga);
      const l=entidad(t.ligas,liga,'ligas',{temporada_id:t},{},hoja==='Ligas'?archivo(v[2],ruta):null);
      if(hoja==='Ligas') continue;
      ruta.push(equipo);
      if(t.ligas.some(otra=>otra!==l&&otra.equipos.some(e=>igual(e.nombre,equipo)))) throw Error('El equipo ya está en otra liga de esta temporada.');
      if(hoja==='Equipos'){
        if(v[4]&&!['natural','sintetica'].includes(v[4])) throw Error('Superficie no válida');
        entidad(l.equipos,equipo,'equipos',{liga_id:l,temporada_id:t},{estadio:v[3],superficie:v[4],largo:numero(v[5],0.01,9999.99),ancho:numero(v[6],0.01,9999.99)},archivo(v[7],ruta));
        continue;
      }
      const e=entidad(l.equipos,equipo,'equipos',{});
      const [,,,num,nombre,nombre_deportivo,anio,lugar_nacimiento,pie_dominante,principal,posicion_especifica,sec,procedencia,foto,id]=v;
      if(!nombre) throw Error('Falta nombre y apellidos');
      const dorsal=numero(num,0,2147483647);
      const anio_nacimiento=numero(anio,1000,new Date().getFullYear());
      const secundarias=[...new Set(sec.toUpperCase().split(/[,;]/).map(x=>x.trim()).filter(Boolean))];
      if(secundarias.some(k=>!Object.hasOwn(roles,k))) throw Error('Secundaria desconocida. Usa los códigos de Listas.');
      if(pie_dominante&&!['Derecho','Izquierdo','Ambidiestro'].includes(pie_dominante)) throw Error('Pie no válido');
      if(principal&&!principales.includes(principal)) throw Error('Posición principal no válida');
      const persona={nombre,nombre_deportivo,anio_nacimiento,lugar_nacimiento,pie_dominante,posicion_especifica,secundarias:secundarias.length?secundarias:null};
      const inscripcion={dorsal,posicion_principal:principal,procedencia};
      const opciones=jugadores.filter(j=>igual(j.nombre,nombre)||j.id===id);
      const exacto=id&&opciones.find(j=>j.id===id);
      if(id&&!exacto) throw Error('ID desconocido. Comprueba la ficha.');
      const conflicto=exacto&&(!igual(exacto.nombre,nombre)||(anio_nacimiento&&exacto.anio_nacimiento&&anio_nacimiento!==exacto.anio_nacimiento));
      const key=JSON.stringify([t.nombre,id||[clave(nombre),anio_nacimiento]]);
      if(!opciones.length){
        const firma=JSON.stringify([clave(nombre),anio_nacimiento]);
        if(identidadesNuevas.has(firma)) throw Error('Ya hay un alta con el mismo nombre y año. Inscribe primero una temporada y reutiliza su ficha.');
        identidadesNuevas.add(firma);
      }
      if(vistos.has(key)) throw Error('Jugador repetido en el libro. Para homónimos utiliza sus ID.');
      vistos.add(key);
      const item={t,l,e,ref,persona,inscripcion,opciones,referencia:foto,elegido:conflicto?undefined:exacto||(!opciones.length?null:undefined)};
      filas.push(item);
      if(e.id) mencionados.add(e.id);
    } catch(error){errores.push(ref+' · '+error.message);}
  }
  // La identidad se resuelve antes de asociar fotos. Ni el dorsal ni la carpeta identifican a una persona.
  const disponibles=imagenes.filter(i=>!usados.has(i.ruta));
  const base=ruta=>clave(ruta.split('/').pop());
  const sinExtension=s=>s.replace(/\.(png|jpe?g|webp)$/i,'');
  // El dorsal solo tiene sentido junto al equipo y dentro del lote revisado.
  const normalizar=s=>clave(s).replace(/[\s_]+/g,'_').replace(/_0+(\d+)$/,'_$1');
  const nombreEquipo=f=>f.inscripcion.dorsal==null?'':normalizar(f.e.nombre+'_'+f.inscripcion.dorsal);
  const frecuencia=new Map(), porNombre=new Map();
  for(const f of filas){
    const k=nombreEquipo(f);
    if(k) frecuencia.set(k,(frecuencia.get(k)||0)+1);
  }
  for(const img of disponibles){
    const k=normalizar(sinExtension(base(img.ruta)));
    if(!porNombre.has(k)) porNombre.set(k,[]);
    porNombre.get(k).push(img);
  }
  const pendientes=new Map();
  function evaluar(){
    const conflictos=[],bajas=[],incluidos=new Set(),identidades=new Set();
    const asignadas=new Set(), referencias=new Set();
    for(const f of filas){
      f.foto=undefined;
      const j=f.elegido;
      if(j===undefined){conflictos.push(f.ref+' · Revisa la identidad');continue;}
      const p=j?.plantillas.find(p=>p.temporada_id===f.t.id);
      if(j){
        const k=f.t.nombre+'|'+j.id;
        if(identidades.has(k)) conflictos.push(f.ref+' · Jugador repetido en la temporada');
        identidades.add(k);
      }
      if(p) incluidos.add(p.id);
      f.actual=p;
      f.personal=cambios(j,f.persona);
      f.deportivos=cambios(p,f.inscripcion);
      if(!p && !f.inscripcion.posicion_principal) conflictos.push(f.ref+' · Falta posición principal');
      if(p&&p.equipo_id!==f.e.id) conflictos.push(f.ref+' · Ya inscrito en otro equipo. Usa Cambiar equipo antes de importar.');
      const automatica=j?'j-'+clave(j.id):'';
      const equipo=nombreEquipo(f);
      const ref=clave(f.referencia);
      if(!ref || ref===automatica || (equipo && normalizar(ref)===equipo)){
        const candidatas=equipo && frecuencia.get(equipo)===1 ? porNombre.get(equipo)??[] : [];
        const porId=automatica ? porNombre.get(normalizar(automatica))??[] : [];
        const fotos=[...candidatas,...porId];
        if(fotos.length===1){
          if(asignadas.has(fotos[0])) conflictos.push(f.ref+' · Imagen ya asignada a otra fila.');
          f.foto=fotos[0];
          asignadas.add(f.foto);
        }
        continue;
      }
      const raiz=sinExtension(ref);
      if(raiz.startsWith('j-')&&raiz!==automatica){
        conflictos.push(f.ref+' · La referencia J- no corresponde a esta ficha. Revisa Foto e ID jugador.');
        continue;
      }
      if(referencias.has(raiz)) conflictos.push(f.ref+' · Referencia de foto repetida · '+ref);
      referencias.add(raiz);
      const candidatos=disponibles.filter(i=>raiz===ref?sinExtension(base(i.ruta))===raiz:base(i.ruta)===ref);
      if(candidatos.length>1) conflictos.push(f.ref+' · Hay varias fotos posibles para '+ref+'. Usa nombres únicos.');
      else if(candidatos.length===1){
        if(asignadas.has(candidatos[0])) conflictos.push(f.ref+' · Imagen ya asignada a otra fila.');
        f.foto=candidatos[0];
        asignadas.add(f.foto);
      } else if(f.referencia && ref!==automatica) conflictos.push(f.ref+' · Archivo no encontrado · '+f.referencia);
    }
    const sueltas=disponibles.filter(i=>!asignadas.has(i));
    for(const img of sueltas){
      const f=pendientes.get(img);
      if(f===null) continue;
      if(!f || f.elegido===undefined || f.foto || base(img.ruta).startsWith('j-')){
        conflictos.push(img.ruta+' · Asigna la imagen a una fila libre o elige omitirla.');
        continue;
      }
      f.foto=img;
    }
    for(const j of jugadores) for(const p of j.plantillas) if(mencionados.has(p.equipo_id)&&!incluidos.has(p.id)){
      bajas.push({j,p,e:filas.find(f=>f.e.id===p.equipo_id).e});
    }
    return {conflictos,bajas,sueltas};
  }
  return {estructura,filas,errores,evaluar,pendientes};
}

async function retratoCentrado(file){
  const img=await createImageBitmap(file);
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=320;
  const ctx=canvas.getContext('2d');
  const lado=Math.min(img.width,img.height);
  ctx.fillStyle='white';
  ctx.fillRect(0,0,320,320);
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(img,(img.width-lado)/2,(img.height-lado)/2,lado,lado,0,0,320,320);
  img.close();
  const blob=tipo=>new Promise(resolve=>canvas.toBlob(resolve,tipo,0.84));
  const webp=await blob('image/webp');
  return webp?.type==='image/webp'?webp:blob('image/jpeg');
}
export async function aplicar(plan,bajas,api,prepararEscudo,progreso){
  if(plan.errores.length||plan.evaluar().conflictos.length) throw Error('Quedan incidencias.');
  let realizadas=0;
  for(const fila of [...plan.estructura,...plan.filas]){
    if(fila.foto && fila.usarFoto){
      progreso('Preparando imagen · '+fila.ref);
      fila.blob=await (fila.tabla?prepararEscudo:retratoCentrado)(fila.foto.file);
      if(!fila.blob) throw Error('Foto no válida');
    }
  }
  for(const {tabla,obj,padres,delta,blob,ref} of plan.estructura){
    progreso(ref);
    if(!obj.id){
      const ids=Object.fromEntries(Object.entries(padres).map(([k,p])=>[k,p.id]));
      obj.id=(await api.guardar(tabla,null,{...ids,nombre:obj.nombre,...delta})).id;
    } else if(Object.keys(delta).length) await api.guardar(tabla,obj.id,delta);
    if(blob) await api.guardarEscudo(obj.id,blob,tabla);
    realizadas++;
  }
  for(const f of plan.filas){
    progreso(f.ref+' · '+f.persona.nombre);
    const id=f.elegido?.id||(await api.guardar('jugadores',null,f.personal)).id;
    if(f.blob) f.personal.foto_path=await api.subirFoto(id,f.blob);
    if(f.elegido?Object.keys(f.personal).length:f.blob) await api.guardar('jugadores',id,f.elegido?f.personal:{foto_path:f.personal.foto_path});
    if(!f.actual) await api.guardar('plantillas',null,{...f.deportivos,temporada_id:f.t.id,equipo_id:f.e.id,jugador_id:id});
    else if(Object.keys(f.deportivos).length) await api.modificarInscripcion({id:f.actual.id,jugador:id,temporada:f.t.id,equipo:f.e.id},f.deportivos);
    realizadas++;
  }
  for(const {j,p} of bajas){
    progreso('Baja · '+j.nombre);
    await api.modificarInscripcion({id:p.id,jugador:j.id,temporada:p.temporada_id,equipo:p.equipo_id},null);
    realizadas++;
  }
  return realizadas;
}
