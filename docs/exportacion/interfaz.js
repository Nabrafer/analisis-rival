import { identidad } from '../modelo.js';
import { tratandoAdjuntos } from '../adjuntos-informe.js?v=18.1';
let anterior;
const secciones = {
  portada:'Portada', resumen:'Datos y resumen', plantilla:'Plantilla rival',
  partidos:'Partidos analizados', contexto:'Contexto y bajas', once:'Posible once rival',
  analisis:'Análisis táctico', propuesta:'Propuesta de partido'
};

export function nombreArchivo(i) {
  const limpio = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'')
    .replace(/[^a-zA-Z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,90);
  return [limpio(i.temporada)||'Temporada','J'+limpio(i.jornada),limpio(i.equipo)||'Rival'].join('_')+'.pdf';
}

export function prepararPDF(informe, descargarImagen, rutasEmblemas = () => ({})) {
  const boton = document.querySelector('#pdf');
  const dialogo = document.querySelector('#pdf-opciones');
  const aviso = dialogo.querySelector('output');
  const nombre = dialogo.querySelector('#nombre-pdf');
  const todas = Object.keys(secciones);
  dialogo.querySelectorAll('fieldset label').forEach(e=>e.remove());
  for (const [clave,texto] of Object.entries(secciones)) {
    const etiqueta = document.createElement('label');
    const entrada = document.createElement('input');
    entrada.type='checkbox';
    entrada.value=clave;
    entrada.checked=true;
    etiqueta.append(entrada,texto);
    dialogo.querySelector('fieldset').append(etiqueta);
  }
  if(anterior)URL.revokeObjectURL(anterior);
  anterior=null;
  dialogo.querySelectorAll('#fotos-pdf label').forEach(e=>e.remove());
  for(const input of dialogo.querySelectorAll('input[type=file]'))input.value='';
  let modulo;
  const recursos = {};
  for (const j of informe.plantilla) {
    const fila=document.createElement('label');
    const entrada=document.createElement('input');
    entrada.id='foto-'+identidad(j);
    entrada.type='file';
    entrada.accept='image/jpeg,image/webp,image/png';
    fila.append((j.dorsal??'S/D')+' · '+(j.completo||j.nombre),entrada);
    dialogo.querySelector('#fotos-pdf').append(fila);
  }
  dialogo.querySelector('#ajustes').onclick = () => {
    dialogo.querySelector('details').open = true;
    nombre.focus();
  };
  boton.disabled=false;
  boton.onclick=()=>{
    nombre.value=nombreArchivo(informe);
    aviso.textContent='';
    dialogo.querySelector('details').open=false;
    dialogo.querySelector('#resultado-pdf').hidden=true;
    const cantidad=informe.partidos.reduce((n,p)=>n+p.campos.length,0);
    dialogo.querySelector('#cuenta-pdf').textContent=cantidad+' campogramas de partidos en una página A4.'+
      (cantidad>6?' Al reducirlos, algunos nombres pueden resultar difíciles de leer.':'');
    dialogo.showModal();
  };
  dialogo.querySelector('#cerrar-pdf').onclick=()=>dialogo.close();
  async function generar(rapido,visualizar) {
    if(tratandoAdjuntos(informe)) { aviso.textContent='Espera a que termine el tratamiento de las imágenes.'; return; }
    const elegidos=rapido?todas:[...dialogo.querySelectorAll('fieldset input:checked')].map(e=>e.value);
    if(!elegidos.length) { aviso.textContent='Selecciona al menos un apartado.'; return; }
    const nombreFinal=rapido?nombreArchivo(informe):(nombre.value.trim().replace(/[\\/:*?"<>|]/g,'-').replace(/\.pdf$/i,'')||'Informe')+'.pdf';
    const destino=visualizar?window.open('','_blank'):null;
    const controles=dialogo.querySelectorAll('button');
    controles.forEach(b=>b.disabled=true);
    aviso.textContent='Preparando el PDF…';
    const enlace=dialogo.querySelector('#resultado-pdf');
    enlace.hidden=true;
    try {
      modulo ??= await import('./pdf.js?v=18.1');
      const fallos=[];
      await Promise.all(Object.entries(rutasEmblemas()).map(async ([id,ruta])=>{
        if(!ruta||dialogo.querySelector('#'+id).files.length)return;
        try { recursos[id]=URL.createObjectURL(await descargarImagen(ruta)); }
        catch { fallos.push(id); }
      }));
      for(const input of dialogo.querySelectorAll('input[type=file]')) {
        const archivo=input.files[0];
        if(archivo) recursos[input.id]=URL.createObjectURL(archivo);
      }
      const blob=await modulo.crearPDF(structuredClone(informe),elegidos,recursos,dialogo.querySelector('#color-club').value);
      if(anterior) URL.revokeObjectURL(anterior);
      anterior=URL.createObjectURL(blob);
      enlace.href=anterior;
      enlace.download=nombreFinal;
      enlace.textContent='Descargar '+nombreFinal;
      enlace.hidden=false;
      if(destino) destino.location.replace(anterior);
      else if(!visualizar) enlace.click();
      aviso.textContent=visualizar&&!destino?'El navegador bloqueó la vista previa. Puedes descargar el archivo.':'PDF preparado.';
      if(fallos.length)aviso.textContent+=' No se pudieron descargar '+fallos.length+' emblemas del catálogo.';
    } catch (error) {
      destino?.close();
      aviso.textContent=error.message || 'No se pudo preparar el PDF.';
    } finally {
      for(const key of Object.keys(recursos)) { URL.revokeObjectURL(recursos[key]); delete recursos[key]; }
      controles.forEach(b=>b.disabled=false);
    }
  }
  dialogo.querySelector('#rapido').onclick=()=>generar(true,false);
  dialogo.querySelector('#avanzado').onclick=()=>generar(false,false);
  dialogo.querySelector('#ver-pdf').onclick=()=>generar(false,true);
}
