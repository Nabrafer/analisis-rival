import { url, clavePublicable } from '../configuracion/supabase.js';
import { servicioDeportivo } from './deporte.js';
import { servicioInformes } from './informes.js?v=18.1';

export function conectar() {
  const cliente = window.supabase.createClient(url, clavePublicable, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false }
  });
  return {
    deporte: servicioDeportivo(cliente),
    informes: servicioInformes(cliente),
    entrar: (email, password) => cliente.auth.signInWithPassword({ email, password }),
    salir: () => cliente.auth.signOut({ scope: 'local' }),
    sesion: () => cliente.auth.getSession(),
    escuchar: fn => cliente.auth.onAuthStateChange(fn),
    usuario: () => cliente.auth.getUser(),
    perfil: id => cliente.from('perfiles').select('nombre,rol,activo').eq('id',id).maybeSingle(),
    catalogo: () => cliente.from('temporadas').select('id').limit(1),
    equiposLiga: (liga, temporada) => cliente.from('ligas')
      .select('temporadas!inner(nombre),equipos(nombre)')
      .eq('nombre', liga).eq('temporadas.nombre', temporada).maybeSingle(),
    imagenes: () => cliente.storage.from('imagenes-privadas').list('jugadores', { limit: 1 })
  };
}
