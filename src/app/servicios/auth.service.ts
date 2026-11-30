import { Injectable } from '@angular/core';                       // Permite marcar la clase como "servicio"
import { BehaviorSubject } from 'rxjs';                           // Para que la tabla de usuarios se actualice sola
import { ETIQUETA_ROL, MODULOS, Rol } from '../modulos.config';   // Roles y módulos permitidos por rol

export interface Usuario {                                        // Forma de cada usuario
  usuario: string;                                                // Nombre de usuario para entrar
  clave: string;                                                  // Clave
  nombre: string;                                                 // Nombre real (se muestra en pantalla)
  rol: Rol;                                                       // Rol que decide qué vista ve
  activo: boolean;                                                // Un usuario inactivo no puede iniciar sesión
}

export interface ResultadoAuth { ok: boolean; mensaje: string; }  // Respuesta de las operaciones de usuarios

@Injectable({ providedIn: 'root' })                               // 'root' = UNA sola copia compartida en toda la app
export class AuthService {

  // Datos quemados: un usuario de prueba por cada rol
  private usuarios: Usuario[] = [
    { usuario: 'paciente', clave: '1234', nombre: 'Ana Pérez', rol: 'paciente', activo: true },
    { usuario: 'odontologo', clave: '1234', nombre: 'Dr. Luis Mora', rol: 'odontologo', activo: true },
    { usuario: 'recepcion', clave: '1234', nombre: 'María Vera', rol: 'recepcionista', activo: true },
    { usuario: 'inventario', clave: '1234', nombre: 'Carlos Ruiz', rol: 'inventario', activo: true },
    { usuario: 'admin', clave: '1234', nombre: 'Administrador', rol: 'administrador', activo: true },
    { usuario: 'mjuan', clave: '1234', nombre: 'Juan Mora', rol: 'paciente', activo: false }  // ejemplo de usuario inactivo
  ];

  public usuariosTabla$ = new BehaviorSubject<Usuario[]>(this.usuarios); // Tabla de usuarios (módulo Usuarios y roles)

  public logueado = false;                                        // Indica si hay una sesión iniciada
  public usuarioActual = '';                                      // Nombre de quien inició sesión (lo usa app.html)
  public usuarioLogin = '';                                       // Nombre de usuario (login) de quien inició sesión
  public rol: Rol | null = null;                                  // Rol de quien inició sesión

  constructor() {
    const sesionGuardada = localStorage.getItem('sesionDentalCare');
    if (sesionGuardada) {
      const data = JSON.parse(sesionGuardada);
      this.logueado = data.logueado;
      this.usuarioActual = data.usuarioActual;
      this.usuarioLogin = data.usuarioLogin ?? '';
      this.rol = data.rol;
    }
  }

  get etiquetaRol(): string {                                     // Texto del rol para mostrar en la cabecera
    return this.rol ? ETIQUETA_ROL[this.rol] : '';
  }

  validar(usuario: string, clave: string): boolean {
    const u = this.usuarios.find(x => x.usuario === usuario && x.clave === clave && x.activo);
    if (!u) { return false; }

    this.logueado = true;
    this.usuarioActual = u.nombre;
    this.usuarioLogin = u.usuario;
    this.rol = u.rol;

    this.guardarSesion();                                         // Guarda sesion
    return true;
  }

  private guardarSesion(): void {
    localStorage.setItem('sesionDentalCare', JSON.stringify({
      logueado: this.logueado,
      usuarioActual: this.usuarioActual,
      usuarioLogin: this.usuarioLogin,
      rol: this.rol
    }));
  }

  registrar(nombre: string, usuario: string, clave: string): boolean { // Registro público: siempre crea un paciente
    if (this.usuarios.some(x => x.usuario === usuario)) { return false; } // Ese usuario ya existe
    this.usuarios.push({ usuario, clave, nombre, rol: 'paciente', activo: true });
    this.emitir();
    return true;
  }

  // ------------------------------------------------------- Usuarios y roles (administrador)

  listarUsuarios(): Usuario[] {
    return [...this.usuarios];
  }

  crearUsuario(datos: { usuario: string; nombre: string; clave: string; rol: Rol }): ResultadoAuth {
    const usuario = datos.usuario.trim();
    if (!usuario || !datos.nombre.trim()) { return { ok: false, mensaje: 'Completa el usuario y el nombre.' }; }
    if (datos.clave.length < 4) { return { ok: false, mensaje: 'La clave debe tener al menos 4 caracteres.' }; }
    if (this.usuarios.some(x => x.usuario === usuario)) { return { ok: false, mensaje: 'Ese usuario ya existe.' }; }
    this.usuarios.push({ usuario, clave: datos.clave, nombre: datos.nombre.trim(), rol: datos.rol, activo: true });
    this.emitir();
    return { ok: true, mensaje: 'Usuario creado.' };
  }

  cambiarRol(usuario: string, rol: Rol): ResultadoAuth {
    const u = this.usuarios.find(x => x.usuario === usuario);
    if (!u) { return { ok: false, mensaje: 'Usuario no encontrado.' }; }
    if (u.usuario === this.usuarioLogin) { return { ok: false, mensaje: 'No puedes cambiar tu propio rol.' }; }
    u.rol = rol;
    this.emitir();
    return { ok: true, mensaje: 'Rol actualizado.' };
  }

  alternarActivo(usuario: string): ResultadoAuth {
    const u = this.usuarios.find(x => x.usuario === usuario);
    if (!u) { return { ok: false, mensaje: 'Usuario no encontrado.' }; }
    if (u.usuario === this.usuarioLogin) { return { ok: false, mensaje: 'No puedes desactivar tu propia cuenta.' }; }
    u.activo = !u.activo;
    this.emitir();
    return { ok: true, mensaje: u.activo ? 'Usuario activado.' : 'Usuario desactivado.' };
  }

  restablecerClave(usuario: string): ResultadoAuth {              // La administración deja una clave temporal
    const u = this.usuarios.find(x => x.usuario === usuario);
    if (!u) { return { ok: false, mensaje: 'Usuario no encontrado.' }; }
    u.clave = '1234';
    return { ok: true, mensaje: `Clave de "${usuario}" restablecida a 1234.` };
  }

  cambiarClave(actual: string, nueva: string, confirmar: string): ResultadoAuth { // Perfil: cambiar la propia clave
    const u = this.usuarios.find(x => x.usuario === this.usuarioLogin);
    if (!u) { return { ok: false, mensaje: 'No hay sesión iniciada.' }; }
    if (u.clave !== actual) { return { ok: false, mensaje: 'La clave actual no es correcta.' }; }
    if (nueva.length < 4) { return { ok: false, mensaje: 'La clave nueva debe tener al menos 4 caracteres.' }; }
    if (nueva !== confirmar) { return { ok: false, mensaje: 'Las claves nuevas no coinciden.' }; }
    u.clave = nueva;
    return { ok: true, mensaje: 'Clave actualizada.' };
  }

  puedeAcceder(ruta: string): boolean {                           // ¿El rol actual puede entrar a esta ruta?
    if (!this.logueado || !this.rol) { return false; }
    if (ruta === '/inicio') { return true; }                      // Todos los roles ven su inicio
    const modulo = MODULOS.find(m => m.ruta === ruta);            // Busca el módulo de esa ruta
    return !!modulo && !!modulo.porRol[this.rol];                 // Permitido si el rol aparece en el módulo
  }

  cerrarSesion(): void {                                          // Se ejecuta al presionar "Cerrar Sesión"
    this.logueado = false;
    this.usuarioActual = '';
    this.usuarioLogin = '';
    this.rol = null;

    localStorage.removeItem('sesionDentalCare');                 // cierra sesion
  }

  private emitir(): void {
    this.usuariosTabla$.next([...this.usuarios]);
  }
}
