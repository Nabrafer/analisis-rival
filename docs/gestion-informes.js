import { cargarFotos } from './rival.js';

// Las URL blob solo son válidas en la pestaña que las creó.
export function instantanea(informe) {
  return JSON.parse(JSON.stringify(informe,(clave,valor)=>clave==='foto'?undefined:valor));
}

export function gestionarInformes(api,cuenta,actual,mostrar) {
  const guardar=document.querySelector('#guardar-informe');
  const abrir=document.querySelector('#abrir-informes');
  const estado=document.querySelector('#estado-informe');
  const dialogo=document.querySelector('#gestor-informes');
  const cerrar=document.querySelector('#cerrar-informes');
  const buscar=document.querySelector('#buscar-informe');
  const aviso=document.querySelector('#estado-lista');
  const lista=document.querySelector('#lista-informes');
  const editor=document.querySelector('#app');
  const selector=document.querySelector('#elegir-rival');
  const firma=i=>JSON.stringify(instantanea(i));
  let registro=null,ultima=firma(actual()),filas=[],ocupado=false;
  const editable=()=>!registro||registro.autor_id===cuenta().id||cuenta().rol==='administrador';
  const descartar=accion=>firma(actual())===ultima||confirm('¿Quieres '+accion+'? Se perderán los cambios sin guardar.');
  window.addEventListener('beforeunload',event=>{
    if(actual().equipoId&&firma(actual())!==ultima){
      event.preventDefault();
      event.returnValue='';
    }
  });
  function estadoGuardado() {
    guardar.disabled=ocupado||!actual().equipoId||!editable();
    guardar.textContent=registro?'Guardar cambios':'Guardar informe';
    estado.textContent=registro
      ? editable()?'Informe de Supabase · Guarda los cambios antes de salir.':'Informe compartido · Solo lectura.'
      : actual().equipoId?'Informe nuevo · Pendiente de guardar.':'Ejemplo ficticio · Carga un equipo real para poder guardar el informe.';
  }
  function adoptar(fila=null) {
    registro=fila;
    ultima=firma(actual());
    estadoGuardado();
  }
  guardar.onclick=async()=>{
    if(ocupado||!editable())return;
    const informe=instantanea(actual());
    const jornada=Number(informe.jornada),titulo=informe.titulo.trim();
    if(!titulo||!Number.isSafeInteger(jornada)||jornada<1||jornada>2147483647){
      estado.textContent='En Datos generales, completa el nombre del informe y una jornada válida antes de guardar.';
      document.querySelector('#edit').click();
      const general=editor.querySelector('details');
      general.open=true;
      const entrada=[...general.querySelectorAll('label')].find(l=>l.querySelector('span')?.textContent==='Nombre del informe');
      (titulo?general.querySelector('input[type=number]'):entrada?.querySelector('input'))?.focus();
      return;
    }
    informe.titulo=titulo;
    informe.jornada=String(jornada);
    ocupado=true;
    editor.inert=selector.inert=true;
    const controles=['guardar-informe','abrir-informes','pdf','edit','preview','salir'].map(id=>document.getElementById(id));
    const anteriores=controles.map(c=>c.disabled);
    controles.forEach(c=>c.disabled=true);
    estado.textContent='Guardando en Supabase…';
    try {
      const fila=await api.informes.guardar({
        equipo_id:informe.equipoId,jornada,titulo,contenido:informe,version_formato:1
      },registro);
      if(!fila){estado.textContent='El informe ha cambiado en otro dispositivo. Tu borrador sigue abierto. Abre la versión guardada para consultar los cambios.';return}
      registro=fila;
      ultima=firma(actual());
      guardar.textContent='Guardar cambios';
      estado.textContent='Guardado en Supabase · '+new Date(fila.updated_at).toLocaleString('es');
    } catch(error) {
      estado.textContent=error.code==='23505'
        ?'Ya hay un informe con ese título para el mismo equipo y jornada. Escribe otro nombre.'
        :'No se pudo guardar en Supabase. El borrador sigue abierto.';
    } finally {
      ocupado=false;
      editor.inert=selector.inert=false;
      controles.forEach((c,i)=>c.disabled=anteriores[i]);
    }
  };
  const normal=s=>s.toLocaleLowerCase('es').normalize('NFD').replace(/\p{M}/gu,'');
  function pintar(){
    lista.replaceChildren();
    const termino=normal(buscar.value.trim());
    for(const fila of filas){
      const datos=[fila.equipos?.nombre,fila.equipos?.ligas?.temporadas?.nombre,fila.equipos?.ligas?.nombre].filter(Boolean);
      if(!normal([fila.titulo,...datos].join(' ')).includes(termino))continue;
      const li=document.createElement('li'),boton=document.createElement('button'),detalle=document.createElement('small');
      boton.type='button';
      boton.textContent=fila.titulo;
      detalle.textContent=[...datos,'Jornada '+fila.jornada,new Date(fila.updated_at).toLocaleDateString('es')].join(' · ');
      boton.append(detalle);
      boton.onclick=()=>cargar(fila.id);
      li.append(boton);
      lista.append(li);
    }
    aviso.textContent=lista.childElementCount?'':filas.length?'Ningún informe coincide.':'Aún no hay informes guardados.';
  }
  async function cargar(id){
    if(ocupado||!descartar('abrir el informe guardado'))return;
    ocupado=true;
    cerrar.disabled=true;
    buscar.disabled=true;
    lista.inert=true;
    aviso.textContent='Abriendo informe…';
    try {
      const fila=await api.informes.abrir(id);
      const informe=fila.contenido;
      if(fila.version_formato!==1||!informe.equipoId||!Array.isArray(informe.partidos))throw Error();
      const fallos=await cargarFotos(api.deporte,informe.plantilla);
      const jugadores=new Map(informe.plantilla.map(j=>[j.id,j]));
      for(const campo of [informe.prevista,...informe.partidos.flatMap(p=>p.campos)]){
        for(const puesto of campo.puestos){
          const foto=jugadores.get(puesto.jugador?.id)?.foto;
          if(foto)puesto.jugador.foto=foto;
        }
      }
      registro=fila;
      const nombres=informe.equiposLiga||[];
      mostrar(informe,nombres,!editable());
      ocupado=false;
      adoptar(fila);
      if(fallos)estado.textContent+=' Hay '+fallos+' fotos históricas que no se pudieron descargar.';
      dialogo.close();
    }catch{
      aviso.textContent='No se pudo abrir el informe. Comprueba la conexión o vuelve a intentarlo.';
    }finally{
      ocupado=false;
      cerrar.disabled=false;
      buscar.disabled=false;
      lista.inert=false;
    }
  }
  abrir.onclick=async()=>{
    if(ocupado)return;
    ocupado=true;
    lista.replaceChildren();
    buscar.value='';
    buscar.disabled=true;
    aviso.textContent='Consultando Supabase…';
    dialogo.showModal();
    try {filas=await api.informes.listar();pintar()}
    catch{aviso.textContent='No se pudieron consultar los informes. Cierra la ventana y vuelve a abrirla.'}
    finally{ocupado=false;buscar.disabled=false}
  };
  dialogo.addEventListener('cancel',e=>{if(ocupado)e.preventDefault()});
  cerrar.onclick=()=>{if(!ocupado)dialogo.close()};
  buscar.oninput=pintar;
  abrir.disabled=false;
  adoptar();
  return {adoptar,descartar};
}
