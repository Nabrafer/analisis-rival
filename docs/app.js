import { cargarInforme } from './datos.js?v=3';
import { prepararPDF } from './exportacion/interfaz.js?v=15';
import { conectarRival } from './rival.js';
import { identidad } from './modelo.js';
import { gestionarInformes } from './gestion-informes.js';
import { formaciones, crearId, crearCampograma, cambiarSistema, restablecerPuesto, asignarJugador, duplicarCampo } from './modelo.js';
import { nodo, dibujarCampo } from './campo.js';

const app = document.querySelector('#app');
const editar = document.querySelector('#edit');
const previsualizar = document.querySelector('#preview');
let informe, soloVista = false, soloLectura = false, partidoId, campoId, puestoActivo = 0;
let api, ejemplo, equipos = [], consulta = 0, temporizador;
const normalizar = texto => texto.trim().toLocaleLowerCase('es');
function nombrePartido(partido) {
  const equipo = informe.equipo.trim() || 'Equipo analizado';
  const rival = partido.rival.trim() || 'Equipo por elegir';
  return partido.localia === 'Visitante' ? rival+' - '+equipo : equipo+' - '+rival;
}
function refrescarPartidos() {
  app.querySelectorAll('.partido').forEach((boton,i) => {
    const p = informe.partidos[i];
    boton.querySelector('strong').textContent = nombrePartido(p);
    boton.querySelector('small').textContent = ['Jornada '+(p.jornada || '—'),p.localia,p.resultado].filter(Boolean).join(' · ');
    if (p.id === partidoId) app.querySelector('.partido-editor h2').textContent = nombrePartido(p);
  });
}
function opcionesRival() {
  const select = app.querySelector('.contrario select');
  if (!select) return;
  const partido = informe.partidos.find(p => p.id === partidoId);
  const nombres = equipos.filter(n => normalizar(n) !== normalizar(informe.equipo));
  const actual = partido.manual ? '' : partido.rival;
  select.replaceChildren(new Option('Selecciona equipo',''));
  if (actual && !nombres.includes(actual)) select.add(new Option(actual+' (actual)',actual));
  for (const nombre of nombres) select.add(new Option(nombre,nombre));
  select.add(new Option('Equipo nuevo','__nuevo__'));
  select.value = partido.manual ? '__nuevo__' : actual;
}
function consultarLiga() {
  const turno = ++consulta;
  clearTimeout(temporizador);
  const liga = informe.liga.trim(), temporada = informe.temporada.trim();
  equipos = liga === ejemplo.liga && temporada === ejemplo.temporada ? ejemplo.equipos : [];
  opcionesRival();
  if (!liga || !temporada) return;
  temporizador = setTimeout(async () => {
    try {
      const {data,error} = await api.equiposLiga(liga,temporada);
      if (turno !== consulta) return;
      if (error) throw error;
      if (data?.equipos?.length) {
        equipos = data.equipos.map(e => e.nombre).sort((a,b)=>a.localeCompare(b,'es'));
        opcionesRival();
      }
    } catch {
      if (turno === consulta) anunciar('No se pudo consultar la liga. Puedes usar Equipo nuevo.');
    }
  }, 250);
}
const anunciar = mensaje => { document.querySelector('#status').textContent = mensaje; };

function boton(texto, accion, clase = '') {
  const b = nodo('button', clase, texto);
  b.type = 'button';
  b.addEventListener('click', accion);
  return b;
}

function control(titulo, valor, actualizar, tipo = 'text') {
  const etiqueta = nodo('label','control');
  const entrada = nodo(tipo === 'textarea' ? 'textarea' : 'input');
  if (tipo !== 'textarea') entrada.type = tipo;
  entrada.value = valor;
  entrada.addEventListener('input', () => actualizar(entrada.value));
  etiqueta.append(nodo('span','',titulo), entrada);
  return etiqueta;
}

function selector(titulo, valores, actual, cambiar) {
  const etiqueta = nodo('label','control');
  const select = nodo('select');
  select.setAttribute('aria-label', titulo);
  for (const [valor, texto] of valores) select.add(new Option(texto, valor));
  select.value = actual;
  select.addEventListener('change', () => cambiar(select.value));
  etiqueta.append(nodo('span','',titulo), select);
  return etiqueta;
}

function activar(partido, campo = partido.campos[0]) {
  partidoId = partido.id;
  campoId = campo?.id;
  puestoActivo = 0;
}

function render() {
  document.querySelector('#elegir-rival').hidden = soloVista && !soloLectura;
  editar.setAttribute('aria-pressed', String(!soloVista));
  previsualizar.setAttribute('aria-pressed', String(soloVista));
  const abiertos = [...app.querySelectorAll('details.apartado[open]')].map(e=>e.dataset.nombre);
  const cabecera = nodo('section','hero');
  cabecera.append(nodo('p','eyebrow',informe.liga + '  /  Temporada ' + informe.temporada),
    nodo('h1','',informe.titulo || 'Informe sin título'));
  const contexto = nodo('p','contexto');
  contexto.append(nodo('strong','', 'Jornada ' + (informe.jornada||'—')), '  ·  Próximo rival: ' + informe.equipo);
  cabecera.append(contexto);
  app.replaceChildren(cabecera);
  if (soloVista) mostrarInforme();
  else {
    mostrarEditor(cabecera);
    for (const elem of app.querySelectorAll('details.apartado')) if (abiertos.includes(elem.dataset.nombre)) elem.open=true;
  }
}

function mostrarEditor(cabecera) {
  const general = seccion('Datos generales',false);
  const ficha = datosPortada(cabecera);
  general.append(ficha);
  general.append(control('Nombre del informe',informe.titulo,v=>{
    informe.titulo=v;
    cabecera.querySelector('h1').textContent=v || 'Informe sin título';
  }), control('Resumen',informe.resumen,v=>{informe.resumen=v;},'textarea'));
  app.append(general,plantillaRival(),nodo('h2','separador','Últimos partidos y contexto'));
  const espacio = nodo('div','workspace');
  const lateral = nodo('aside','panel rail');
  lateral.append(nodo('h2','', 'Partidos analizados'));
  const lista = nodo('div','partidos');
  for (const partido of informe.partidos) {
    const enlace = boton('',()=>{activar(partido);render();},'partido');
    enlace.setAttribute('aria-pressed', String(partido.id === partidoId));
    enlace.append(nodo('strong','',nombrePartido(partido)),
      nodo('small','', ['Jornada '+(partido.jornada || '—'),partido.localia,partido.resultado].filter(Boolean).join(' · ')));
    lista.append(enlace);
  }
  lateral.append(lista, boton('Añadir partido',()=>{
    const partido = {id:crearId(),rival:'',tipo:'Liga',fecha:'',jornada:'',localia:'Local',resultado:'',notas:'',campos:[]};
    informe.partidos.push(partido);
    activar(partido);
    render();
  },'outline'));
  const partido = informe.partidos.find(item => item.id === partidoId);
  espacio.append(lateral);
  if (partido) espacio.append(editarPartido(partido));
  app.append(espacio, contextoDeportivo(), alineacionPrevista(), ...capitulos(),nodo('p','nota','Los cambios duran mientras esta página permanezca abierta. La vista previa usa el borrador actual.'));
  opcionesRival();
}

function editarPartido(partido) {
  const panel = nodo('section','panel partido-editor');
  const detalles = nodo('details','detalles');
  detalles.open = !partido.rival;
  const campos = nodo('div','partido-form');
  const manual = control('Nombre del equipo nuevo',partido.nombreManual || '',v=>{
    partido.nombreManual = partido.rival = v;
  });
  manual.hidden = !partido.manual;
  const rival = selector('Equipo contrario',[], '',v=>{
    partido.manual = v === '__nuevo__';
    partido.rival = partido.manual ? partido.nombreManual || '' : v;
    manual.hidden = !partido.manual;
    if (partido.manual) manual.querySelector('input').focus();
    refrescarPartidos();
  });
  rival.classList.add('contrario');
  campos.append(rival,manual,control('Fecha',partido.fecha,v=>{partido.fecha=v;},'date'),
    control('Jornada analizada',partido.jornada,v=>{partido.jornada=v;},'number'),
    selector('Tipo de partido',['Liga','Copa','Amistoso'].map(v=>[v,v]),partido.tipo,v=>{partido.tipo=v;}),
    selector('Condición',[['Local','Local'],['Visitante','Visitante'],['Neutral','Neutral']],partido.localia,v=>{partido.localia=v;}),
    control('Resultado',partido.resultado,v=>{partido.resultado=v;}),
    control('Notas del partido',partido.notas,v=>{partido.notas=v;},'textarea'));
  detalles.append(nodo('summary','','Datos del partido'),campos);
  campos.addEventListener('input',refrescarPartidos);
  campos.addEventListener('change',refrescarPartidos);
  panel.append(nodo('h2','',nombrePartido(partido)),detalles);
  const barra = nodo('div','campos-barra');
  barra.append(nodo('h3','','Campogramas'),boton('Añadir campograma',()=>{
    const nuevo = crearCampograma({nombre:'Campograma '+(partido.campos.length+1)});
    partido.campos.push(nuevo);
    activar(partido,nuevo);
    render();
  },'outline'));
  panel.append(barra);
  if (partido.campos.length) {
    const campo = partido.campos.find(item=>item.id===campoId) ?? partido.campos[0];
    const lista = selector('Campograma activo',partido.campos.map(c=>[c.id,c.nombre || 'Sin nombre']),campo.id,id=>{
      activar(partido,partido.campos.find(item=>item.id===id));
      render();
    });
    const acciones = nodo('div','camp-actions');
    acciones.append(lista,boton('Duplicar campograma',()=>{
      const nuevo = duplicarCampo(campo);
      partido.campos.splice(partido.campos.indexOf(campo)+1,0,nuevo);
      activar(partido,nuevo);
      render();
      anunciar('Campograma duplicado');
    },'outline'));
    panel.append(acciones,editarCampo(campo,lista.querySelector('select')));
  }
  return panel;
}

function editarCampo(campo, lista) {
  const editor = nodo('div','campo-editor');
  const esPrevia = campo === informe.prevista;
  let puestoLocal = esPrevia ? 0 : puestoActivo;
  const ajustes = nodo('div','ajustes');
  const fichaControl = control(esPrevia ? 'Título de la alineación' : 'Nombre del campograma',campo.nombre,v=>{campo.nombre=v;if(lista) lista.selectedOptions[0].textContent=v || 'Sin nombre';});
  ajustes.append(fichaControl,selector(esPrevia ? 'Formación prevista' : 'Sistema',formaciones.map(s=>[s,s]),campo.sistema,s=>{
    cambiarSistema(campo,s);
    render();
    anunciar('Sistema ' + s + ' aplicado. Se mantienen los jugadores asignados.');
  }),selector(esPrevia ? 'Orientación prevista' : 'Dirección de ataque',[['derecha','Hacia la derecha'],['izquierda','Hacia la izquierda']],campo.direccion,d=>{
    campo.direccion=d;render();
  }));
  const asignacion = nodo('div','asignacion');
  const {terreno,fichas} = dibujarCampo(campo,true,seleccionarPuesto);
  function seleccionarPuesto(indice) {
    if (puestoLocal === indice) return;
    puestoLocal=indice;
    if (!esPrevia) puestoActivo=indice;
    pintarAsignacion();
  }
  function pintarAsignacion() {
    const puestoActivo = puestoLocal;
    fichas.forEach((f,i)=>f.classList.toggle('activa',i===puestoActivo));
    const actual = campo.puestos[puestoActivo].jugador;
    const puestos = selector(esPrevia ? 'Puesto previsto' : 'Puesto',campo.puestos.map((p,i)=>[i,(i+1)+' · '+(p.jugador?.nombre ?? 'Vacante')]),puestoActivo,i=>{seleccionarPuesto(Number(i));asignacion.querySelector('select').focus();});
    const jugadores = selector(esPrevia ? 'Jugador previsto' : 'Jugador', [['','Sin asignar'],...informe.plantilla.map(j=>[identidad(j),etiquetaJugador(j)+' · '+j.posicion])],
      identidad(actual) ?? '',d=>{
        asignarJugador(campo,puestoActivo,informe.plantilla.find(j=>String(identidad(j))===d));
        render();
        anunciar('Alineación actualizada');
        document.querySelector((esPrevia ? '.prevista ' : '.partido-editor ') + '.asignacion label:nth-child(2) select').focus();
      });
    asignacion.replaceChildren(puestos,jugadores,boton('Restablecer posición',()=>{
      restablecerPuesto(campo,puestoActivo);
      render();
      document.querySelector((esPrevia ? '.prevista ' : '.partido-editor ') + '.asignacion button').focus();
      anunciar('Posición restablecida');
    },'outline'));
  }
  pintarAsignacion();
  editor.append(ajustes,terreno,nodo('p','nota','Arrastra una ficha para moverla. Con teclado, enfócala y usa las flechas.'),asignacion,
    control(esPrevia ? 'Observaciones asociadas a la alineación' : 'Comentarios del campograma',campo.comentarios,v=>{campo.comentarios=v;},'textarea'));
  return editor;
}

function mostrarInforme() {
  app.append(datosPortada());
  if(informe.resumen) {
    const resumen = nodo('section','panel resumen');
    resumen.append(nodo('h2','','Resumen'),nodo('p','texto',informe.resumen));
    app.append(resumen);
  }
  app.append(plantillaRival(),nodo('h2','separador','Últimos partidos y contexto'));
  for(const partido of informe.partidos) {
    const bloque = nodo('section','panel informe-partido');
    bloque.append(nodo('h2','', nombrePartido(partido)),
      nodo('p','contexto',[partido.jornada && 'Jornada analizada '+partido.jornada,partido.fecha,partido.tipo,partido.localia,partido.resultado].filter(Boolean).join(' · ')));
    if (partido.notas) bloque.append(nodo('p','texto',partido.notas));
    const rejilla = nodo('div','vista-campos');
    for(const campo of partido.campos) {
      const figura = nodo('article','vista-campo');
      figura.append(nodo('h3','',campo.nombre || 'Campograma sin nombre'),
        nodo('p','contexto',campo.sistema+' · Ataca hacia la '+campo.direccion),dibujarCampo(campo).terreno);
      if (campo.comentarios) figura.append(nodo('p','texto',campo.comentarios));
      rejilla.append(figura);
    }
    bloque.append(rejilla);
    app.append(bloque);
  }
  app.append(contextoDeportivo(),alineacionPrevista(),...capitulos());
}

function etiquetaJugador(j) {
  return (j.dorsal ?? 'S/D')+' · '+j.nombre+(j.completo && j.completo!==j.nombre?' · '+j.completo:'');
}

export async function iniciar(servicio, analista, cuenta) {
  try {
    api = servicio;
    informe = await cargarInforme();
    prepararPDF(informe);
    ejemplo = {liga:informe.liga, temporada:informe.temporada,
      equipos:[...new Set([informe.club,informe.equipo,...informe.partidos.filter(p=>p.tipo==='Liga').map(p=>p.rival)])].sort()};
    consultarLiga();
    activar(informe.partidos[0]);
    function mostrar(nuevo,nombres,lectura=false) {
      clearTimeout(temporizador);
      consulta++;
      for(const j of informe.plantilla)if(j.foto?.startsWith('blob:'))URL.revokeObjectURL(j.foto);
      informe=nuevo;
      if(!informe.equiposLiga)informe.equiposLiga=nombres;
      equipos=nombres;
      soloVista=lectura;
      soloLectura=lectura;
      editar.disabled=lectura;
      activar(informe.partidos[0]);
      prepararPDF(informe);
      render();
    }
    const gestor=gestionarInformes(api,cuenta,()=>informe,mostrar);
    conectarRival(api.deporte,analista,informe,(nuevo,nombres)=>{
      mostrar(nuevo,nombres);
      gestor.adoptar();
    },gestor.descartar);
    editar.addEventListener('click',()=>{soloVista=false;render();});
    previsualizar.addEventListener('click',()=>{soloVista=true;render();});
    render();
  } catch (error) {
    app.append(nodo('p','panel',error.message));
  }
}
function seccion(titulo, abierta = false) {
  const panel = nodo(soloVista ? 'section' : 'details','panel apartado');
  panel.dataset.nombre = titulo;
  panel.append(nodo(soloVista ? 'h2' : 'summary','',titulo));
  if (!soloVista) panel.open = abierta;
  return panel;
}

function dato(objeto,clave,titulo,tipo='text',alCambiar=()=>{}) {
  if (soloVista) {
    const item = nodo('div','lectura');
    item.append(nodo('strong','',titulo),nodo('p','texto',objeto[clave] || '—'));
    return item;
  }
  return control(titulo,objeto[clave],v=>{objeto[clave]=v;alCambiar();},tipo);
}

function datosPortada(cabecera) {
  const ficha = nodo('div',soloVista?'panel datos lectura-portada':'datos');
  function actualizar() {
    cabecera.querySelector('.eyebrow').textContent = informe.liga+' / Temporada '+informe.temporada;
    cabecera.querySelector('.contexto').textContent = 'Jornada '+informe.jornada+' · Próximo rival: '+informe.equipo;
  }
  for (const [clave,titulo,tipo] of [
    ['club','Club propio'],['equipo','Equipo rival analizado'],['analista','Preparado por'],
    ['contexto','Partido o contexto'],['fecha','Fecha del informe','date'],['fechaPartido','Fecha del partido','date'],
    ['liga','Competición'],['temporada','Temporada'],['jornada','Jornada del encuentro','number']
  ]) {
    if (informe.equipoId && !soloVista && ['equipo','liga','temporada'].includes(clave)) {
      const fijo=control(titulo,informe[clave],()=>{});
      fijo.querySelector('input').readOnly=true;
      ficha.append(fijo);
      continue;
    }
    ficha.append(dato(informe,clave,titulo,tipo,()=>{
    actualizar();
    if (clave === 'equipo') { refrescarPartidos(); opcionesRival(); }
    if (clave === 'liga' || clave === 'temporada') consultarLiga();
  }));
  }
  ficha.append(nodo('p','contexto','Formación prevista · '+informe.prevista.sistema));
  return ficha;
}

function plantillaRival() {
  const panel = seccion('Plantilla rival');
  panel.append(dato(informe,'notasEquipo','Notas del rival','textarea'));
  const lista = nodo('div','plantilla');
  for(const j of informe.plantilla) {
    const fila = nodo('div','jugador');
    if(j.foto){
      const foto=nodo('img','foto-rival');
      foto.src=j.foto;
      foto.alt='';
      fila.append(foto);
    }
    fila.append(nodo('b','numero',j.dorsal ?? '–'),nodo('strong','',j.completo||j.nombre),nodo('small','',[j.posicion,j.pie].filter(Boolean).join(' · ')));
    lista.append(fila);
  }
  panel.append(lista);
  return panel;
}

function contextoDeportivo() {
  const panel = seccion('Comentarios de partidos, bajas y contexto');
  panel.append(dato(informe,'comentariosPartidos','Comentarios asociados a los últimos partidos','textarea'),nodo('h3','','Bajas seleccionadas'));
  const opciones = nodo('div','bajas');
  for (const j of informe.plantilla) {
    const id=identidad(j);
    const seleccionado = informe.bajas.includes(id);
    if (soloVista && !seleccionado) continue;
    const opcion = nodo(soloVista?'span':'label','opcion');
    if (!soloVista) {
      const casilla = nodo('input');
      casilla.type='checkbox';
      casilla.checked=seleccionado;
      casilla.onchange=()=>{
        if (casilla.checked) informe.bajas.push(id);
        else informe.bajas=informe.bajas.filter(d=>d!==id);
      };
      opcion.append(casilla);
    }
    opcion.append(etiquetaJugador(j));
    opciones.append(opcion);
  }
  if (!opciones.childElementCount) opciones.append('Sin bajas seleccionadas');
  panel.append(opciones,dato(informe,'motivos','Bajas / dudas y motivos','textarea'),
    dato(informe,'generales','Comentarios generales de contexto','textarea'));
  return panel;
}

function alineacionPrevista() {
  const panel = seccion('Posible alineación');
  panel.classList.add('prevista');
  const campo = informe.prevista;
  if (soloVista) {
    panel.append(nodo('h3','',campo.nombre+' · '+campo.sistema+' · Ataque hacia la '+campo.direccion),
      dibujarCampo(campo).terreno,nodo('p','texto',campo.comentarios));
  } else panel.append(editarCampo(campo));
  return panel;
}

function ilustracion(bloque) {
  const zona = nodo('div','imagen-tactica');
  function pintar() {
    zona.replaceChildren();
    if (bloque.imagen) {
      const imagen = nodo('img');
      imagen.src=bloque.imagen;
      imagen.alt=bloque.titulo;
      zona.append(imagen);
    }
    if (soloVista) return;
    const carga = nodo('label','adjunto');
    const entrada = nodo('input');
    entrada.type='file';
    entrada.accept='image/*';
    entrada.setAttribute('aria-label','Imagen de '+bloque.titulo);
    entrada.onchange=()=>{
      const archivo=entrada.files[0];
      if (!archivo) return;
      const lector=new FileReader();
      lector.onload=()=>{bloque.imagen=lector.result;pintar();};
      lector.readAsDataURL(archivo);
    };
    carga.append(entrada);
    zona.append(carga);
    if(bloque.imagen) zona.append(boton('Quitar imagen',()=>{bloque.imagen='';pintar();},'outline'));
  }
  pintar();
  return zona;
}

function capitulos() {
  return [capitulo('Análisis táctico',informe.tactica,false),
    capitulo('Propuesta de partido',informe.propuesta,true)];
}

function capitulo(titulo, fases, plan) {
  const zona = nodo('section','tactica');
  zona.setAttribute('aria-label',titulo);
  zona.append(nodo('h2','separador',titulo));
  if (plan) for (const general of informe.planGeneral) {
    const resumen = nodo('div','panel resumen');
    resumen.append(dato(general,'comentarios',general.titulo,'textarea'),ilustracion(general));
    zona.append(resumen);
  }
  const complementarias = [2,3,0,1,4];
  for(const [indice,grupo] of fases.entries()) {
    const panel = seccion(grupo.grupo);
    panel.dataset.nombre = titulo+' / '+grupo.grupo;
    panel.id = (plan ? 'plan-' : 'analisis-')+indice;
    if (!soloVista) {
      const destino = complementarias[indice];
      const otra = (plan ? informe.tactica : informe.propuesta)[destino];
      const enlace = boton((plan ? 'Ver análisis' : 'Ver propuesta')+' · '+otra.grupo,()=>{
        const objetivo = document.getElementById((plan ? 'analisis-' : 'plan-')+destino);
        objetivo.open = true;
        objetivo.querySelector('summary').focus({preventScroll:true});
        objetivo.scrollIntoView({block:'start'});
      },'outline complemento');
      panel.append(enlace);
    }
    const rejilla=nodo('div','bloques');
    for(const bloque of grupo.bloques) {
      const item=nodo('article','bloque');
      if (soloVista) item.append(nodo('h3','',bloque.titulo),nodo('p','texto',bloque.comentarios || '—'));
      else item.append(dato(bloque,'titulo','Título del apartado'),dato(bloque,'comentarios',bloque.titulo,'textarea'));
      item.append(ilustracion(bloque));
      rejilla.append(item);
    }
    panel.append(rejilla);
    zona.append(panel);
  }
  return zona;
}
