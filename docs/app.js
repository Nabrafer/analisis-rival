import { cargarInforme } from './datos.js?v=3';
import { prepararPDF } from './exportacion/interfaz.js?v=18.1';
import { clubesDe, conectarRival, elegirClub } from './rival.js?v=18.1';
import { identidad } from './modelo.js?v=18.1';
import { gestionarInformes } from './gestion-informes.js?v=18.2';
import { editorAdjuntos, liberarAdjuntos, prepararAdjuntos } from './adjuntos-informe.js?v=18.1';
import { formaciones, crearId, crearCampograma, cambiarSistema, restablecerPuesto, asignarJugador, duplicarCampo, copiarAlineacion } from './modelo.js?v=18.1';
import { nodo, dibujarCampo } from './campo.js';

const app = document.querySelector('#app');
const editar = document.querySelector('#edit');
const previsualizar = document.querySelector('#preview');
let informe, soloVista = false, soloLectura = false, partidoId, campoId, puestoActivo = 0;
let api, ejemplo, equipos = [], consulta = 0, temporizador;
let catalogo = [], nuevoInforme;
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

function opcionesCampogramas(partidos) {
  return partidos.flatMap(partido=>partido.campos.map((campo,indice)=>({
    campo, etiqueta:nombrePartido(partido)+' · '+(campo.nombre || 'Campograma '+(indice+1))+' ('+(indice+1)+')'
  })));
}

function anadirPartido(origen) {
  const campo=crearCampograma({nombre:'Once inicial'});
  if(origen)copiarAlineacion(campo,origen);
  const partido={id:crearId(),rival:'',tipo:'Liga',fecha:'',jornada:'',localia:'Local',
    resultado:'',notas:'',campos:[campo]};
  informe.partidos.push(partido);
  activar(partido);
  render();
}

function elegirInicioPartido() {
  const anterior=informe.partidos.at(-1);
  const opciones=opcionesCampogramas(anterior?[anterior]:[]);
  if(!opciones.length){anadirPartido();return;}
  const dialogo=nodo('dialog','inicio-partido');
  const titulo=nodo('h2','','Nuevo partido analizado');
  titulo.id='titulo-inicio-partido';
  dialogo.setAttribute('aria-labelledby',titulo.id);
  let origen=opciones[0].campo;
  const lista=selector('Campograma inicial',[...opciones.map(({campo,etiqueta})=>[campo.id,etiqueta]),
    ['','Empezar en blanco']],origen.id,id=>{origen=opciones.find(({campo})=>campo.id===id)?.campo;});
  const acciones=nodo('div','camp-actions');
  acciones.append(boton('Crear partido',()=>{
    dialogo.close();
    anadirPartido(origen);
    app.querySelector('.partido-editor summary')?.focus();
  }),boton('Cancelar',()=>dialogo.close(),'outline'));
  dialogo.append(titulo,lista,acciones);
  dialogo.addEventListener('close',()=>dialogo.remove(),{once:true});
  document.body.append(dialogo);
  dialogo.showModal();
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
  lateral.append(lista, boton('Añadir partido',elegirInicioPartido,'outline'));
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
    prepararAdjuntos(informe);
    const informeEjemplo=structuredClone(informe);
    configurarExportacion();
    ejemplo = {liga:informe.liga, temporada:informe.temporada,
      equipos:[...new Set([informe.club,informe.equipo,...informe.partidos.filter(p=>p.tipo==='Liga').map(p=>p.rival)])].sort()};
    consultarLiga();
    activar(informe.partidos[0]);
    function mostrar(nuevo,nombres,lectura=false) {
      clearTimeout(temporizador);
      consulta++;
      for(const j of informe.plantilla)if(j.foto?.startsWith('blob:'))URL.revokeObjectURL(j.foto);
      liberarAdjuntos(informe);
      informe=nuevo;
      prepararAdjuntos(informe);
      if(!informe.equiposLiga)informe.equiposLiga=nombres;
      equipos=nombres;
      soloVista=lectura;
      soloLectura=lectura;
      editar.disabled=lectura;
      activar(informe.partidos[0]);
      configurarExportacion();
      render();
    }
    const gestor=gestionarInformes(api,cuenta,()=>informe,mostrar,()=>mostrar(structuredClone(informeEjemplo),ejemplo.equipos));
    nuevoInforme=conectarRival(api.deporte,analista,informe,(nuevo,nombres)=>{
      mostrar(nuevo,nombres);
      gestor.adoptar();
    },gestor.descartar,cuenta,temporadas=>{
      catalogo=temporadas;
      if(informe.equipoId&&!soloVista){
        app.querySelector('[data-ficha="club"]')?.replaceWith(selectorClub());
        app.querySelector('[data-ficha="competicion"]')?.replaceWith(selectorCompeticion());
      }
    });
    editar.addEventListener('click',()=>{soloVista=false;render();});
    previsualizar.addEventListener('click',()=>{soloVista=true;render();});
    render();
  } catch (error) {
    app.append(nodo('p','panel',error.message));
  }
}
function temporadaCatalogo() {
  return catalogo.find(t=>t.id===informe.temporadaId)||
    catalogo.find(t=>t.nombre===informe.temporada)||
    catalogo.find(t=>t.ligas.some(l=>l.equipos.some(e=>e.id===informe.equipoId)));
}

function configurarExportacion() {
  prepararPDF(informe, ruta=>api.deporte.imagen(ruta), ()=>{
    const temporada=temporadaCatalogo();
    const clubes=clubesDe(temporada);
    const posibles=clubes.filter(e=>normalizar(e.nombre)===normalizar(informe.club));
    const liga=temporada?.ligas.find(l=>l.nombre===informe.liga);
    return {
      propio:'escudoPropio' in informe?informe.escudoPropio:posibles.length===1?posibles[0].escudo_path:null,
      rival:'escudoRival' in informe?informe.escudoRival:clubes.find(e=>e.id===informe.equipoId)?.escudo_path,
      competicion:informe.competicion?informe.competicion.logo:liga?.logo_path
    };
  });
}

function selectorClub() {
  const clubes=clubesDe(temporadaCatalogo()).filter(e=>e.id!==informe.equipoId);
  const coincidencias=clubes.filter(e=>normalizar(e.nombre)===normalizar(informe.club));
  const actual=informe.clubId||(!('clubId' in informe)&&coincidencias.length===1?coincidencias[0].id:'');
  const opciones=[['','Selecciona un club propio'],...clubes.map(e=>[e.id,e.nombre+' · '+e.liga.nombre])];
  if(informe.club&&!clubes.some(e=>e.id===actual))opciones.push([actual||'__historico__',informe.club+' (guardado)']);
  const campo=selector('Club propio',opciones,actual||(informe.club?'__historico__':''),id=>{
    const equipo=clubes.find(e=>e.id===id);
    if(id&&!equipo)return;
    elegirClub(informe,equipo);
    nuevoInforme.recordarClub(equipo);
  });
  campo.dataset.ficha='club';
  return campo;
}

function selectorCompeticion() {
  const ligas=temporadaCatalogo()?.ligas||[];
  const actual=informe.competicion?.id??ligas.find(l=>l.nombre===informe.liga)?.id??'__historica__';
  const nombre=informe.competicion?.nombre??informe.liga;
  const opciones=[['','Selecciona la competición'],['__amistoso__','Amistoso'],...ligas.map(l=>[l.id,l.nombre])];
  if(nombre&&!opciones.some(([id])=>id===actual)){
    opciones.push([actual,nombre+' (guardada)']);
  }
  const campo=selector('Competición del encuentro',opciones,actual,id=>{
    const liga=ligas.find(l=>l.id===id);
    if(!liga&&id&&id!=='__amistoso__')return;
    informe.competicion={id,nombre:liga?.nombre||(id==='__amistoso__'?'Amistoso':''),logo:liga?.logo_path||null};
  });
  campo.dataset.ficha='competicion';
  return campo;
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
    if(informe.equipoId&&!soloVista&&clave==='club'){ficha.append(selectorClub());continue;}
    if (informe.equipoId && !soloVista && ['equipo','liga','temporada'].includes(clave)) {
      const fijo=control(clave==='liga'?'Liga del rival':titulo,informe[clave],()=>{});
      fijo.querySelector('input').readOnly=true;
      ficha.append(fijo);
      if(clave==='liga')ficha.append(selectorCompeticion());
      continue;
    }
    if(informe.equipoId&&soloVista&&clave==='liga'){
      ficha.append(dato(informe,'liga','Liga del rival'),
        dato({nombre:informe.competicion?.nombre??informe.liga},'nombre','Competición del encuentro'));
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
  } else {
    const opciones=opcionesCampogramas(informe.partidos);
    if(opciones.length){
      let origen;
      const acciones=nodo('div','camp-actions');
      const copiar=boton('Copiar alineación',()=>{
        const vacia=crearCampograma({});
        const editada=campo.sistema!==vacia.sistema || campo.direccion!==vacia.direccion
          || campo.puestos.some((p,i)=>p.jugador||p.x!==vacia.puestos[i]?.x||p.y!==vacia.puestos[i]?.y);
        if(editada&&!confirm('¿Quieres reemplazar los jugadores, el sistema y las posiciones de la posible alineación?'))return;
        copiarAlineacion(campo,origen);
        render();
        app.querySelector('.prevista summary').focus();
        anunciar('Alineación copiada');
      },'outline');
      copiar.disabled=true;
      acciones.append(selector('Copiar de un partido',[['','Selecciona un campograma'],
        ...opciones.map(({campo,etiqueta})=>[campo.id,etiqueta])],'',id=>{
        origen=opciones.find(({campo})=>campo.id===id)?.campo;
        copiar.disabled=!origen;
      }),copiar);
      panel.append(acciones);
    }
    panel.append(editarCampo(campo));
  }
  return panel;
}

function ilustracion(bloque, bloques) {
  const actual = informe;
  return editorAdjuntos(bloque, soloVista, () => informe === actual &&
    (!bloques||bloques.includes(bloque)) && !document.querySelector('#informe').hidden);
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
    function subapartado(bloque) {
      const item=nodo('article','bloque');
      if (soloVista) item.append(nodo('h3','',bloque.titulo),nodo('p','texto',bloque.comentarios || '—'));
      else item.append(dato(bloque,'titulo','Título del apartado'),
        dato(bloque,'comentarios',bloque.titulo||'Explicación','textarea'));
      item.append(ilustracion(bloque,grupo.bloques));
      if(!soloVista)item.append(boton('Eliminar subapartado',()=>{
        const imagenes=bloque.imagenes||[];
        if((bloque.comentarios.trim()||imagenes.length)&&
          !confirm('¿Eliminar este subapartado con su texto e imágenes?'))return;
        grupo.bloques.splice(grupo.bloques.indexOf(bloque),1);
        for(const imagen of imagenes)if(imagen.src?.startsWith('blob:'))URL.revokeObjectURL(imagen.src);
        item.remove();
        agregar.focus();
      },'outline'));
      return item;
    }
    const agregar=boton('Añadir subapartado',()=>{
      const bloque={titulo:'',comentarios:'',imagenes:[]};
      grupo.bloques.push(bloque);
      const item=subapartado(bloque);
      rejilla.append(item);
      item.querySelector('input').focus();
    },'outline');
    for(const bloque of grupo.bloques)rejilla.append(subapartado(bloque));
    panel.append(rejilla);
    if(!soloVista)panel.append(agregar);
    zona.append(panel);
  }
  return zona;
}
