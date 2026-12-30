const defensa = [[7,50],[26,84],[23,62],[23,38],[26,16]];
const sistemas = {
  '4-3-3': [...defensa,[43,50],[55,72],[55,28],[76,85],[87,50],[76,15]],
  '4-4-2': [...defensa,[54,84],[49,62],[49,38],[54,16],[82,63],[82,37]],
  '4-2-3-1': [...defensa,[44,65],[44,35],[67,82],[64,50],[67,18],[87,50]],
  '3-5-2': [[7,50],[25,74],[23,50],[25,26],[52,88],[48,68],[44,50],[48,32],[52,12],[82,65],[82,35]]
};

export const formaciones = Object.keys(sistemas);

export function crearId() {
  return globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2);
}

export function crearCampograma({id = crearId(), nombre, sistema = '4-3-3', direccion = 'derecha', comentarios = '', jugadores = []}) {
  return {id,nombre,sistema,direccion,comentarios,puestos:sistemas[sistema].map(([x,y], indice) => ({
    x,y,jugador:jugadores[indice] ? {...jugadores[indice]} : null
  }))};
}

export function cambiarSistema(campo, sistema) {
  campo.sistema = sistema;
  campo.puestos.forEach((puesto, i) => ajustarPosicion(puesto, ...sistemas[sistema][i]));
}

export function restablecerPuesto(campo, i) {
  ajustarPosicion(campo.puestos[i], ...sistemas[campo.sistema][i]);
}

export function ajustarPosicion(puesto, x, y) {
  puesto.x = Math.min(93, Math.max(7, x));
  puesto.y = Math.min(88, Math.max(12, y));
}

// El borrador de ejemplo anterior solo identificaba a sus jugadores por dorsal.
export const identidad = jugador => jugador?.id ?? jugador?.dorsal;

export function asignarJugador(campo, indice, jugador) {
  if (jugador) {
    const previo = campo.puestos.findIndex(puesto => puesto.jugador && identidad(puesto.jugador) === identidad(jugador));
    if (previo >= 0 && previo !== indice) campo.puestos[previo].jugador = campo.puestos[indice].jugador;
  }
  campo.puestos[indice].jugador = jugador ? {...jugador} : null;
}

export function duplicarCampo(campo) {
  return {...structuredClone(campo), id:crearId(), nombre:campo.nombre + ' (copia)'};
}

export function copiarAlineacion(destino, origen) {
  destino.sistema = origen.sistema;
  destino.direccion = origen.direccion;
  destino.puestos = structuredClone(origen.puestos);
}
