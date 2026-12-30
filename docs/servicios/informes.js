export function servicioInformes(db) {
  const cabecera='id,equipo_id,jornada,titulo,autor_id,updated_at,version_formato';
  const adjuntos = db.storage.from('adjuntos-informes');
  async function leer(consulta) {
    const {data,error}=await consulta;
    if(error) throw error;
    return data;
  }
  async function listarCarpeta(ruta) {
    const archivos=[];
    for(let offset=0;;offset+=100){
      const lote=await leer(adjuntos.list(ruta,{limit:100,offset,sortBy:{column:'name',order:'asc'}}));
      archivos.push(...lote);
      if(lote.length<100)return archivos;
    }
  }
  async function listarAdjuntos(id) {
    const rutas=[];
    for (const entrada of await listarCarpeta(id)) {
      const prefijo=id+'/'+entrada.name;
      if(entrada.id)rutas.push(prefijo);
      else for(const archivo of await listarCarpeta(prefijo))rutas.push(prefijo+'/'+archivo.name);
    }
    return rutas;
  }
  return {
    subirImagen: (ruta, archivo) => leer(adjuntos.upload(ruta, archivo, {contentType:archivo.type,upsert:false})),
    descargarImagen: ruta => leer(adjuntos.download(ruta)),
    quitarImagenes: rutas => leer(adjuntos.remove(rutas)),
    listar: async () => {
      const lista=[];
      for(let inicio=0;;inicio+=200){
        const filas=await leer(db.from('informes')
          .select(cabecera+',equipos(nombre,ligas(nombre,temporadas(nombre)))')
          .order('updated_at',{ascending:false}).order('id').range(inicio,inicio+199));
        lista.push(...filas);
        if(filas.length<200)return lista;
      }
    },
    abrir: id => leer(db.from('informes').select(cabecera+',contenido').eq('id',id).single()),
    marcarEliminacion: (fila,contenido) => leer(db.from('informes')
      .update({contenido,version_formato:3}).eq('id',fila.id)
      .eq('updated_at',fila.updated_at).select(cabecera).maybeSingle()),
    async completarEliminacion(fila) {
      const rutas=await listarAdjuntos(fila.id);
      for(let inicio=0;inicio<rutas.length;inicio+=100){
        await leer(adjuntos.remove(rutas.slice(inicio,inicio+100)));
      }
      if((await listarAdjuntos(fila.id)).length)throw Error('Quedan adjuntos pendientes de eliminar.');
      return leer(db.from('informes').delete().eq('id',fila.id).eq('version_formato',3)
        .eq('updated_at',fila.updated_at).select('id').maybeSingle());
    },
    guardar: (datos, anterior) => {
      const tabla=db.from('informes');
      const consulta=anterior
        ? tabla.update(datos).eq('id',anterior.id).eq('updated_at',anterior.updated_at)
        : tabla.insert(datos);
      return leer(consulta.select(cabecera).maybeSingle());
    }
  };
}
