export function bloquesConAdjuntos(informe) {
  return [
    ...(informe.planGeneral || []),
    ...[informe.tactica, informe.propuesta].flatMap(grupos =>
      (grupos || []).flatMap(grupo => grupo.bloques))
  ];
}

export function imagenesDelBloque(bloque) {
  return bloque.imagenes ?? (bloque.imagen ? [{src:bloque.imagen,pie:''}] : []);
}

export function prepararAdjuntos(informe) {
  for (const bloque of bloquesConAdjuntos(informe)) {
    bloque.imagenes ??= bloque.imagen
      ? [{id:crypto.randomUUID(),src:bloque.imagen,pie:''}]
      : [];
    delete bloque.imagen;
  }
}

export function adjuntos(informe) {
  return bloquesConAdjuntos(informe).flatMap(imagenesDelBloque);
}

export function liberarAdjuntos(informe) {
  for (const imagen of adjuntos(informe)) {
    if (imagen.src?.startsWith('blob:')) URL.revokeObjectURL(imagen.src);
  }
}

const pendientes = new WeakSet();
const galeriasActivas = new WeakMap();
export const tratandoAdjuntos = informe => bloquesConAdjuntos(informe).some(b => pendientes.has(b));
export const limiteAdjunto = 2 * 1024 * 1024;

export async function tratarImagen(archivo) {
  const url = URL.createObjectURL(archivo);
  try {
    const imagen = new Image();
    imagen.src = url;
    await imagen.decode();
    const escala = Math.min(1, 1600 / imagen.naturalWidth, 1200 / imagen.naturalHeight);
    const lienzo = document.createElement('canvas');
    lienzo.width = Math.max(1, Math.round(imagen.naturalWidth * escala));
    lienzo.height = Math.max(1, Math.round(imagen.naturalHeight * escala));
    lienzo.getContext('2d').drawImage(imagen, 0, 0, lienzo.width, lienzo.height);
    for (const calidad of [.85,.72,.60]) {
      const resultado = await new Promise(resolve => lienzo.toBlob(resolve, 'image/webp', calidad));
      if (resultado?.size && resultado.size <= limiteAdjunto) return resultado;
    }
    throw Error('La imagen supera el límite de 2 MB tras el tratamiento.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function elemento(tipo, texto) {
  const nodo = document.createElement(tipo);
  if (texto) nodo.textContent = texto;
  return nodo;
}

function boton(texto, accion) {
  const control = elemento('button', texto);
  control.type = 'button';
  control.className = 'outline';
  control.onclick = accion;
  return control;
}

function ampliar(imagen) {
  const dialogo = elemento('dialog');
  dialogo.className = 'visor-adjunto';
  const foto = elemento('img');
  foto.src = imagen.src;
  foto.alt = imagen.pie || 'Imagen del informe';
  dialogo.append(boton('Cerrar imagen', () => dialogo.close()), foto);
  if (imagen.pie) dialogo.append(elemento('p', imagen.pie));
  dialogo.addEventListener('close', () => dialogo.remove(), {once:true});
  document.body.append(dialogo);
  dialogo.showModal();
}

export function editorAdjuntos(bloque, lectura, informeActivo) {
  const zona = elemento('div');
  zona.className = 'imagen-tactica';
  const galeria = elemento('div');
  galeria.className = 'galeria-tactica';
  const estado = elemento('output');
  estado.setAttribute('aria-live', 'polite');
  const imagenes = bloque.imagenes ??= [];

  function pintar(foco) {
    galeria.replaceChildren();
    for (const [indice, imagen] of imagenes.entries()) {
      const figura = elemento('figure');
      if (imagen.src) {
        const miniatura = boton('', () => ampliar(imagen));
        miniatura.className = 'miniatura-adjunto';
        miniatura.setAttribute('aria-label', 'Ampliar imagen ' + (indice + 1));
        const foto = elemento('img');
        foto.src = imagen.src;
        foto.alt = imagen.pie || 'Imagen del informe';
        miniatura.append(foto);
        figura.append(miniatura);
      } else {
        figura.append(elemento('p', 'Imagen no disponible. Vuelve a abrir el informe para reintentar la descarga.'));
      }
      if (lectura) {
        if (imagen.pie) figura.append(elemento('figcaption', imagen.pie));
      } else {
        const etiqueta = elemento('label', 'Pie de imagen (opcional)');
        const pie = elemento('input');
        pie.value = imagen.pie;
        pie.oninput = () => {imagen.pie = pie.value;};
        etiqueta.append(pie);
        const controles = elemento('div');
        controles.className = 'acciones-adjunto';
        const mover = paso => {
          [imagenes[indice], imagenes[indice + paso]] = [imagenes[indice + paso], imagen];
          pintar(indice + paso);
        };
        const subir = boton('Subir', () => mover(-1));
        const bajar = boton('Bajar', () => mover(1));
        subir.disabled = indice === 0;
        bajar.disabled = indice === imagenes.length - 1;
        controles.append(subir, bajar, boton('Quitar imagen', () => {
          imagenes.splice(indice, 1);
          if (imagen.src?.startsWith('blob:')) URL.revokeObjectURL(imagen.src);
          pintar();
          zona.querySelector('input[type=file]').focus();
        }));
        figura.append(etiqueta, controles);
      }
      galeria.append(figura);
      if (indice === foco) figura.querySelector('button:not(:disabled)')?.focus();
    }
  }
  zona.append(galeria);
  pintar();
  galeriasActivas.set(bloque, pintar);
  if (lectura) return zona;

  const carga = elemento('div');
  carga.className = 'carga-adjunto';
  carga.tabIndex = 0;
  const etiqueta = elemento('label', 'Añadir imágenes');
  const entrada = elemento('input');
  entrada.type = 'file';
  entrada.accept = 'image/*';
  entrada.multiple = true;
  entrada.onchange = () => {
    const archivos = Array.from(entrada.files);
    entrada.value = '';
    incorporar(() => archivos);
  };
  etiqueta.append(entrada);
  const pegar = boton('Pegar imagen', () => incorporar(async () => {
    if (!navigator.clipboard?.read) throw Error('Puedes usar Ctrl + V en esta zona o seleccionar un archivo.');
    try {
      const elementos = await navigator.clipboard.read();
      const archivos = [];
      for (const item of elementos) {
        const tipo = item.types.find(tipo => tipo.startsWith('image/'));
        if (tipo) archivos.push(await item.getType(tipo));
      }
      return archivos;
    } catch {
      throw Error('El navegador no ha permitido leer el portapapeles. Usa Ctrl + V o selecciona un archivo.');
    }
  }));
  carga.addEventListener('paste', evento => {
    const archivos = Array.from(evento.clipboardData?.files ?? []);
    if (!archivos.some(archivo => archivo.type.startsWith('image/'))) return;
    evento.preventDefault();
    incorporar(() => archivos);
  });
  carga.addEventListener('dragover', evento => {
    if (evento.dataTransfer.types.includes('Files')) evento.preventDefault();
  });
  carga.addEventListener('drop', evento => {
    evento.preventDefault();
    incorporar(() => Array.from(evento.dataTransfer.files));
  });
  async function incorporar(obtener) {
    if (pendientes.has(bloque)) return;
    pendientes.add(bloque);
    entrada.disabled = pegar.disabled = true;
    estado.textContent = 'Tratando imágenes…';
    try {
      const archivos = (await obtener()).filter(archivo => archivo.type.startsWith('image/'));
      if (!archivos.length) throw Error('No se encontró ninguna imagen.');
      let errores = 0;
      for (const archivo of archivos) {
        try {
          const optimizada = await tratarImagen(archivo);
          if (!informeActivo()) break;
          imagenes.push({id:crypto.randomUUID(),pie:'',archivo:optimizada,src:URL.createObjectURL(optimizada)});
        } catch { errores++; }
      }
      galeriasActivas.get(bloque)?.();
      estado.textContent = errores ? 'No se pudieron procesar ' + errores + ' imágenes. Prueba con PNG o JPEG.' : '';
    } catch (error) {
      estado.textContent = error.message;
    } finally {
      pendientes.delete(bloque);
      entrada.disabled = pegar.disabled = false;
    }
  }
  const filas = elemento('label', 'Imágenes por fila en el PDF');
  const selector = elemento('select');
  selector.add(new Option('Una', '1'));
  selector.add(new Option('Dos', '2'));
  selector.value = bloque.imagenesPorFila === 2 ? '2' : '1';
  selector.onchange = () => {bloque.imagenesPorFila = Number(selector.value);};
  filas.append(selector);
  carga.append(etiqueta, pegar, elemento('small', 'También puedes arrastrar imágenes aquí o usar Ctrl + V.'));
  zona.append(carga, filas, estado);
  return zona;
}
