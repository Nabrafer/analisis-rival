import { crearCampograma } from './modelo.js';

export async function cargarInforme() {
  const incorporados = document.getElementById('datos-ficticios');
  const origen = incorporados ? JSON.parse(incorporados.textContent) : await leerJson();
  const plantilla = origen.plantilla.map(([dorsal, nombre, posicion, pie]) => ({dorsal, nombre, posicion, pie}));
  const prevista = crearCampograma({nombre:"Posible alineación", jugadores:plantilla.slice(0,11)});
  const tactica = origen.tactica.filter(fase => fase.grupo !== 'Propuesta de partido');
  const anterior = origen.tactica.find(fase => fase.grupo === 'Propuesta de partido');
  const propuesta = origen.propuesta ?? tactica.map(({grupo,bloques}) => ({
    grupo, bloques: bloques.map(({titulo}) => ({titulo,comentarios:'',imagen:''}))
  }));
  return {...origen, tactica, propuesta, planGeneral: anterior?.bloques ?? [],
    plantilla, prevista, partidos: origen.partidos.map(partido => ({
    ...partido,
    campos: partido.campos.map(campo => crearCampograma({
      ...campo,
      jugadores: campo.dorsales.map(dorsal => plantilla.find(jugador => jugador.dorsal === dorsal))
    }))
  }))};
}

async function leerJson() {
  const respuesta = await fetch('./datos.json');
  if (!respuesta.ok) throw new Error('No se pudieron cargar los datos ficticios.');
  return respuesta.json();
}
