import {editorFoto, retrato} from './foto-jugador.js';
import {edad, personales, elegirPosiciones, observaciones, tabla as tablaJugadores} from './fichas.js';

const niveles = [
  ['temporadas','Temporada','Nueva temporada'],
  ['ligas','Liga','Nueva liga'],
  ['equipos','Equipo','Nuevo equipo'],
  ['jugadores','Jugador','Añadir jugador']
];
const campos = [
  [['fecha_inicio','Inicio','date'],['fecha_fin','Fin','date']],
  [],
  [['estadio','Estadio'],['superficie','Superficie','select'],['largo','Largo (m)','number'],['ancho','Ancho (m)','number']],
  [['nombre_deportivo','Nombre deportivo'],['anio_nacimiento','Año de nacimiento','number'],['lugar_nacimiento','Lugar de nacimiento'],['pie_dominante','Pie dominante','select'],['posicion_especifica','Posición específica'],['secundarias','Posiciones secundarias'],['dorsal','Dorsal','number'],['posicion_principal','Posición principal (obligatoria)','select'],['procedencia','Equipo de procedencia']]
];
const posiciones = {POR:'Portero',LT:'Lateral',CT:'Central',MC:'Mediocentro',EXT:'Extremo',DC:'Delantero'};
const pies = {Derecho:'Derecho',Izquierdo:'Izquierdo',Ambidiestro:'Ambidiestro'};
function fechas(nombre) {
  const m = /^([1-9]\d{3})(?:\s*[/\-]\s*(\d{2}|\d{4}))?$/.exec(nombre.trim());
  if (!m || m[1] === '9999') return null;
  const fin = String(Number(m[1])+1);
  if (m[2] && ![fin,fin.slice(-2)].includes(m[2])) return null;
  return {nombre:m[1]+'/'+fin.slice(-2),fecha_inicio:m[1]+'-07-01',fecha_fin:fin+'-06-30'};
}
async function prepararEscudo(archivo) {
  if (!['image/png','image/jpeg','image/webp'].includes(archivo.type)) throw Error();
  const img = await createImageBitmap(archivo);
  const canvas = document.createElement('canvas');
  const escala = Math.min(1,512/Math.max(img.width,img.height));
  canvas.width = Math.max(1,Math.round(img.width*escala));
  canvas.height = Math.max(1,Math.round(img.height*escala));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  img.close();
  const png = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
  if (!png) throw Error();
  return png;
}
function imagen(padre,archivo) {
  const img = nodo('img',padre);
  img.alt = 'Escudo del equipo';
  const url = URL.createObjectURL(archivo);
  img.onload = img.onerror = () => URL.revokeObjectURL(url);
  img.src = url;
}
const superficies = { natural:'Hierba natural', sintetica:'Hierba sintética' };
const mensajes = {
  '23505':'Ya existe ese nombre en este ámbito. Elige otro.',
  '23503':'Hay registros vinculados o se ha modificado el catálogo. Revisa las dependencias antes de continuar.',
  '42501':'No tienes permisos para este cambio.',
  PGRST116:'No se pudo confirmar el cambio. Actualiza los datos y comprueba tus permisos.'
};
function nodo(tipo, padre, texto, clase) {
  const el = document.createElement(tipo);
  if (texto) el.textContent = texto;
  if (clase) el.className = clase;
  padre.append(el);
  return el;
}
function boton(padre, nombre, accion, clase) {
  const b = nodo('button', padre, nombre, clase);
  b.type = 'button';
  b.onclick = accion;
  return b;
}

export function iniciarCatalogo(api, rol) {
  const dialogo = document.querySelector('#catalogo');
  const panel = document.querySelector('#contenido-catalogo');
  const estado = document.querySelector('#estado-catalogo');
  const cerrar = document.querySelector('#volver-informe');
  const admin = () => rol() === 'administrador';
  const seleccion = [];
  let temporadas = [], turno = 0, guardando = false;
  function aviso(texto = '', error = false) {
    estado.textContent = texto;
    estado.dataset.error = error;
  }
  function volver() {
    if (!guardando) dialogo.close();
  }
  cerrar.onclick = volver;
  dialogo.oncancel = e => { if (guardando) e.preventDefault(); };
  dialogo.onclose = () => { turno++; panel.replaceChildren(); temporadas = []; };
  document.querySelector('#abrir-catalogo').onclick = () => {
    document.querySelector('#aviso-catalogo').textContent = admin()
      ? 'Administrador · Al guardar, los cambios se comparten en Supabase. El borrador del informe se mantiene aparte.'
      : 'Solo lectura · Consulta las temporadas, ligas, equipos y plantillas compartidas.';
    dialogo.showModal();
    cargar();
  };

  async function cargar(mensaje = '') {
    const actual = ++turno;
    panel.replaceChildren();
    aviso(mensaje || 'Cargando catálogo…');
    try {
      const datos = await api.leer();
      if (turno !== actual) return;
      temporadas = datos;
      mostrar(mensaje);
    } catch {
      if (turno !== actual) return;
      aviso(mensaje + ' No se pudo actualizar el catálogo. Comprueba la conexión.', true);
      boton(panel, 'Reintentar', () => cargar());
    }
  }

  function mostrar(mensaje = '') {
    const actual = ++turno;
    panel.replaceChildren();
    aviso(mensaje);
    let lista = temporadas;
    for (const [i, [tabla, titulo, alta]] of niveles.slice(0,3).entries()) {
      if (i) lista.sort((a,b) => a.nombre.localeCompare(b.nombre,'es'));
      const ficha = lista.find(x => x.id === seleccion[i]) || lista[0];
      seleccion[i] = ficha?.id;
      const tarjeta = nodo('section', panel, '', 'panel');
      const fila = nodo('div', tarjeta, '', 'fila nivel');
      if (ficha) {
        const label = nodo('label', fila, titulo);
        const select = nodo('select', label);
        for (const item of lista) select.add(new Option(item.nombre, item.id));
        select.value = ficha.id;
        select.onchange = () => {
          seleccion.splice(i, seleccion.length, select.value);
          mostrar();
        };
      } else {
        nodo('h3', fila, ['No hay temporadas disponibles', 'Esta temporada aún no tiene ligas', 'Esta liga aún no tiene equipos'][i]);
        const ayuda = admin()
          ? 'Pulsa «' + alta + '» para empezar.'
          : 'Solo un administrador puede añadir ' + tabla + '. Cuando lo haga, pulsa «Actualizar datos».';
        nodo('p', tarjeta, ayuda, 'contexto');
        if (i === 0) nodo('p', tarjeta, 'La temporada del informe de prueba es ficticia y no se añade automáticamente al catálogo.', 'contexto');
      }
      if (admin()) {
        const acciones = nodo('div', fila, '', 'acciones');
        boton(acciones, alta, () => editar(i), 'principal');
        if (ficha) {
          boton(acciones, 'Editar', () => editar(i, ficha));
          boton(acciones, 'Eliminar', () => editar(i, ficha, true), 'peligro');
        }
      }
      if (!ficha) break;
      const detalle = campos[i].map(([key,label]) => {
        const valor = i===0 ? (fechas(ficha.nombre)?.[key] ?? ficha[key]) : ficha[key];
        if (valor == null || valor === '') return '';
        return label + ' · ' + (key === 'superficie' ? superficies[valor] : valor);
      }).filter(Boolean);
      if (detalle.length) nodo('small', tarjeta, detalle.join('   /   '));
      if (tabla === 'equipos' || tabla === 'ligas') {
        const ruta=ficha.escudo_path||ficha.logo_path;
        if (ruta) {
          const marco = nodo('div',fila);
          fila.prepend(marco);
          api.imagen(ruta).then(blob => {
            if (actual === turno) {
              imagen(marco,blob);
              if(tabla==='ligas') marco.firstChild.alt='Logotipo de liga';
            }
          }).catch(() => nodo('small',marco,'Imagen no disponible'));
        }
      }
      if(tabla==='equipos') plantilla(ficha.id,actual);
      else lista = ficha[niveles[i+1][0]];
    }
    const herramientas=nodo('div',panel,'','acciones');
    boton(herramientas, 'Actualizar datos', () => cargar());
    if(admin()) boton(herramientas,'Importar y exportar Excel',async()=>{
      const {intercambio}=await import('./intercambio.js');
      if(!admin() || !herramientas.isConnected) return;
      turno++;
      aviso();
      dialogo.scrollTop=0;
      intercambio({panel,api,seleccion,temporadas,cargar,mostrar,admin,fechas,prepararEscudo,
        bloquear:v=>{guardando=cerrar.disabled=v;}});
    },'principal');
  }

  async function plantilla(id, actual) {
    const tarjeta = nodo('section', panel, '', 'panel');
    const cabecera = nodo('div', tarjeta, '', 'fila');
    const titulo = nodo('h3', cabecera, 'Cargando plantilla…');
    try {
      const filas = await api.plantilla(id);
      if (actual !== turno) return;
      titulo.textContent = 'Plantilla · ' + filas.length;
      if (admin()) boton(cabecera, 'Añadir jugador', () => editar(3), 'principal');
      if (!filas.length) nodo('small', tarjeta, 'Sin jugadores inscritos.');
      if(filas.length) tablaJugadores(tarjeta,filas,api,f=>editar(3,f,false,true));
    } catch {
      titulo.textContent = 'No se pudo consultar la plantilla. Actualiza los datos.';
    }
  }

  function inscripcionActual(ficha) {
    return {id:ficha.inscripcionId,jugador:ficha.id,temporada:seleccion[0],equipo:seleccion[2]};
  }

  function movimiento(ficha, baja) {
    if (!admin() || guardando) return;
    const origen = inscripcionActual(ficha);
    const temporada = temporadas.find(t=>t.id===origen.temporada);
    const liga = temporada.ligas.find(l=>l.id===seleccion[1]);
    const equipo = liga.equipos.find(e=>e.id===origen.equipo);
    turno++;
    aviso();
    panel.replaceChildren();
    const form = nodo('form',panel,'','panel');
    nodo('h3',form,baja ? 'Dar de baja en la plantilla' : 'Cambiar de equipo');
    const fila = nodo('div',form,'','acciones');
    retrato(nodo('div',fila,'','retrato'),ficha,api);
    const info = nodo('div',fila,'','datos-jugador');
    nodo('strong',info,ficha.nombre);
    nodo('small',info,[temporada.nombre,liga.nombre,equipo.nombre].join(' · '));
    const destinos = new Map();
    let destino, dorsal, posicion;
    if (baja) {
      nodo('p',form,'Se eliminará únicamente la inscripción en '+equipo.nombre+' de la temporada '+temporada.nombre+
        ', incluidos el dorsal y la posición principal. La ficha, la foto y las demás temporadas se conservarán.');
      nodo('small',form,'Para volver a inscribirlo, usa «Añadir jugador» y «Buscar jugador existente».');
    } else {
      destino = nodo('select',nodo('label',form,'Equipo de destino'));
      destino.required = true;
      destino.add(new Option('Selecciona otro equipo',''));
      for (const l of temporada.ligas) {
        const equipos = l.equipos.filter(e=>e.id!==origen.equipo).sort((a,b)=>a.nombre.localeCompare(b.nombre,'es'));
        if (!equipos.length) continue;
        const grupo = nodo('optgroup',destino);
        grupo.label = l.nombre;
        for (const e of equipos) {
          grupo.append(new Option(e.nombre,e.id));
          destinos.set(e.id,{liga:l,equipo:e});
        }
      }
      if (!destinos.size) {
        destino.disabled = true;
        nodo('p',form,'No hay otro equipo en esta temporada. Crea el equipo de destino antes de realizar el cambio.');
      } else {
        dorsal = nodo('input',nodo('label',form,'Dorsal en el nuevo equipo'));
        Object.assign(dorsal,{type:'number',min:'0',max:'2147483647',step:'1',value:ficha.dorsal ?? ''});
        posicion = nodo('select',nodo('label',form,'Posición principal en el nuevo equipo'));
        for (const [codigo,nombre] of Object.entries(posiciones)) posicion.add(new Option(codigo+' · '+nombre,codigo));
        posicion.value = ficha.posicion_principal;
        posicion.required = true;
        const resumen = nodo('small',form,'La ficha y la posición específica se conservarán.');
        destino.onchange = () => {
          const d = destinos.get(destino.value);
          resumen.textContent = d ? ficha.nombre+' saldrá de '+equipo.nombre+' y pasará a '+d.equipo.nombre+' ('+d.liga.nombre+').'
            : 'Selecciona otro equipo de esta temporada.';
        };
      }
    }
    const acciones = nodo('div',form,'','acciones');
    const cancelar = boton(acciones,'Cancelar',()=>mostrar());
    if (baja || destinos.size) {
      const confirmar = nodo('button',acciones,baja ? 'Confirmar baja' : 'Confirmar cambio',baja ? 'peligro' : 'principal');
      confirmar.type = 'submit';
    }
    form.onsubmit = async ev => {
      ev.preventDefault();
      if (guardando || !admin()) return;
      const elegido = destinos.get(destino?.value);
      if (!baja && !elegido) return;
      const cambios = baja ? null : {equipo_id:elegido.equipo.id};
      if (!baja) {
        if (dorsal.value !== String(ficha.dorsal ?? '')) cambios.dorsal = dorsal.value === '' ? null : Number(dorsal.value);
        if (posicion.value !== ficha.posicion_principal) cambios.posicion_principal = posicion.value;
      }
      guardando = panel.disabled = cerrar.disabled = true;
      aviso('Actualizando la plantilla…');
      try {
        await api.modificarInscripcion(origen,cambios);
        if (elegido) seleccion.splice(1,2,elegido.liga.id,elegido.equipo.id);
        await cargar(baja ? ficha.nombre+' ha causado baja en '+equipo.nombre+'. Se conserva su ficha.'
          : ficha.nombre+' ha pasado de '+equipo.nombre+' a '+elegido.equipo.nombre+'.');
      } catch (error) {
        await cargar(error.code==='PGRST116' ? 'La inscripción ha cambiado o ya no tienes permiso. Revisa la plantilla actualizada.'
          : 'No se pudo confirmar la operación. Comprueba la plantilla antes de intentarlo de nuevo.');
      } finally {
        guardando = panel.disabled = cerrar.disabled = false;
      }
    };
    dialogo.scrollTop = 0;
    (destinos.size ? destino : cancelar).focus();
  }

  function editar(i, ficha, borrar = false, ver=false) {
    const consulta = (ver || !admin()) && i===3 && ficha;
    if (!admin() && !consulta) return;
    turno++;
    aviso();
    panel.replaceChildren();
    const [tabla,titulo,alta] = niveles[i];
    const form = nodo('form', panel, '', 'panel');
    nodo('h3', form, consulta ? ficha.nombre : ficha ? (borrar ? 'Eliminar ' : 'Editar ') + titulo.toLowerCase() + ' · ' + ficha.nombre : alta);
    const temporada = temporadas.find(t => t.id === seleccion[0]);
    const liga = temporada?.ligas.find(l => l.id === seleccion[1]);
    if (i) nodo('small', form, [temporada.nombre, i >= 2 && liga.nombre,
      i === 3 && liga.equipos.find(x => x.id === seleccion[2]).nombre].filter(Boolean).join(' / '));
    if (consulta) {
      retrato(nodo('div',form,'','retrato grande'),ficha,api);
      const datos=nodo('div',form,'','ficha-datos');
      for (const [key,label] of campos[3]) {
        const valor = key==='posicion_principal' ? posiciones[ficha[key]] : key==='anio_nacimiento'?edad(ficha[key]):key==='secundarias'?ficha[key]?.join(', '):ficha[key];
        const item=nodo('div',datos);
        nodo('small',item,label.replace(' (obligatoria)',''));
        nodo('strong',item,valor===0?'0':valor||'—');
      }
      observaciones(form,api,ficha.id,false);
      const hist=nodo('details',form);
      nodo('summary',hist,'Historial de equipos');
      api.historial(ficha.id).then(filas=>{
        filas.sort((a,b)=>b.temporadas.nombre.localeCompare(a.temporadas.nombre));
        for(const f of filas) nodo('p',hist,[f.temporadas.nombre,f.equipos.nombre,f.posicion_principal,f.dorsal??'—'].join(' · '));
      }).catch(()=>nodo('small',hist,'No se pudo consultar el historial.'));
      if(admin()){
        const acciones=nodo('div',form,'','acciones');
        boton(acciones,'Editar ficha',()=>editar(3,ficha),'principal');
        boton(acciones,'Cambiar equipo',()=>movimiento(ficha,false));
        boton(acciones,'Dar de baja',()=>movimiento(ficha,true),'peligro');
      }
      boton(form,'Volver a la plantilla',()=>mostrar()).focus();
      dialogo.scrollTop = 0;
      return;
    }
    let archivo, jugadorId, coincidencias, foto, otras, guardarNota;
    if (borrar) {
      nodo('p', form, 'Se eliminará este registro para todos los usuarios. Si tiene datos vinculados, la base de datos impedirá el borrado.');
    } else {
      if (i===3) nodo('small',form,'Datos del jugador compartidos entre temporadas. Una única foto actualizable.');
      for (const [key,label,tipo = 'text'] of [['nombre',i ? 'Nombre (obligatorio)' : 'Temporada o año inicial'],...i ? campos[i] : []]) {
        if(key==='secundarias'){ otras=elegirPosiciones(form,ficha); continue; }
        if (key==='dorsal') {
          foto = editorFoto(form,ficha,api);
          nodo('h3',form,'Inscripción · '+temporada.nombre);
        }
        const campo = nodo('label', form, label);
        if(i===3 && key==='nombre') campo.textContent='Nombre y apellidos (obligatorio)';
        const input = nodo(tipo === 'select' ? 'select' : 'input', campo);
        input.name = key;
        if (tipo === 'select') {
          input.required = key === 'posicion_principal';
          input.add(new Option(input.required ? 'Elige una posición' : 'Sin especificar',''));
          const opciones = {superficie:superficies,pie_dominante:pies,posicion_principal:posiciones}[key];
          for (const [valor,nombre] of Object.entries(opciones)) input.add(new Option(opciones===posiciones ? valor+' · '+nombre : nombre,valor));
        } else input.type = tipo;
        if (tipo === 'number') Object.assign(input,{min:'0.01',max:'9999.99',step:'0.01'});
        if (key === 'dorsal') Object.assign(input,{min:'0',max:'2147483647',step:'1'});
        if (key === 'anio_nacimiento') Object.assign(input,{min:'1000',max:String(new Date().getFullYear()),step:'1'});
        if (key === 'nombre') input.required = true;
        if (key==='pie_dominante' && ficha?.[key] && !pies[ficha[key]]) input.add(new Option(ficha[key],ficha[key]));
        input.value = ficha?.[key] ?? '';
        if (i===3 && key==='nombre') coincidencias = nodo('div',form,'','coincidencias');
      }
      const nombre = form.elements.nombre;
      if(i===3) guardarNota=observaciones(form,api,ficha?.id,true);
      if (i===0) {
        nombre.placeholder = '2025/26';
        const periodo = nodo('small',form);
        nombre.oninput = () => {
          const rango = fechas(nombre.value);
          periodo.textContent = rango ? 'Del 1 de julio de '+rango.fecha_inicio.slice(0,4)+' al 30 de junio de '+rango.fecha_fin.slice(0,4)
            : 'Introduce el año de inicio o dos años consecutivos, por ejemplo 2025/26.';
        };
        nombre.oninput();
      }
      if (i===2 || i===1) {
        archivo = nodo('input',nodo('label',form,i===1?'Logotipo de liga (opcional)':ficha?.escudo_path ? 'Cambiar escudo' : 'Escudo del equipo (opcional)'));
        archivo.type = 'file';
        archivo.accept = 'image/png,image/jpeg,image/webp';
        const vista = nodo('div',form);
        archivo.onchange = () => {
          vista.replaceChildren();
          if (archivo.files.length) imagen(vista,archivo.files[0]);
        };
      }
      if (i===3 && !ficha) {
        const pie = form.elements.pie_dominante;
        const especifica = form.elements.posicion_especifica;
        const buscar = () => {
          coincidencias.replaceChildren();
          boton(coincidencias,'Buscar jugador existente',async () => {
            const texto = nombre.value.trim();
            if (!texto) return aviso('Escribe el nombre o parte de él para buscar.',true);
            try {
              const lista = await api.buscar(texto);
              if (!form.isConnected || texto !== nombre.value.trim() || jugadorId) return;
              buscar();
              aviso();
              if (!lista.length) nodo('small',coincidencias,'Sin coincidencias. Al guardar se creará un jugador nuevo.');
              for (const j of lista) {
                const actual = j.plantillas.find(p=>p.temporada_id===temporada.id);
                const info = [j.nombre,j.anio_nacimiento,j.pie_dominante,actual ? 'Ya inscrito en '+actual.equipos.nombre : j.plantillas[0]?.equipos.nombre].filter(Boolean).join(' · ');
                const opcion = boton(coincidencias,info,() => {
                  jugadorId = j.id;
                  foto.reiniciar(j);
                  otras.asignar(j,true);
                  for(const k of personales.slice(0,3)){
                    form.elements[k].value=j[k]??'';
                    form.elements[k].readOnly=true;
                  }
                  form.querySelector('.notas').hidden=true;
                  nombre.value = j.nombre;
                  nombre.readOnly = pie.disabled = especifica.readOnly = true;
                  especifica.value = j.posicion_especifica ?? '';
                  pie.value = j.pie_dominante || '';
                  coincidencias.replaceChildren();
                  boton(coincidencias,'Cambiar jugador',() => {
                    jugadorId = null;
                    foto.reiniciar(null);
                    otras.asignar(null);
                    for(const k of personales.slice(0,3)){
                      form.elements[k].value='';
                      form.elements[k].readOnly=false;
                    }
                    form.querySelector('.notas').hidden=false;
                    nombre.readOnly = pie.disabled = especifica.readOnly = false;
                    nombre.value = pie.value = especifica.value = '';
                    buscar();
                  });
                });
                opcion.disabled = !!actual;
              }
            } catch { aviso('No se pudo buscar. Comprueba la conexión.',true); }
          });
          nodo('small',coincidencias,'Si no seleccionas una ficha existente, se creará un jugador nuevo.');
        };
        nombre.oninput = buscar;
        buscar();
      }
    }
    const acciones = nodo('div', form, '', 'acciones');
    nodo('button', acciones, borrar ? 'Confirmar eliminación' : 'Guardar', borrar ? 'peligro' : 'principal').type = 'submit';
    boton(acciones, 'Cancelar', () => mostrar());
    form.onsubmit = async e => {
      e.preventDefault();
      if (guardando || !admin()) return;
      const datos = Object.fromEntries([...new FormData(form)].map(([k,v]) => [k,v.trim() || null]));
      if (!borrar && !datos.nombre) return aviso('Escribe un nombre.', true);
      if (!borrar && i===0) {
        const rango = fechas(datos.nombre);
        if (!rango) return aviso('Introduce una temporada válida, por ejemplo 2025/26.',true);
        Object.assign(datos,rango);
      }
      if (!ficha && i) datos.temporada_id = temporada.id;
      if (!ficha && i === 2) datos.liga_id = liga.id;
      guardando = panel.disabled = cerrar.disabled = true;
      aviso('Guardando…');
      let creando = false;
      try {
        if (i===3) {
          const persona={nombre:datos.nombre};
          datos.secundarias=otras.valores();
          if(datos.anio_nacimiento) datos.anio_nacimiento=Number(datos.anio_nacimiento);
          for(const k of personales) persona[k]=datos[k];
          const {dorsal,posicion_principal,procedencia}=datos;
          const inscripcion={dorsal,posicion_principal,procedencia};
          const reutilizado=!!jugadorId;
          let imagen;
          try { imagen = await foto.preparar(); }
          catch {
            form.querySelector('input[type=file]').scrollIntoView({block:'center'});
            return aviso('Revisa la fotografía antes de guardar.',true);
          }
          if (ficha) {
            const cambios = {};
            for (const [k,v] of Object.entries(inscripcion)) {
              if (String(ficha[k] ?? '') !== String(v ?? '')) cambios[k] = v;
            }
            if (Object.keys(cambios).length) await api.modificarInscripcion(inscripcionActual(ficha),cambios);
            jugadorId = ficha.id;
          } else if (!jugadorId) {
            creando = true;
            jugadorId = (await api.guardar('jugadores',null,persona)).id;
          }
          if (!ficha) await api.guardar('plantillas',null,{...inscripcion,temporada_id:temporada.id,jugador_id:jugadorId,equipo_id:seleccion[2]});
          const cambios = {};
          if(ficha) for(const [k,v] of Object.entries(persona)){
            if(JSON.stringify(v)!==JSON.stringify(ficha[k]??(k==='secundarias'?[]:null))) cambios[k]=v;
          }
          if (imagen) {
            aviso('Subiendo fotografía privada…');
            try { cambios.foto_path = await api.subirFoto(jugadorId,imagen); }
            catch { return await cargar('No se pudo subir la foto. Revisa los datos de la plantilla y vuelve a Editar ficha para completar los cambios.'); }
          }
          if (Object.keys(cambios).length) {
            try { await api.guardar('jugadores',jugadorId,cambios); }
            catch { return await cargar('No se pudo confirmar la ficha personal. La inscripción puede haberse guardado. Revisa la plantilla antes de reintentar.'); }
          }
          if(!reutilizado) try { await guardarNota(jugadorId); }
          catch {return await cargar('Ficha guardada. No se pudo confirmar la observación. Revisa las versiones antes de volver a editar.');}
          return await cargar(ficha ? 'Ficha actualizada.' : 'Jugador inscrito en la plantilla.');
        }
        let png;
        if (archivo?.files.length) {
          try { png = await prepararEscudo(archivo.files[0]); }
          catch { return aviso('Escudo no válido. Selecciona una imagen PNG, JPEG o WebP.',true); }
        }
        const registro = borrar ? await api.eliminar(tabla, ficha.id) : await api.guardar(tabla, ficha?.id, datos);
        seleccion.splice(i, seleccion.length, borrar ? undefined : registro.id);
        if (png) {
          try { await api.guardarEscudo(registro.id,png,tabla); }
          catch { return await cargar('Registro guardado. No se pudo confirmar la imagen. Revisa la ficha y usa Editar para reintentarlo.'); }
        }
        await cargar(borrar ? 'Registro eliminado.' : 'Cambios guardados en Supabase.');
      } catch (error) {
        if (i===3 && ficha) return aviso('No se pudo confirmar la edición. Revisa la inscripción antes de reintentar.',true);
        if (i===3 && jugadorId) {
          return await cargar(error.code==='23505' ? 'El jugador ya está inscrito esta temporada.' :
            'No se pudo confirmar la inscripción. Revisa la plantilla y usa Buscar jugador existente para reintentar con la misma ficha.');
        }
        if (creando) return aviso('No se pudo confirmar el alta. Busca el jugador antes de repetirla.',true);
        aviso(mensajes[error.code] || 'No se pudo confirmar el cambio. Comprueba la conexión y revisa los datos antes de repetirlo.', true);
      } finally {
        guardando = panel.disabled = cerrar.disabled = false;
      }
    };
    dialogo.scrollTop = 0;
    form.querySelector('input:not([type=file]),button[type=button]').focus();
  }
}
