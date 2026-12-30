import { crearCampograma, crearId } from './modelo.js?v=18.1';
import { principales } from './posiciones.js';

// Conservamos solo la estructura de los capítulos, nunca los apuntes del ejemplo.
function estructura(fases) {
  return fases.map(({grupo,bloques})=>({
    grupo,bloques:bloques.map(({titulo})=>({titulo,comentarios:'',imagen:''}))
  }));
}

export function nuevoInforme(base,temporada,liga,equipo,analista,filas) {
  const plantilla=filas.map(({jugadores:j,dorsal,posicion_principal,procedencia})=>({
    id:j.id, dorsal, nombre:j.nombre_deportivo || j.nombre, completo:j.nombre,
    posicion:posicion_principal, pie:j.pie_dominante || '', ruta:j.foto_path,
    anioNacimiento:j.anio_nacimiento, posicionEspecifica:j.posicion_especifica,
    secundarias:j.secundarias, procedencia
  })).sort((a,b)=>principales.indexOf(a.posicion)-principales.indexOf(b.posicion)
    || (a.dorsal??Infinity)-(b.dorsal??Infinity) || a.nombre.localeCompare(b.nombre,'es'));
  return {
    equipoId:equipo.id, equipo:equipo.nombre, liga:liga.nombre, temporada:temporada.nombre, temporadaId:temporada.id,
    titulo:'Informe de rival · '+equipo.nombre, analista, plantilla,
    club:'',jornada:'',fecha:'',fechaPartido:'',contexto:'',resumen:'',notasEquipo:'',
    comentariosPartidos:'',bajas:[],motivos:'',generales:'',
    prevista:crearCampograma({nombre:'Posible alineación'}),
    partidos:[{id:crearId(),rival:'',tipo:'Liga',fecha:'',jornada:'',localia:'Local',
      resultado:'',notas:'',campos:[crearCampograma({nombre:'Once inicial'})]}],
    tactica:estructura(base.tactica),propuesta:estructura(base.propuesta),
    planGeneral:base.planGeneral.map(({titulo})=>({titulo,comentarios:'',imagen:''}))
  };
}

// Las URL privadas solo existen en esta pestaña y sirven también para el PDF.
export async function cargarFotos(api,plantilla) {
  const cola=plantilla.filter(j=>j.ruta);
  let errores=0;
  async function siguiente() {
    while(cola.length){
      const j=cola.shift();
      let url;
      try {
        url=URL.createObjectURL(await api.imagen(j.ruta));
        const img=new Image();
        img.src=url;
        await img.decode();
        j.foto=url;
      } catch {
        if(url)URL.revokeObjectURL(url);
        errores++;
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(5,cola.length)},siguiente));
  return errores;
}

export function clubesDe(temporada) {
  return (temporada?.ligas||[]).flatMap(liga=>liga.equipos.map(equipo=>({...equipo,liga})))
    .sort((a,b)=>a.nombre.localeCompare(b.nombre,'es')||a.liga.nombre.localeCompare(b.liga.nombre,'es'));
}

export function elegirClub(informe, equipo) {
  informe.club = equipo?.nombre || '';
  informe.clubId = equipo?.id || null;
  informe.escudoPropio = equipo?.escudo_path || null;
}

export function conectarRival(api,analista,base,mostrar,puedeDescartar,cuenta,actualizarCatalogo) {
  const panel=document.querySelector('#elegir-rival');
  const form=panel.querySelector('form');
  const {temporada,club,liga,rival}=form.elements;
  const boton=form.querySelector('button'),estado=panel.querySelector('p');
  const editor=document.querySelector('#app');
  let temporadas=[],ocupado=false;
  const esquema=estructura(base.tactica);
  const plantillaBase={tactica:esquema,propuesta:estructura(base.propuesta),
    planGeneral:base.planGeneral.map(({titulo})=>({titulo}))};
  const seleccion=()=>temporadas.find(t=>t.id===temporada.value);
  const competicion=()=>seleccion()?.ligas.find(l=>l.id===liga.value);
  const ordenar=lista=>[...lista].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  const claveClub='ultimo-club-propio:'+cuenta().id;
  let preferencia=null;
  try { preferencia=JSON.parse(localStorage.getItem(claveClub)); } catch {}
  function recordarClub(equipo) {
    preferencia=equipo?{id:equipo.id,nombre:equipo.nombre,liga:equipo.liga.nombre}:null;
    try { localStorage.setItem(claveClub,JSON.stringify(preferencia)); } catch {}
  }
  function opciones(control,lista,rotulo){
    control.replaceChildren();
    if(rotulo||!lista.length)control.add(new Option(lista.length?rotulo:'Sin registros',''));
    for(const x of lista)control.add(new Option(x.nombre,x.id));
    control.disabled=!lista.length;
  }
  function actualizar(){
    boton.disabled=!rival.value;
    estado.textContent='Elige un equipo y pulsa Cargar plantilla para iniciar otro informe.';
  }
  rival.onchange=actualizar;
  liga.onchange=()=>{
    opciones(rival,ordenar(competicion()?.equipos||[]).filter(e=>e.id!==club.value),'Selecciona un equipo');
    actualizar();
  };
  club.onchange=()=>{
    const equipo=clubesDe(seleccion()).find(e=>e.id===club.value);
    recordarClub(equipo);
    if(equipo)liga.value=equipo.liga.id;
    liga.onchange();
  };
  temporada.onchange=()=>{
    const clubes=clubesDe(seleccion());
    opciones(club,clubes.map(e=>({id:e.id,nombre:e.nombre+' · '+e.liga.nombre})),'Selecciona el club propio');
    opciones(liga,ordenar(seleccion()?.ligas||[]));
    const coincidencias=clubes.filter(e=>e.nombre===preferencia?.nombre&&e.liga.nombre===preferencia?.liga);
    const recordado=clubes.find(e=>e.id===preferencia?.id)||(coincidencias.length===1?coincidencias[0]:null);
    club.value=recordado?.id||'';
    const primera=seleccion()?.ligas.find(l=>l.nombre==='1ª Asturfútbol');
    if(recordado||primera)liga.value=recordado?.liga.id||primera.id;
    liga.onchange();
  };
  async function leer(){
    boton.disabled=true;
    try {
      temporadas=await api.leer();
      opciones(temporada,temporadas);
      const inicial=temporadas.find(t=>t.nombre==='2026/27');
      if(inicial)temporada.value=inicial.id;
      boton.textContent='Cargar plantilla';
      temporada.onchange();
      actualizarCatalogo(temporadas);
    }catch{
      estado.textContent='No se pudo consultar la base de datos. Comprueba tu conexión.';
      boton.textContent='Reintentar';
      boton.disabled=false;
    }
  }
  form.onsubmit=async ev=>{
    ev.preventDefault();
    if(ocupado)return;
    if(!temporadas.length)return leer();
    const t=seleccion(),l=competicion(),e=l?.equipos.find(x=>x.id===rival.value);
    const propio=clubesDe(t).find(x=>x.id===club.value);
    if(!e)return;
    if(!puedeDescartar('iniciar un informe de '+e.nombre))return;
    ocupado=true;
    const controles=[...form.elements,...['preview','pdf','abrir-informes','guardar-informe'].map(id=>document.getElementById(id))];
    const anteriores=controles.map(c=>c.disabled);
    controles.forEach(c=>c.disabled=true);
    editor.inert=true;
    let cargado=false;
    estado.textContent='Cargando la plantilla de '+e.nombre+'…';
    try {
      const filas=await api.plantilla(e.id);
      const nuevo=nuevoInforme(plantillaBase,t,l,e,analista,filas);
      elegirClub(nuevo,propio);
      nuevo.escudoRival=e.escudo_path||null;
      nuevo.competicion=propio&&propio.liga.id!==l.id
        ?{id:'',nombre:'',logo:null}
        :{id:l.id,nombre:l.nombre,logo:l.logo_path||null};
      estado.textContent='Cargando fotografías de '+e.nombre+'…';
      const errores=await cargarFotos(api,nuevo.plantilla);
      mostrar(nuevo,ordenar(l.equipos).map(x=>x.nombre));
      cargado=true;
      estado.textContent=e.nombre+' · '+filas.length+' jugadores · '+nuevo.plantilla.filter(j=>j.foto).length+' fotos.'+
        (errores?' No se pudieron descargar '+errores+' fotos.':'');
    } catch {
      estado.textContent='No se pudo cargar la plantilla. Comprueba la conexión e inténtalo de nuevo.';
    } finally {
      editor.inert=false;
      ocupado=false;
      controles.forEach((c,i)=>{if(c.id!=='guardar-informe'||!cargado)c.disabled=anteriores[i]});
    }
  };
  leer();
  return {
    recordarClub(equipo){
      recordarClub(equipo);
      const rivalAnterior=rival.value,ligaAnterior=liga.value;
      temporada.onchange();
      if([...liga.options].some(o=>o.value===ligaAnterior)&&rivalAnterior){
        liga.value=ligaAnterior;
        liga.onchange();
        if([...rival.options].some(o=>o.value===rivalAnterior))rival.value=rivalAnterior;
        actualizar();
      }
    }
  };
}
