import {retrato} from './foto-jugador.js';

export const roles = {
  POR:'Portero', LD:'Lateral derecho', LI:'Lateral izquierdo', CAD:'Carrilero derecho',
  CAI:'Carrilero izquierdo', CTD:'Central derecho', CTI:'Central izquierdo', CT:'Central',
  MCD:'Mediocentro defensivo', MC:'Mediocentro', VD:'Volante derecho', VI:'Volante izquierdo',
  MP:'Mediapunta', ED:'Extremo derecho', EI:'Extremo izquierdo', DC:'Delantero centro'
};
import {principales, posiciones} from './posiciones.js';
export {principales};
export const personales = ['nombre_deportivo','anio_nacimiento','lugar_nacimiento','pie_dominante','posicion_especifica','secundarias'];
export const edad = anio => anio ? anio+' · cumple '+(new Date().getFullYear()-anio)+' años en '+new Date().getFullYear() : '—';

function el(padre, tipo, texto='', clase='') {
  const x = document.createElement(tipo);
  x.textContent=texto;
  x.className=clase;
  padre.append(x);
  return x;
}

export function elegirPosiciones(form, ficha) {
  const lista = el(form,'datalist');
  lista.id='roles';
  form.elements.posicion_especifica.setAttribute('list',lista.id);
  const otras=el(form,'details');
  const titulo=el(otras,'summary');
  const opciones=el(otras,'div','','roles');
  for(const [codigo,nombre] of Object.entries(roles)) {
    const item=el(lista,'option',nombre);
    item.value=codigo;
    const label=el(opciones,'label');
    const check=el(label,'input');
    check.type='checkbox';
    check.value=codigo;
    label.append(codigo+' · '+nombre);
  }
  const checks=Array.from(opciones.querySelectorAll('input'));
  const valores=()=>checks.filter(c=>c.checked).map(c=>c.value);
  const actualizar=()=>titulo.textContent='Posiciones secundarias · '+(valores().join(', ')||'Seleccionar');
  opciones.onchange=actualizar;
  function asignar(j,bloquear=false) {
    for(const c of checks) {
      c.checked=!!j?.secundarias?.includes(c.value);
      c.disabled=bloquear;
    }
    actualizar();
  }
  asignar(ficha);
  return {valores,asignar};
}

export function observaciones(form, api, id, editable) {
  const area=el(form,'section','','notas');
  el(area,'h3','Observación general');
  const estado=el(area,'small');
  const texto=el(area,editable?'textarea':'p');
  texto.setAttribute('aria-label','Observación general');
  const historial=el(area,'details');
  const fecha=n=>new Date(n.editado_en).toLocaleString('es-ES');
  let original='', lista=[], listo=false;
  async function leer() {
    estado.textContent='Consultando versiones…';
    texto.disabled=true;
    try {
      lista=id ? await api.notas(id) : [];
      original=lista[0]?.contenido??'';
      if(editable) texto.value=original;
      else texto.textContent=original||'Sin observación';
      texto.disabled=false;
      listo=true;
      estado.textContent=lista.length?'Última edición · '+fecha(lista[0]):'Sin ediciones previas';
      historial.hidden=lista.length<2;
      el(historial,'summary','Versiones anteriores ('+Math.max(0,lista.length-1)+')');
      for(const version of lista.slice(1)) {
        el(historial,'small',fecha(version));
        el(historial,'p',version.contenido||'Texto retirado');
      }
    } catch { estado.textContent='No se pudo consultar el historial. Vuelve a abrir la ficha.'; }
  }
  leer();
  return async jugador=>{
    if (!editable || !listo || texto.value.trim()===original) return;
    if(id && (await api.notas(id))[0]?.id!==lista[0]?.id) throw Error('Hay una versión más reciente.');
    await api.anotar(jugador,texto.value.trim());
  };
}

export function tabla(tarjeta,filas,api,abrir) {
  const barra=el(tarjeta,'div','','fila filtros');
  const filtro=el(el(barra,'label','Buscar jugador o dorsal'),'input');
  filtro.type='search';
  const pos=el(el(barra,'label','Posición'),'select');
  pos.add(new Option('Todas',''));
  for(const p of principales) pos.add(new Option(p==='SC'?'SC · Sin clasificar':p,p));
  const orden=el(el(barra,'label','Ordenar por'),'select');
  for(const v of ['Posición','Dorsal ↑','Dorsal ↓','Nombre']) orden.add(new Option(v,v));
  const contenedor=el(tarjeta,'div','','tabla-scroll');
  const table=el(contenedor,'table','','plantilla-tabla');
  const cab=el(el(table,'thead'),'tr');
  for(const t of ['Foto','Nº','Jugador','Año','Pos.','Específica','Pie']) el(cab,'th',t).scope='col';
  const body=el(table,'tbody');
  const nombre=f=>f.jugadores.nombre_deportivo||f.jugadores.nombre;
  const items=filas.map(f=>{
    const j=f.jugadores;
    const tr=el(body,'tr','','jugador');
    retrato(el(el(tr,'td'),'div','','retrato'),j,api);
    el(tr,'td',f.dorsal??'—');
    const ver=el(el(tr,'td'),'button',nombre(f));
    ver.type='button';
    ver.title='Ver ficha de '+j.nombre;
    el(tr,'td',j.anio_nacimiento||'—').title=edad(j.anio_nacimiento);
    const principal=el(tr,'td',f.posicion_principal);
    principal.title=posiciones[f.posicion_principal]||'';
    if(f.posicion_principal==='SC')principal.classList.add('sin-clasificar');
    el(tr,'td',j.posicion_especifica||'—');
    el(tr,'td',j.pie_dominante||'—');
    tr.onclick=()=>abrir({...f,...j,inscripcionId:f.id});
    return {f,tr};
  });
  const vacio=el(tarjeta,'p','No hay coincidencias.');
  function pintar(){
    const n=orden.selectedIndex;
    items.sort(({f:a},{f:b})=>{
      if(n===0 && a.posicion_principal!==b.posicion_principal) return principales.indexOf(a.posicion_principal)-principales.indexOf(b.posicion_principal);
      if(n!==3 && a.dorsal!==b.dorsal) return a.dorsal==null?1:b.dorsal==null?-1:(a.dorsal-b.dorsal)*(n===2?-1:1);
      return nombre(a).localeCompare(nombre(b),'es');
    });
    let total=0;
    for(const {tr,f} of items) {
      const texto=[f.jugadores.nombre,nombre(f),f.dorsal].join(' ').toLowerCase();
      tr.hidden=!!(pos.value && f.posicion_principal!==pos.value)||!texto.includes(filtro.value.trim().toLowerCase());
      if(!tr.hidden) total++;
      body.append(tr);
    }
    vacio.hidden=total>0;
  }
  filtro.oninput=pos.onchange=orden.onchange=pintar;
  pintar();
}
