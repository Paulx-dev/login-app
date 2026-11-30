import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService, Usuario } from '../../servicios/auth.service';
import { ETIQUETA_ROL, Rol } from '../../modulos.config';

// Modulo IX - Usuarios y roles (solo administrador)
@Component({
  selector: 'app-usuarios',
  imports: [FormsModule],
  template: `
  <div class="container py-4">
    <h3 class="mb-3"><i class="bi bi-person-gear"></i> Usuarios y roles</h3>

    <div class="card shadow-sm mb-4">
      <div class="card-header fw-bold">Nuevo usuario</div>
      <div class="card-body row g-2">
        <div class="col-md-3"><input class="form-control" placeholder="Nombre completo" [(ngModel)]="nuevo.nombre"></div>
        <div class="col-md-2"><input class="form-control" placeholder="Usuario" [(ngModel)]="nuevo.usuario"></div>
        <div class="col-md-2"><input type="password" class="form-control" placeholder="Clave" [(ngModel)]="nuevo.clave"></div>
        <div class="col-md-3">
          <select class="form-select" [(ngModel)]="nuevo.rol">
            @for (r of roles; track r) { <option [value]="r">{{ etiqueta(r) }}</option> }
          </select>
        </div>
        <div class="col-md-2"><button class="btn btn-success w-100" (click)="crear()">Crear</button></div>
      </div>
    </div>

    @if (mensaje) { <div class="alert alert-info py-2">{{ mensaje }}</div> }

    <table class="table table-striped bg-white shadow-sm align-middle">
      <thead class="table-success"><tr><th>Usuario</th><th>Nombre</th><th>Rol</th><th>Estado</th><th></th></tr></thead>
      <tbody>
        @for (u of usuarios; track u.usuario) {
          <tr>
            <td>{{ u.usuario }}</td><td>{{ u.nombre }}</td>
            <td>
              <select class="form-select form-select-sm w-auto" [ngModel]="u.rol" (ngModelChange)="cambiarRol(u, $event)">
                @for (r of roles; track r) { <option [value]="r">{{ etiqueta(r) }}</option> }
              </select>
            </td>
            <td><span class="badge" [class.bg-success]="u.activo" [class.bg-secondary]="!u.activo">{{ u.activo ? 'Activo' : 'Inactivo' }}</span></td>
            <td class="text-end">
              <button class="btn btn-sm btn-outline-secondary me-1" (click)="restablecer(u)">Restablecer clave</button>
              <button class="btn btn-sm" [class.btn-outline-danger]="u.activo" [class.btn-outline-success]="!u.activo" (click)="alternar(u)">
                {{ u.activo ? 'Desactivar' : 'Activar' }}
              </button>
            </td>
          </tr>
        }
      </tbody>
    </table>
  </div>`
})
export class UsuariosComponent implements OnInit {
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  roles: Rol[] = ['paciente', 'odontologo', 'recepcionista', 'inventario', 'administrador'];
  usuarios: Usuario[] = [];
  nuevo: { usuario: string; nombre: string; clave: string; rol: Rol } = { usuario: '', nombre: '', clave: '', rol: 'recepcionista' };
  mensaje = '';

  ngOnInit(): void {
    this.auth.usuariosTabla$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(d => { this.usuarios = d; this.cdr.markForCheck(); });
  }

  etiqueta(r: Rol): string { return ETIQUETA_ROL[r]; }

  crear(): void {
    const r = this.auth.crearUsuario(this.nuevo);
    this.mensaje = r.mensaje;
    if (r.ok) { this.nuevo = { usuario: '', nombre: '', clave: '', rol: 'recepcionista' }; }
  }

  cambiarRol(u: Usuario, rol: Rol): void {
    const r = this.auth.cambiarRol(u.usuario, rol);
    this.mensaje = r.mensaje;
    if (!r.ok) { this.auth.usuariosTabla$.next(this.auth.listarUsuarios()); }   // vuelve a mostrar el rol real
  }

  alternar(u: Usuario): void {
    this.mensaje = this.auth.alternarActivo(u.usuario).mensaje;
  }

  restablecer(u: Usuario): void {
    if (confirm(`¿Restablecer la clave de "${u.usuario}"?`)) { this.mensaje = this.auth.restablecerClave(u.usuario).mensaje; }
  }
}
