import { cargarFotos } from './rival.js?v=18.1';
import { adjuntos, prepararAdjuntos, tratandoAdjuntos, tratarImagen } from './adjuntos-informe.js?v=18.1';

// Las URL blob solo son válidas en la pestaña que las creó.
export function instantanea(informe) {
  return JSON.parse(JSON.stringify(informe,(clave,valor)=>
    ['foto','src','archivo'].includes(clave)?undefined:valor));
}

const enEliminacion = fila => fila.version_formato===3;

export function gestionarInformes(api,cuenta,actual,mostrar,restablecer) {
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
  let registro=null,ultima=firma(actual()),filas=[],ocupado=false,rutasGuardadas=[];
  const editable=()=>!registro||registro.autor_id===cuenta().id||cuenta().rol==='administrador';
  const puedeEliminar=()=>cuenta().rol==='administrador';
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
    rutasGuardadas=adjuntos(actual()).map(imagen=>imagen.ruta).filter(Boolean);
    ultima=firma(actual());
    estadoGuardado();
  }
  guardar.onclick=async()=>{
    if(ocupado||!editable())return;
    if(tratandoAdjuntos(actual())){
      estado.textContent='Espera a que termine el tratamiento de las imágenes.';
      return;
    }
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
    const subidas=[];
    let guardandoFila=false;
    async function limpiar(rutas) {
      if(!rutas.length)return true;
      try { await api.informes.quitarImagenes(rutas); return true; }
      catch { return false; }
    }
    try {
      const imagenes=adjuntos(actual());
      const referencias=adjuntos(informe);
      const id=registro?.id || (imagenes.length?crypto.randomUUID():null);
      for (const [indice,imagen] of imagenes.entries()) {
        if(imagen.ruta)continue;
        const archivo=imagen.archivo ?? await tratarImagen(await (await fetch(imagen.src)).blob());
        const extension=archivo.type==='image/webp'?'webp':'png';
        const ruta=[id,cuenta().id,crypto.randomUUID()+'.'+extension].join('/');
        await api.informes.subirImagen(ruta,archivo);
        subidas.push({imagen,ruta});
        referencias[indice].ruta=ruta;
      }
      guardandoFila=true;
      const fila=await api.informes.guardar({
        ...(!registro&&id?{id}:{}),equipo_id:informe.equipoId,jornada,titulo,contenido:informe,
        version_formato:imagenes.length?2:1
      },registro);
      if(!fila){
        await limpiar(subidas.map(({ruta})=>ruta));
        estado.textContent='El informe ha cambiado en otro dispositivo. Tu borrador sigue abierto. Abre la versión guardada para consultar los cambios.';
        return;
      }
      for (const {imagen,ruta} of subidas) {
        imagen.ruta=ruta;
        delete imagen.archivo;
      }
      const anteriores=rutasGuardadas;
      registro=fila;
      rutasGuardadas=referencias.map(imagen=>imagen.ruta);
      ultima=firma(actual());
      guardar.textContent='Guardar cambios';
      estado.textContent='Guardado en Supabase · '+new Date(fila.updated_at).toLocaleString('es');
      if(!await limpiar(anteriores.filter(ruta=>!rutasGuardadas.includes(ruta)))) {
        estado.textContent+=' Quedaron archivos retirados pendientes de limpieza.';
      }
    } catch(error) {
      // Si falla la respuesta del guardado, la fila podría haberse confirmado en Supabase.
      if(!guardandoFila||error.code==='23505')await limpiar(subidas.map(({ruta})=>ruta));
      estado.textContent=error.code==='23505'
        ?'Ya hay un informe con ese título para el mismo equipo y jornada. Escribe otro nombre.'
        :guardandoFila?'No se pudo confirmar el guardado en Supabase. El borrador sigue abierto.'
          :'No se pudieron guardar las imágenes. Comprueba el almacenamiento de adjuntos y vuelve a intentarlo.';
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
      if(enEliminacion(fila)&&!puedeEliminar())continue;
      const datos=[fila.equipos?.nombre,fila.equipos?.ligas?.temporadas?.nombre,fila.equipos?.ligas?.nombre].filter(Boolean);
      if(!normal([fila.titulo,...datos].join(' ')).includes(termino))continue;
      const li=document.createElement('li'),boton=document.createElement('button'),detalle=document.createElement('small');
      boton.type='button';
      boton.className='abrir-informe-guardado';
      boton.textContent=fila.titulo;
      detalle.textContent=enEliminacion(fila)?'Borrado pendiente de completar':
        [...datos,'Jornada '+fila.jornada,new Date(fila.updated_at).toLocaleDateString('es')].join(' · ');
      boton.append(detalle);
      boton.onclick=()=>cargar(fila.id);
      boton.disabled=enEliminacion(fila);
      li.append(boton);
      if(puedeEliminar()){
        const accion=document.createElement('button');
        accion.type='button';
        accion.className='outline eliminar-informe';
        accion.textContent=enEliminacion(fila)?'Reintentar borrado':'Eliminar informe';
        accion.setAttribute('aria-label',accion.textContent+' · '+fila.titulo);
        accion.onclick=()=>eliminar(fila);
        li.append(accion);
      }
      lista.append(li);
    }
    aviso.textContent=lista.childElementCount?'':filas.some(f=>!enEliminacion(f)||puedeEliminar())
      ?'Ningún informe coincide.':'Aún no hay informes guardados.';
  }
  async function eliminar(fila) {
    if(ocupado||!puedeEliminar())return;
    const abierto=registro?.id===fila.id;
    const pendientes=abierto&&firma(actual())!==ultima;
    if(!enEliminacion(fila)&&!confirm('¿Eliminar «'+fila.titulo+'» y todas sus imágenes adjuntas? El borrado es permanente.'
      +(pendientes?' También se perderán los cambios sin guardar de este informe.':'')))return;
    ocupado=true;
    cerrar.disabled=buscar.disabled=lista.inert=true;
    aviso.textContent='Eliminando informe y adjuntos…';
    let pendiente=enEliminacion(fila);
    let terminado=false;
    try {
      if(!pendiente){
        const guardado=await api.informes.abrir(fila.id);
        // La marca deja de referenciar los archivos y conserva los datos mínimos hasta terminar.
        const {equipo,temporada,liga}=guardado.contenido;
        const marca=await api.informes.marcarEliminacion(fila,{equipo,temporada,liga,plantilla:[]});
        if(!marca){
          filas=await api.informes.listar();
          pintar();
          aviso.textContent='El informe ha cambiado desde que abriste la lista. Revisa la versión actual antes de eliminarlo.';
          return;
        }
        Object.assign(fila,marca);
        pendiente=true;
      }
      if(abierto){restablecer();adoptar();}
      const borrado=await api.informes.completarEliminacion(fila);
      if(!borrado){
        filas=await api.informes.listar();
        if(filas.some(f=>f.id===fila.id))throw Error();
      }else filas=filas.filter(f=>f.id!==fila.id);
      pintar();
      aviso.textContent='Informe eliminado junto con sus imágenes adjuntas.';
      terminado=true;
    }catch{
      pintar();
      aviso.textContent=pendiente?'Borrado pendiente. Pulsa Reintentar borrado para completar la limpieza.'
        :'No se pudo confirmar el inicio del borrado. Vuelve a abrir la lista para comprobar el estado.';
    }finally{
      ocupado=false;
      cerrar.disabled=buscar.disabled=lista.inert=false;
      if(terminado)buscar.focus();
    }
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
      if(![1,2].includes(fila.version_formato)||!informe.equipoId||!Array.isArray(informe.partidos))throw Error();
      prepararAdjuntos(informe);
      const fallos=await cargarFotos(api.deporte,informe.plantilla);
      const erroresAdjuntos=await Promise.all(adjuntos(informe).filter(imagen=>imagen.ruta).map(async imagen=>{
        try {
          if(!imagen.ruta.startsWith(fila.id+'/'))return 1;
          imagen.src=URL.createObjectURL(await api.informes.descargarImagen(imagen.ruta));
          return 0;
        } catch { return 1; }
      }));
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
      if(erroresAdjuntos.includes(1))estado.textContent+=' Hay imágenes del informe que no se pudieron descargar.';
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
