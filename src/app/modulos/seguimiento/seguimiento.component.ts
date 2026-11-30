import { DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../servicios/auth.service';
import { CitaService } from '../../servicios/cita.service';
import { DIAS_INACTIVO, ItemSeguimiento, ResultadoContacto, SeguimientoService } from '../../servicios/seguimiento.service';

// Seguimiento de pacientes con controles pendientes o inactivos (recepcion y odontologo)
@Component({
  selector: 'app-seguimiento',
  imports: [FormsModule, DatePipe],
  template: `
  <div class="container py-4">
    <h3 class="mb-1"><i class="bi bi-clipboard-check"></i> Seguimiento de pacientes</h3>
    <p class="text-muted">Pacientes sin cita futura con un control pendiente, o sin atención hace {{ dias }} días o más.</p>

    @if (mensaje) { <div class="alert alert-info py-2">{{ mensaje }}</div> }

    <table class="table table-striped bg-white shadow-sm align-middle">
      <thead class="table-success">
        <tr><th>Paciente</th><th>Motivo</th><th>Detalle</th><th>Última atención</th><th>Último contacto</th><th></th></tr>
      </thead>
      <tbody>
        @for (i of items; track i.paciente.id) {
          <tr>
            <td>{{ i.paciente.nombre }}<br><small class="text-muted">{{ i.paciente.telefono }}</small></td>
            <td><span class="badge" [class.bg-warning]="i.motivo === 'Control pendiente'" [class.text-dark]="i.motivo === 'Control pendiente'" [class.bg-secondary]="i.motivo !== 'Control pendiente'">{{ i.motivo }}</span></td>
            <td>{{ i.detalle }}</td>
            <td>{{ i.ultimaAtencion | date:'dd/MM/yyyy' }}</td>
            <td>
              @if (i.ultimoContacto) { {{ i.ultimoContacto.fecha | date:'dd/MM/yyyy' }} · {{ i.ultimoContacto.resultado }} }
              @else { <span class="text-muted">Sin contacto</span> }
            </td>
            <td class="text-end">
              @if (puedeRegistrar) {
                <button class="btn btn-sm btn-outline-success" (click)="abrir(i)">Registrar contacto</button>
              }
            </td>
          </tr>
          @if (abierto === i.paciente.id) {
            <tr><td colspan="6" class="bg-light">
              <div class="row g-2">
                <div class="col-md-3">
                  <select class="form-select" [(ngModel)]="resultado">
                    <option>Contactado</option><option>Sin respuesta</option><option>Cita agendada</option>
                  </select>
                </div>
                <div class="col-md-7"><input class="form-control" placeholder="Nota del contacto" [(ngModel)]="nota"></div>
                <div class="col-md-2"><button class="btn btn-success w-100" (click)="guardar(i)">Guardar</button></div>
              </div>
            </td></tr>
          }
        } @empty {
          <tr><td colspan="6" class="text-center text-muted py-4">No hay pacientes con seguimiento pendiente.</td></tr>
        }
      </tbody>
    </table>
  </div>`
})
export class SeguimientoComponent implements OnInit {
  private servicio = inject(SeguimientoService);
  private citas = inject(CitaService);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  dias = DIAS_INACTIVO;
  items: ItemSeguimiento[] = [];
  abierto: number | null = null;
  resultado: ResultadoContacto = 'Contactado';
  nota = '';
  mensaje = '';

  // El odontologo solo consulta; recepcion registra los contactos
  get puedeRegistrar(): boolean {
    return this.auth.rol === 'recepcionista' || this.auth.rol === 'administrador';
  }

  ngOnInit(): void {
    this.servicio.contactosTabla$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.recargar());
    this.citas.citasTabla$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.recargar());
  }

  abrir(i: ItemSeguimiento): void {
    this.abierto = this.abierto === i.paciente.id ? null : i.paciente.id;
    this.resultado = 'Contactado';
    this.nota = '';
  }

  guardar(i: ItemSeguimiento): void {
    const r = this.servicio.registrarContacto(i.paciente.id, this.resultado, this.nota, this.auth.usuarioActual);
    this.mensaje = r.mensaje;
    if (r.ok) { this.abierto = null; }
  }

  private recargar(): void {
    this.items = this.servicio.pendientes();
    this.cdr.markForCheck();
  }
}
