import { crearCampograma, crearId } from './modelo.js';
import { principales } from './posiciones.js';

// Conservamos solo la estructura de los capítulos, nunca los apuntes del ejemplo.
function estructura(fases) {
  return fases.map(({grupo,bloques})=>({
    grupo,bloques:bloques.map(({titulo})=>({titulo,comentarios:'',imagen:''}))
  }));
}

export function nuevoInforme(base,temporada,liga,equipo,analista,filas) {
  const plantilla=filas.map(({jugadores:j,dorsal,posicion_principal})=>({
    id:j.id, dorsal, nombre:j.nombre_deportivo || j.nombre, completo:j.nombre,
    posicion:posicion_principal, pie:j.pie_dominante || '', ruta:j.foto_path
  })).sort((a,b)=>principales.indexOf(a.posicion)-principales.indexOf(b.posicion)
    || (a.dorsal??Infinity)-(b.dorsal??Infinity) || a.nombre.localeCompare(b.nombre,'es'));
  return {
    equipoId:equipo.id, equipo:equipo.nombre, liga:liga.nombre, temporada:temporada.nombre,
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
async function cargarFotos(api,plantilla) {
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

export function conectarRival(api,analista,base,mostrar) {
  const panel=document.querySelector('#elegir-rival');
  const form=panel.querySelector('form');
  const {temporada,liga,rival}=form.elements;
  const boton=form.querySelector('button'),estado=panel.querySelector('p');
  const editor=document.querySelector('#app');
  let temporadas=[],actual,ocupado=false,editado=false;
  const esquema=estructura(base.tactica);
  const plantillaBase={tactica:esquema,propuesta:estructura(base.propuesta),
    planGeneral:base.planGeneral.map(({titulo})=>({titulo}))};
  for(const evento of ['input','pointerdown','keydown']){
    editor.addEventListener(evento,()=>{editado=true});
  }
  const seleccion=()=>temporadas.find(t=>t.id===temporada.value);
  const competicion=()=>seleccion()?.ligas.find(l=>l.id===liga.value);
  const ordenar=lista=>[...lista].sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
  function opciones(control,lista,rotulo){
    control.replaceChildren();
    if(rotulo||!lista.length)control.add(new Option(lista.length?rotulo:'Sin registros',''));
    for(const x of lista)control.add(new Option(x.nombre,x.id));
    control.disabled=!lista.length;
  }
  function actualizar(){
    boton.disabled=!rival.value;
    estado.textContent=actual?'Borrador actual · '+actual.equipo:'Se muestra un ejemplo ficticio. Elige un rival para empezar con el campo vacío.';
  }
  rival.onchange=actualizar;
  liga.onchange=()=>{
    opciones(rival,ordenar(competicion()?.equipos||[]),'Selecciona un equipo');
    actualizar();
  };
  temporada.onchange=()=>{
    opciones(liga,ordenar(seleccion()?.ligas||[]));
    if(temporada.selectedOptions[0]?.text==='2026/27'){
      const primera=seleccion().ligas.find(l=>l.nombre==='1ª Asturfútbol');
      if(primera)liga.value=primera.id;
    }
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
    if(!e)return;
    if((actual||editado)&&!confirm('¿Iniciar un nuevo informe de '+e.nombre+'? Se descartará el borrador actual, incluidos sus campogramas.'))return;
    ocupado=true;
    const controles=[...form.elements,document.querySelector('#preview'),document.querySelector('#pdf')];
    controles.forEach(c=>c.disabled=true);
    editor.inert=true;
    estado.textContent='Cargando la plantilla de '+e.nombre+'…';
    try {
      const filas=await api.plantilla(e.id);
      if(!filas.length){estado.textContent='Este equipo no tiene jugadores inscritos. Se conserva el borrador actual.';return}
      const nuevo=nuevoInforme(plantillaBase,t,l,e,analista,filas);
      estado.textContent='Cargando fotografías de '+e.nombre+'…';
      const errores=await cargarFotos(api,nuevo.plantilla);
      mostrar(nuevo,ordenar(l.equipos).map(x=>x.nombre));
      for(const j of actual?.plantilla||[])if(j.foto)URL.revokeObjectURL(j.foto);
      actual=nuevo;
      editado=false;
      estado.textContent=e.nombre+' · '+filas.length+' jugadores · '+nuevo.plantilla.filter(j=>j.foto).length+' fotos. Selecciona un puesto en el campo y elige un jugador.'+
        (errores?' No se pudieron descargar '+errores+' fotos.':'');
    } catch {
      estado.textContent='No se pudo cargar la plantilla. Comprueba la conexión e inténtalo de nuevo.';
    } finally {
      editor.inert=false;
      ocupado=false;
      controles.forEach(c=>c.disabled=false);
    }
  };
  leer();
}
