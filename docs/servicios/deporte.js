// El cliente usa la sesión activa. Supabase aplica las políticas de cada tabla.
export function servicioDeportivo(db) {
  async function resultado(consulta) {
    const { data, error } = await consulta;
    if (error) throw error;
    return data;
  }
  const persona = 'id,nombre,nombre_deportivo,anio_nacimiento,lugar_nacimiento,secundarias,pie_dominante,posicion_especifica,foto_path';
  async function paginas(consulta) {
    const filas = [];
    for (;;) {
      const lote = await resultado(consulta().order('id').range(filas.length,filas.length+499));
      filas.push(...lote);
      if (lote.length < 500) return filas;
    }
  }
  return {
    inventario: () => paginas(()=>db.from('jugadores').select(persona+',plantillas(id,temporada_id,equipo_id,dorsal,posicion_principal,procedencia)')),
    notas: id => resultado(db.from('observaciones_jugadores').select('id,contenido,editado_en,autor_id')
      .eq('jugador_id',id).order('editado_en',{ascending:false})),
    anotar: (jugador_id,contenido) => resultado(db.from('observaciones_jugadores').insert({jugador_id,contenido}).select('id').single()),
    historial: id => resultado(db.from('plantillas').select('dorsal,posicion_principal,equipos(nombre),temporadas(nombre)').eq('jugador_id',id)),
    leer: () => resultado(db.from('temporadas').select(
      'id,nombre,fecha_inicio,fecha_fin,ligas(id,nombre,logo_path,equipos(id,nombre,estadio,superficie,largo,ancho,escudo_path))'
    ).order('nombre', { ascending: false })),
    plantilla: equipo => resultado(db.from('plantillas')
      .select('id,dorsal,posicion_principal,procedencia,jugadores('+persona+')')
      .eq('equipo_id', equipo).order('dorsal')),
    // Si otro administrador ya cambió la inscripción, la operación no afecta a ninguna fila.
    modificarInscripcion({id, jugador, temporada, equipo}, cambios) {
      const tabla = db.from('plantillas');
      const consulta = cambios === null ? tabla.delete() : tabla.update(cambios);
      return resultado(consulta.eq('id',id).eq('jugador_id',jugador)
        .eq('temporada_id',temporada).eq('equipo_id',equipo).select('id').single());
    },
    imagen: ruta => resultado(db.storage.from('imagenes-privadas').download(ruta)),
    async subirFoto(id, foto) {
      const extension = foto.type === 'image/webp' ? 'webp' : 'jpg';
      const ruta = 'jugadores/' + id + '/' + crypto.randomUUID() + '.' + extension;
      await resultado(db.storage.from('imagenes-privadas').upload(ruta, foto, {upsert:false,contentType:foto.type}));
      return ruta;
    },
    async guardarEscudo(id, archivo, tabla='equipos') {
      const ruta = tabla+'/' + id + '/' + crypto.randomUUID() + '.png';
      await resultado(db.storage.from('imagenes-privadas').upload(ruta, archivo, {upsert:false,contentType:'image/png'}));
      await resultado(db.from(tabla).update({[tabla==='ligas'?'logo_path':'escudo_path']:ruta}).eq('id',id).select('id').single());
    },
    buscar: nombre => resultado(db.from('jugadores')
      .select(persona+',plantillas(temporada_id,equipos(nombre))')
      .ilike('nombre','%' + nombre.replace(/[%_]/g,' ') + '%').order('nombre').limit(30)),
    guardar(tabla, id, datos) {
      const consulta = id ? db.from(tabla).update(datos).eq('id', id) : db.from(tabla).insert(datos);
      return resultado(consulta.select('id').single());
    },
    eliminar: (tabla, id) => resultado(db.from(tabla).delete().eq('id', id).select('id').single())
  };
}
