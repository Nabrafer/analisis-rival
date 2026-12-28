// El original nunca sale del dispositivo. El lienzo define el recorte que se enviará.
const lado = 320;

export async function retrato(marco, jugador, api) {
  const iniciales = jugador.nombre.trim().split(/\s+/).slice(0,2).map(p=>p[0]).join('').toUpperCase();
  marco.textContent = iniciales || '—';
  if (!jugador.foto_path) return;
  try {
    const blob = await api.imagen(jugador.foto_path);
    if (!marco.isConnected) return;
    const foto = new Image();
    foto.alt = 'Foto de ' + jugador.nombre;
    const url = URL.createObjectURL(blob);
    try {
      foto.src = url;
      await foto.decode();
      marco.replaceChildren(foto);
    } finally { URL.revokeObjectURL(url); }
  } catch {
    marco.title = 'No se pudo cargar la fotografía';
  }
}

export function editorFoto(padre, jugador, api) {
  const caja = document.createElement('div');
  caja.className = 'foto-editor';
  caja.innerHTML = `
    <div class="foto-muestra"></div>
    <div class="foto-opciones">
      <label>Fotografía (opcional)<input type="file" accept="image/jpeg,image/png,image/webp"></label>
      <small role="status">JPEG, PNG o WebP · Recorte cuadrado de 320 × 320 px</small>
      <div hidden>
        <label>Zoom<input type="range" min="100" max="300" value="100"></label>
        <label>Encuadre horizontal<input type="range" value="50"></label>
        <label>Encuadre vertical<input type="range" value="50"></label>
      </div>
      <button type="button" hidden>Descartar selección</button>
    </div>`;
  padre.append(caja);
  const [archivo,zoom,x,y] = caja.querySelectorAll('input');
  const ajustes = zoom.parentElement.parentElement;
  const estado = caja.querySelector('small');
  const descartar = caja.querySelector('button');
  const muestra = caja.firstElementChild;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = lado;
  canvas.setAttribute('aria-label','Vista previa del recorte');
  const ctx = canvas.getContext('2d');
  let original, revision = 0, invalida = false;
  function reiniciar(ficha) {
    revision++;
    jugador = ficha;
    original = null;
    invalida = false;
    archivo.value = '';
    ajustes.hidden = descartar.hidden = true;
    const marco = document.createElement('div');
    marco.className = 'retrato';
    muestra.replaceChildren(marco);
    if (ficha) retrato(marco,ficha,api);
    else marco.textContent = 'Sin foto';
    estado.textContent = 'JPEG, PNG o WebP · Recorte cuadrado de 320 × 320 px';
  }
  function dibujar() {
    const w = original.naturalWidth, h = original.naturalHeight;
    const corte = Math.min(w,h)*100/Number(zoom.value);
    x.disabled = w === corte;
    y.disabled = h === corte;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0,0,lado,lado);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(original,(w-corte)*x.value/100,(h-corte)*y.value/100,corte,corte,0,0,lado,lado);
  }
  reiniciar(jugador);
  descartar.onclick = () => reiniciar(jugador);
  zoom.oninput = x.oninput = y.oninput = dibujar;
  archivo.onchange = async () => {
    const file = archivo.files[0];
    if (!file) return reiniciar(jugador);
    const turno = ++revision;
    invalida = true;
    original = null;
    ajustes.hidden = true;
    descartar.hidden = false;
    estado.textContent = 'Preparando fotografía…';
    const url = URL.createObjectURL(file);
    try {
      if (!['image/jpeg','image/png','image/webp'].includes(file.type)) throw Error();
      const img = new Image();
      img.src = url;
      await img.decode();
      if (turno !== revision) return;
      original = img;
      zoom.value = 100;
      x.value = y.value = 50;
      dibujar();
      muestra.replaceChildren(canvas);
      ajustes.hidden = invalida = false;
      estado.textContent = 'Así se guardará la foto. Ajusta el encuadre si lo necesitas.';
    } catch {
      if (turno !== revision) return;
      muestra.textContent = 'Sin vista previa';
      estado.textContent = 'Imagen no válida. Elige otra foto o descarta la selección.';
    } finally { URL.revokeObjectURL(url); }
  };
  return {
    reiniciar,
    async preparar() {
      if (invalida) throw Error();
      if (!original) return null;
      const exportar = tipo => new Promise(resolve => canvas.toBlob(resolve,tipo,0.84));
      let blob = await exportar('image/webp');
      if (blob?.type !== 'image/webp') blob = await exportar('image/jpeg');
      if (!blob || blob.size > 5242880) throw Error();
      return blob;
    }
  };
}
