import { conectar } from './servicios/autenticacion.js';

const el = id => document.getElementById(id);
let api, revision = 0;
function mensaje(texto, error = false, repetir = false) {
  el('aviso').textContent = texto;
  el('aviso').classList.toggle('error', error);
  el('reintentar').hidden = !repetir;
}
function limpiar() {
  el('panel').hidden = true;
  el('saludo').textContent = 'Tu sesión';
  for (const id of ['auth','perfil','rol','datos','imagenes']) el(id).textContent = 'Pendiente';
  el('clave').value = '';
}
function desconectado() {
  revision++;
  limpiar();
  el('login').hidden = false;
  mensaje('');
}
async function comprobar() {
  const actual = ++revision;
  limpiar();
  el('login').hidden = true;
  mensaje('Verificando tu cuenta…');
  try {
    const sesion = await api.sesion();
    if (actual !== revision) return;
    if (sesion.error) throw sesion.error;
    if (!sesion.data.session) return desconectado();
    if (!new URLSearchParams(location.search).has('diagnostico')) {
      location.replace('./index.html?v=2');
      return;
    }
    el('panel').hidden = false;
    const { data: {user}, error } = await api.usuario();
    if (actual !== revision) return;
    if (error || !user) throw error;
    el('auth').textContent = 'Verificada';
    const respuesta = await api.perfil(user.id);
    if (actual !== revision) return;
    if (respuesta.error) throw respuesta.error;
    const perfil = respuesta.data;
    if (!perfil?.activo || !['usuario','administrador'].includes(perfil.rol)) {
      el('perfil').textContent = perfil ? 'Sin acceso' : 'Sin asignar';
      for (const id of ['rol','datos','imagenes']) el(id).textContent = '—';
      return mensaje('Necesitas un perfil activo. Contacta con el administrador.', true, true);
    }
    el('perfil').textContent = 'Activo';
    el('saludo').textContent = 'Hola, ' + perfil.nombre;
    el('rol').textContent = perfil.rol === 'administrador' ? 'Administrador' : 'Usuario';
    mensaje('Consultando el catálogo y las imágenes…');
    const resultados = await Promise.allSettled([api.catalogo(),api.imagenes()]);
    if (actual !== revision) return;
    const correctos = resultados.map((r,i) => {
      const ok = r.status === 'fulfilled' && !r.value.error && Array.isArray(r.value.data);
      el(i ? 'imagenes' : 'datos').textContent = ok
        ? (r.value.data.length ? 'Consulta correcta' : 'Sin resultados') : 'Error de consulta';
      return ok;
    });
    const fallo = correctos.includes(false);
    mensaje(fallo ? 'Alguna consulta falló. Revisa la conexión y los permisos.' :
      'Consultas completadas. Esta prueba solo lee datos.', fallo, fallo);
  } catch {
    if (actual === revision) mensaje('No se pudo verificar la sesión o el perfil. Comprueba tu conexión.', true, true);
  }
}
el('login').onsubmit = async evento => {
  evento.preventDefault();
  el('entrar').disabled = true;
  mensaje('Iniciando sesión…');
  try {
    const {error} = await api.entrar(el('correo').value.trim(), el('clave').value);
    if (error) {
      mensaje(error.code === 'invalid_credentials' ? 'Revisa el correo y la contraseña.' :
        'No se pudo iniciar sesión. Revisa la conexión o inténtalo más tarde.', true);
    } else await comprobar();
  } catch {
    mensaje('No se pudo contactar con Supabase.', true);
  } finally {
    el('clave').value = '';
    el('entrar').disabled = false;
  }
};
el('salir').onclick = async () => {
  el('salir').disabled = true;
  try {
    const {error} = await api.salir();
    if (error) throw error;
    desconectado();
    el('login').reset();
    mensaje('Sesión cerrada en este navegador.');
  } catch {
    mensaje('No se pudo cerrar la sesión. Vuelve a intentarlo.', true);
  } finally { el('salir').disabled = false; }
};
el('reintentar').onclick = () => api ? comprobar() : location.reload();
window.addEventListener('DOMContentLoaded', () => {
  try {
    api = conectar();
    api.escuchar(evento => {
      if (evento === 'SIGNED_OUT') desconectado();
    });
    window.addEventListener('pageshow', evento => { if (evento.persisted) comprobar(); });
    comprobar();
  } catch {
    mensaje('No se pudo iniciar el cliente de Supabase.', true, true);
  }
});
