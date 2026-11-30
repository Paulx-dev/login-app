import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../servicios/auth.service';
import { DatosPaciente, HistoriaService, Paciente } from '../../servicios/historia.service';

// Modulo IV - Pacientes (recepcion): registro de pacientes y acceso al portal. Aqui NO se ve informacion clinica.
@Component({
  selector: 'app-pacientes',
  imports: [FormsModule, DatePipe],
  template: `
  <div class="container py-4">
    <h3 class="mb-3"><i class="bi bi-people"></i> Pacientes</h3>

    <div class="card shadow-sm mb-4">
      <div class="card-header fw-bold">Registrar paciente</div>
      <div class="card-body row g-2">
        <div class="col-md-3"><input class="form-control" placeholder="Nombre completo" [(ngModel)]="nuevo.nombre"></div>
        <div class="col-md-2"><input class="form-control" placeholder="Cédula (10 dígitos)" [(ngModel)]="nuevo.cedula"></div>
        <div class="col-md-2"><input type="date" class="form-control" [(ngModel)]="nuevo.fechaNacimiento"></div>
        <div class="col-md-2"><input class="form-control" placeholder="Teléfono" [(ngModel)]="nuevo.telefono"></div>
        <div class="col-md-3"><input class="form-control" placeholder="Correo" [(ngModel)]="nuevo.correo"></div>
        <div class="col-12 d-flex align-items-center gap-3">
          <div class="form-check">
            <input class="form-check-input" type="checkbox" id="acceso" [(ngModel)]="crearAcceso">
            <label class="form-check-label" for="acceso">Crear acceso al portal (usuario = cédula, clave temporal 1234)</label>
          </div>
          <button class="btn btn-success ms-auto" (click)="registrar()">Registrar</button>
        </div>
      </div>
    </div>

    @if (mensaje) { <div class="alert py-2" [class.alert-success]="ok" [class.alert-danger]="!ok">{{ mensaje }}</div> }

    <input class="form-control mb-2" placeholder="Buscar por nombre o cédula..." [(ngModel)]="filtro">

    <table class="table table-striped bg-white shadow-sm align-middle">
      <thead class="table-success">
        <tr><th>Nombre</th><th>Cédula</th><th>Edad</th><th>Teléfono</th><th>Correo</th><th>Apertura</th><th></th></tr>
      </thead>
      <tbody>
        @for (p of filtrados; track p.id) {
          <tr>
            <td>{{ p.nombre }}</td><td>{{ p.cedula }}</td><td>{{ edad(p) }}</td>
            @if (editando === p.id) {
              <td><input class="form-control form-control-sm" [(ngModel)]="telefono"></td>
              <td><input class="form-control form-control-sm" [(ngModel)]="correo"></td>
            } @else {
              <td>{{ p.telefono }}</td><td>{{ p.correo }}</td>
            }
            <td>{{ p.fechaApertura | date:'dd/MM/yyyy' }}</td>
            <td class="text-end">
              @if (editando === p.id) {
                <button class="btn btn-sm btn-success me-1" (click)="guardar(p)">Guardar</button>
                <button class="btn btn-sm btn-outline-secondary" (click)="editando = null">Cancelar</button>
              } @else {
                <button class="btn btn-sm btn-outline-primary" (click)="editar(p)">Editar contacto</button>
              }
            </td>
          </tr>
        } @empty {
          <tr><td colspan="7" class="text-center text-muted">No hay pacientes.</td></tr>
        }
      </tbody>
    </table>
  </div>`
})
export class PacientesComponent {
  private historia = inject(HistoriaService);
  private auth = inject(AuthService);
  private cdr = inject(ChangeDetectorRef);

  pacientes: Paciente[] = this.historia.listarPacientes();
  nuevo: DatosPaciente = this.vacio();
  crearAcceso = true;
  filtro = '';
  editando: number | null = null;
  telefono = '';
  correo = '';
  mensaje = '';
  ok = true;

  get filtrados(): Paciente[] {
    const f = this.filtro.trim().toLowerCase();
    return f ? this.pacientes.filter(p => p.nombre.toLowerCase().includes(f) || p.cedula.includes(f)) : this.pacientes;
  }

  edad(p: Paciente): number {
    return this.historia.edad(p.fechaNacimiento);
  }

  registrar(): void {
    const r = this.historia.abrirFicha(this.nuevo);
    if (!r.ok) { return this.avisar(r.ok, r.mensaje); }
    let texto = r.mensaje;
    if (this.crearAcceso && r.paciente) {
      const acceso = this.auth.crearUsuario({ usuario: r.paciente.cedula, nombre: r.paciente.nombre, clave: '1234', rol: 'paciente' });
      texto += acceso.ok ? ' Acceso al portal creado.' : ` (No se creó el acceso: ${acceso.mensaje})`;
    }
    this.nuevo = this.vacio();
    this.pacientes = this.historia.listarPacientes();
    this.avisar(true, texto);
  }

  editar(p: Paciente): void {
    this.editando = p.id;
    this.telefono = p.telefono;
    this.correo = p.correo;
  }

  guardar(p: Paciente): void {
    const r = this.historia.actualizarContacto(p.id, this.telefono, this.correo);
    if (r.ok) { this.editando = null; this.pacientes = this.historia.listarPacientes(); }
    this.avisar(r.ok, r.mensaje);
  }

  private avisar(ok: boolean, mensaje: string): void {
    this.ok = ok; this.mensaje = mensaje; this.cdr.markForCheck();
  }

  private vacio(): DatosPaciente {
    return { cedula: '', nombre: '', fechaNacimiento: '', telefono: '', correo: '' };
  }
}
