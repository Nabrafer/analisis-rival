import {exportar,leerArchivos} from './libro.js';
import {preparar,aplicar} from './lote.js';

function elemento(padre,tipo,texto,clase=''){
  const el=document.createElement(tipo);
  el.textContent=texto||'';
  el.className=clase;
  padre.append(el);
  return el;
}
function marcar(padre,texto,valor,actualizar){
  const label=elemento(padre,'label','','marca');
  const check=elemento(label,'input');
  check.type='checkbox';
  check.checked=valor;
  label.append(texto);
  check.onchange=()=>actualizar(check.checked);
  return check;
}
export function intercambio({panel,api,seleccion,temporadas,cargar,mostrar,admin,fechas,prepararEscudo,bloquear}){
  panel.replaceChildren();
  const cab=elemento(panel,'div','', 'fila');
  elemento(cab,'h3','Excel · Catálogo deportivo');
  const salir=elemento(cab,'button','Volver al catálogo');
  salir.onclick=()=>mostrar();
  const exp=elemento(panel,'section','','panel');
  elemento(exp,'h3','1. Descargar un libro');
  const exportaciones=elemento(exp,'div','','acciones');
  const t=temporadas.find(t=>t.id===seleccion[0]);
  const l=t?.ligas.find(l=>l.id===seleccion[1]);
  const e=l?.equipos.find(e=>e.id===seleccion[2]);
  const botones=['Plantilla vacía',t?.nombre,l?.nombre,e?.nombre];
  botones.forEach((v,n)=>{
    if(!v) return;
    elemento(exportaciones,'button',n?['','Temporada','Liga','Equipo'][n]+' · '+v:v).onclick=async()=>{
      if(!admin()) return;
      esperar(true);
      salida.textContent='Creando el archivo…';
      try{
        await exportar(temporadas,n?await api.inventario():[],seleccion,n);
        salida.textContent='Libro preparado. Conserva los ID al editar.';
      } catch{salida.textContent='No se pudo generar el libro. Comprueba la conexión.';}
      finally{esperar(false);}
    };
  });
  const salida=elemento(exp,'p','El libro contiene datos de catálogo. Las fotos y las observaciones se gestionan por separado.','contexto');
  const imp=elemento(panel,'section','','panel entradas');
  elemento(imp,'h3','2. Preparar una importación');
  elemento(imp,'small','Adjunta el Excel y las imágenes juntos, en carpeta o ZIP. Deja Foto vacía y nombra cada archivo Equipo_Dorsal, por ejemplo SD Lenense_10.jpeg. Sin dorsal, escribe SD Lenense_XX1 en Foto y adjunta SD Lenense_XX1.png.');
  const archivos=elemento(elemento(imp,'label','Excel, ZIP o imágenes'),'input');
  Object.assign(archivos,{type:'file',multiple:true,accept:'.xlsx,.zip,.png,.jpeg,.jpg,.webp'});
  const carpeta=elemento(elemento(imp,'label','Carpeta opcional'),'input');
  Object.assign(carpeta,{type:'file',multiple:true});
  carpeta.setAttribute('webkitdirectory','');
  let completa=false;
  marcar(imp,'Son plantillas completas. Revisar posibles bajas de los equipos con jugadores en el Excel.',false,v=>{completa=v;limpiar();});
  const revisar=elemento(imp,'button','Revisar sin guardar','principal');
  const estado=elemento(imp,'div');
  estado.setAttribute('role','status');
  const vista=elemento(panel,'div');
  function esperar(v){
    bloquear(v);
    panel.disabled=v;
  }
  function limpiar(){vista.replaceChildren();estado.textContent='';}
  archivos.onchange=carpeta.onchange=limpiar;
  revisar.onclick=async()=>{
    if(!admin()) return;
    limpiar();
    esperar(true);
    estado.textContent='Leyendo archivos y comprobando coincidencias…';
    try{
      const libro=await leerArchivos([...archivos.files,...carpeta.files]);
      const catalogo=await api.leer(), personas=await api.inventario();
      const plan=preparar(libro,catalogo,personas,fechas);
      plan.revisar=async()=>{
        const ordenar=(k,v)=>Array.isArray(v)&&v[0]?.id?[...v].sort((a,b)=>a.id.localeCompare(b.id)):v;
        return JSON.stringify([catalogo,personas],ordenar)===JSON.stringify([await api.leer(),await api.inventario()],ordenar);
      };
      estado.textContent='Revisión lista. Aún no se ha guardado ningún cambio.';
      revision(plan);
    } catch(err){estado.textContent='No se pudo revisar. '+err.message;}
    finally{esperar(false);}
  };
  function revision(plan){
    vista.replaceChildren();
    vista.className='panel entradas';
    const {filas,estructura,errores}=plan;
    const {conflictos,bajas,sueltas}=plan.evaluar();
    elemento(vista,'h3','3. Revisar los cambios');
    const nuevos=filas.filter(f=>f.elegido===null).length;
    elemento(vista,'p',filas.length+' filas de jugadores · '+nuevos+' altas nuevas · '+estructura.length+' cambios de catálogo · '+filas.filter(f=>f.foto).length+' fotos asociadas');
    function miniatura(linea,img){
      const foto=elemento(linea,'img');
      foto.alt=img.ruta;
      const url=URL.createObjectURL(img.file);
      foto.onload=foto.onerror=()=>URL.revokeObjectURL(url);
      foto.src=url;
    }
    if(sueltas.length){
      const bloque=elemento(vista,'section','','entradas');
      elemento(bloque,'h3','Fotos sin coincidencia única');
      elemento(bloque,'small','Elige la fila correcta o descarta la imagen. Si falta un jugador, resuelve primero su identidad más abajo. Los archivos J- están reservados a su ID.');
      for(const img of sueltas){
        const linea=elemento(bloque,'div','','acciones');
        miniatura(linea,img);
        const sel=elemento(elemento(linea,'label','Asignar '+img.ruta),'select');
        sel.add(new Option('Selecciona jugador o descarta la imagen',''));
        sel.add(new Option('Omitir esta imagen','omitir'));
        const actual=plan.pendientes.get(img);
        if(!img.file.name.toLowerCase().startsWith('j-')) filas.forEach((f,i)=>{
          if(f.elegido===undefined || (f.foto && f.foto!==img)) return;
          sel.add(new Option([f.ref,f.persona.nombre,f.e.nombre,f.t.nombre,'Nº '+(f.inscripcion.dorsal??'—')].join(' · '),String(i)));
        });
        sel.value=actual===null?'omitir':actual?String(filas.indexOf(actual)):'';
        sel.onchange=()=>{
          const fila=filas[sel.value];
          if(actual) delete actual.usarFoto;
          if(fila) delete fila.usarFoto;
          plan.pendientes.set(img,sel.value==='omitir'?null:fila);
          revision(plan);
        };
      }
    }
    const incidencias=[...errores,...conflictos];
    if(incidencias.length){
      const avisos=elemento(vista,'div','','revision-lista');
      for(const error of incidencias) elemento(avisos,'p',error,'peligro');
    }
    const lista=elemento(vista,'div','','revision-lista');
    function imagen(linea,f,anterior){
      if(!f.foto){
        if(!f.tabla) elemento(linea,'small',anterior?'Se conserva la foto actual.':'Sin foto asociada.');
        return;
      }
      miniatura(linea,f.foto);
      f.usarFoto??=!anterior;
      marcar(linea,(anterior?'Sustituir imagen por ':'Usar ')+f.foto.ruta,f.usarFoto,v=>f.usarFoto=v);
    }
    function detalle(linea,datos){
      const campos=Object.entries(datos).map(([k,v])=>k.replaceAll('_',' ')+' → '+v);
      if(campos.length) elemento(linea,'small',campos.join(' · '));
    }
    for(const f of estructura){
      const linea=elemento(lista,'section');
      elemento(linea,'strong',f.ref+' · '+(f.obj.id?'Actualizar ':'Crear ')+f.obj.nombre);
      detalle(linea,f.delta);
      imagen(linea,f,f.obj.escudo_path||f.obj.logo_path);
    }
    for(const f of filas){
      const linea=elemento(lista,'section');
      elemento(linea,'strong',f.ref+' · '+f.persona.nombre+' · '+f.e.nombre+' · '+f.t.nombre);
      if(f.elegido===undefined||f.manual){
        f.manual=true;
        const sel=elemento(linea,'select');
        sel.setAttribute('aria-label','Resolver '+f.ref);
        sel.add(new Option('Selecciona la ficha correcta',''));
        for(const j of f.opciones) sel.add(new Option([j.nombre,j.anio_nacimiento,j.nombre_deportivo,j.id.slice(0,8)].filter(Boolean).join(' · '),j.id));
        sel.add(new Option('Crear otra persona','alta'));
        sel.value=f.elegido===null?'alta':f.elegido?.id||'';
        sel.onchange=()=>{
          f.elegido=sel.value==='alta'?null:f.opciones.find(j=>j.id===sel.value);
          for(const [img,fila] of plan.pendientes) if(fila===f) plan.pendientes.delete(img);
          delete f.usarFoto;
          const scroll=lista.scrollTop;
          revision(plan);
          vista.querySelectorAll('.revision-lista')[incidencias.length&&plan.evaluar().conflictos.length?1:0]?.scrollTo(0,scroll);
        };
      }
      if(f.elegido===undefined) continue;
      elemento(linea,'small',!f.elegido?'Crear e inscribir':!f.actual?'Inscribir ficha existente':Object.keys({...f.personal,...f.deportivos}).length?'Actualizar':'Sin cambios de datos');
      detalle(linea,{...f.personal,...f.deportivos});
      imagen(linea,f,f.elegido?.foto_path);
    }
    if(incidencias.length){
      elemento(vista,'p','Resuelve todas las incidencias antes de continuar. Si has editado el archivo, vuelve a seleccionarlo.');
      return;
    }
    const seleccionadas=new Set();
    if(completa&&bajas.length){
      elemento(vista,'h3','Posibles bajas · '+bajas.length);
      for(const b of bajas) marcar(vista,'Dar de baja a '+b.j.nombre+' · '+b.e.nombre,false,v=>v?seleccionadas.add(b):seleccionadas.delete(b));
    }
    elemento(vista,'small','Solo se aplicarán las bajas marcadas. Si se interrumpe la conexión, los cambios ya guardados se conservan.');
    const confirmar=elemento(vista,'button','Confirmar importación','principal');
    const progreso=elemento(vista,'p');
    progreso.setAttribute('role','status');
    confirmar.onclick=async()=>{
      if(!admin()||panel.disabled) return;
      esperar(true);
      let paso='Comprobación de cambios';
      try{
        if(!await plan.revisar()){
          confirmar.disabled=true;
          progreso.textContent='El catálogo ha cambiado durante la revisión. Pulsa Revisar sin guardar para actualizar la propuesta.';
          return;
        }
        const n=await aplicar(plan,[...seleccionadas],api,prepararEscudo,v=>{progreso.textContent=paso=v;});
        await cargar('Importación terminada · '+n+' filas procesadas · '+filas.filter(f=>f.foto&&f.usarFoto).length+' fotos guardadas · '+seleccionadas.size+' bajas.');
      }catch{
        confirmar.disabled=true;
        progreso.textContent='Interrupción en '+paso+'. Revisa los registros guardados y vuelve a preparar el lote antes de repetir.';
        salir.onclick=()=>cargar();
      }finally{esperar(false);}
    };
  }
}
