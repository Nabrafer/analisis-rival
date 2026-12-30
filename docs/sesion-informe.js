import { conectar } from './servicios/autenticacion.js?v=18.1';
import { iniciarCatalogo } from './catalogo.js';

const informe = document.querySelector('#informe');
const salir = document.querySelector('#salir');
const espera = document.querySelector('#espera');
let api, cuenta, rolActual, revision = 0;

function volver(diagnostico = false) {
  revision++;
  informe.hidden = true;
  location.replace('./acceso.html?v=2' + (diagnostico ? '&diagnostico' : ''));
}

async function verificar() {
  const turno = ++revision;
  try {
    const sesion = await api.sesion();
    if (turno !== revision) return;
    if (!sesion.data.session) return volver();
    const { data: { user }, error } = await api.usuario();
    if (turno !== revision) return;
    if (error || !user) return volver(true);
    if (cuenta && cuenta !== user.id) return location.reload();
    const { data: perfil, error: fallo } = await api.perfil(user.id);
    if (turno !== revision) return;
    if (fallo || !perfil?.activo || !['usuario','administrador'].includes(perfil.rol)) return volver(true);
    const primeraCarga = !cuenta;
    cuenta = user.id;
    const rol = perfil.rol === 'administrador' ? 'Administrador' : 'Usuario';
    document.querySelector('#cuenta').textContent = perfil.nombre + ' · ' + rol;
    espera.hidden = true;
    informe.hidden = false;
    rolActual = perfil.rol;
    if (primeraCarga) {
      iniciarCatalogo(api.deporte, () => rolActual);
      (await import('./app.js?v=18.1')).iniciar(api,perfil.nombre,()=>({id:cuenta,rol:rolActual}));
    }
  } catch {
    if (turno !== revision) return;
    informe.hidden = true;
    espera.hidden = false;
    espera.textContent = 'No se pudo abrir el informe. Comprueba tu conexión y recarga la página.';
  }
}

salir.onclick = async () => {
  salir.disabled = true;
  try {
    const {error} = await api.salir();
    if (error) throw error;
    volver();
  } catch {
    salir.disabled = false;
    espera.hidden = false;
    espera.textContent = 'No se pudo cerrar la sesión. Inténtalo de nuevo.';
  }
};

window.addEventListener('DOMContentLoaded', () => {
  api = conectar();
  api.escuchar((evento, sesion) => {
    if (evento === 'SIGNED_OUT') volver();
    if (cuenta && sesion && cuenta !== sesion.user.id) location.reload();
  });
  window.addEventListener('pageshow', e => { if (e.persisted) verificar(); });
  window.addEventListener('pagehide', () => {
    document.querySelector('#catalogo').close();
    document.querySelector('#gestor-informes').close();
    informe.hidden = true;
  });
  verificar();
});
