export function servicioInformes(db) {
  const cabecera='id,equipo_id,jornada,titulo,autor_id,updated_at,version_formato';
  async function leer(consulta) {
    const {data,error}=await consulta;
    if(error) throw error;
    return data;
  }
  return {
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
    guardar: (datos, anterior) => {
      const tabla=db.from('informes');
      const consulta=anterior
        ? tabla.update(datos).eq('id',anterior.id).eq('updated_at',anterior.updated_at)
        : tabla.insert(datos);
      return leer(consulta.select(cabecera).maybeSingle());
    }
  };
}
