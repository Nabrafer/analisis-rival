import { ajustarPosicion } from './modelo.js';

export function nodo(tipo, clase, texto) {
  const elemento = document.createElement(tipo);
  if (clase) elemento.className = clase;
  if (texto !== undefined) elemento.textContent = texto;
  return elemento;
}

export function dibujarCampo(campo, editable = false, seleccionar = () => {}) {
  const terreno = nodo('div','pitch');
  terreno.setAttribute('aria-label', 'Campograma ' + campo.nombre);
  for (const trazo of ['perimetro','medio','circulo','area izq','area der','chica izq','chica der']) {
    terreno.append(nodo('i', 'linea ' + trazo));
  }
  const espejo = campo.direccion === 'izquierda';
  const fichas = campo.puestos.map((puesto, i) => {
    const ficha = nodo(editable ? 'button' : 'span','ficha');
    if (editable) ficha.type = 'button';
    ficha.dataset.puesto = i;
    const j = puesto.jugador;
    const dorsal = nodo('span','dorsal',j ? (j.dorsal ?? '–') : '+');
    if (j?.foto) {
      const foto = nodo('img');
      foto.src = j.foto;
      foto.alt = '';
      foto.draggable = false;
      dorsal.classList.add('con-foto');
      dorsal.replaceChildren(foto,nodo('b','',j.dorsal??'–'));
    }
    ficha.append(dorsal);
    ficha.append(nodo('span','apellido',puesto.jugador?.nombre ?? 'Vacante'));
    ficha.setAttribute('aria-label', 'Puesto ' + (i+1) + ', ' + (puesto.jugador?.nombre ?? 'vacante'));
    function pintar() {
      ficha.style.left = (espejo ? 100 - puesto.x : puesto.x) + '%';
      ficha.style.top = puesto.y + '%';
    }
    pintar();
    if (editable) {
      let gesto;
      ficha.addEventListener('pointerdown', evento => {
        if (evento.button !== 0 || !evento.isPrimary) return;
        ficha.setPointerCapture(evento.pointerId);
        gesto = {id:evento.pointerId,x:evento.clientX,y:evento.clientY,baseX:puesto.x,baseY:puesto.y};
        seleccionar(i);
      });
      ficha.addEventListener('pointermove', evento => {
        if (!gesto || gesto.id !== evento.pointerId) return;
        const rect = terreno.getBoundingClientRect();
        ajustarPosicion(puesto, gesto.baseX + (espejo ? -1 : 1) * (evento.clientX-gesto.x)*100/rect.width,
          gesto.baseY + (evento.clientY-gesto.y)*100/rect.height);
        pintar();
      });
      ficha.addEventListener('lostpointercapture', () => { gesto = undefined; });
      ficha.addEventListener('click', () => seleccionar(i));
      ficha.addEventListener('keydown', evento => {
        const paso = {ArrowLeft:[-2,0],ArrowRight:[2,0],ArrowUp:[0,-2],ArrowDown:[0,2]}[evento.key];
        if (!paso) return;
        evento.preventDefault();
        ajustarPosicion(puesto,puesto.x + paso[0]*(espejo ? -1 : 1),puesto.y + paso[1]);
        seleccionar(i);
        pintar();
      });
    }
    terreno.append(ficha);
    return ficha;
  });
  return {terreno,fichas};
}
