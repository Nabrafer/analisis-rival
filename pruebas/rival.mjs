import assert from 'node:assert/strict';
import {nuevoInforme} from '../docs/rival.js';
import {asignarJugador,duplicarCampo} from '../docs/modelo.js';

const fase={grupo:'Ataque',bloques:[{titulo:'Inicio',comentarios:'Ejemplo',imagen:'demo'}]};
const esquema={tactica:[fase],propuesta:[fase],planGeneral:fase.bloques};
const filas=['uno','dos','tres','cuatro'].map((id,i)=>({
  dorsal:i<2?null:7,posicion_principal:'SC',
  jugadores:{id,nombre:id,nombre_deportivo:'Alias '+id,foto_path:null}
}));
const crear=()=>nuevoInforme(esquema,{nombre:'2026/27'},{nombre:'Liga'},{id:'a',nombre:'Equipo'},'Analista',filas);
const a=crear(), campo=a.partidos[0].campos[0];
assert.equal(a.plantilla.length,4);
assert(!JSON.stringify(a).includes('Ejemplo'));
assert(!JSON.stringify(a).includes('demo'));
a.plantilla.forEach((j,i)=>asignarJugador(campo,i,j));
assert.equal(campo.puestos.filter(p=>p.jugador).length,4);
const copia=duplicarCampo(campo);
asignarJugador(campo,1,a.plantilla[0]);
assert.equal(campo.puestos[0].jugador.id,a.plantilla[1].id);
assert.equal(copia.puestos[0].jugador.id,a.plantilla[0].id);
assert(a.prevista.puestos.every(p=>!p.jugador));
assert(crear().partidos[0].campos[0].puestos.every(p=>!p.jugador));
