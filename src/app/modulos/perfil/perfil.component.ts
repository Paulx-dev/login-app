import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../servicios/auth.service';
import { HistoriaService, Paciente } from '../../servicios/historia.service';

// Mi perfil: todos los roles cambian su clave; el paciente ademas actualiza sus datos de contacto
@Component({
  selector: 'app-perfil',
  imports: [FormsModule],
  template: `
  <div class="container py-4" style="max-width: 760px;">
    <h3 class="mb-3"><i class="bi bi-person-circle"></i> Mi perfil</h3>

    <div class="card shadow-sm mb-4">
      <div class="card-header fw-bold">Datos de la cuenta</div>
      <div class="card-body">
        <p class="mb-1"><strong>Nombre:</strong> {{ auth.usuarioActual }}</p>
        <p class="mb-1"><strong>Usuario:</strong> {{ auth.usuarioLogin }}</p>
        <p class="mb-0"><strong>Rol:</strong> {{ auth.etiquetaRol }}</p>
      </div>
    </div>

    @if (ficha) {
      <div class="card shadow-sm mb-4">
        <div class="card-header fw-bold">Datos de contacto</div>
        <div class="card-body row g-2">
          <div class="col-md-6"><label class="form-label mb-0">Cédula</label><input class="form-control" [value]="ficha.cedula" disabled></div>
          <div class="col-md-6"><label class="form-label mb-0">Fecha de nacimiento</label><input class="form-control" [value]="ficha.fechaNacimiento" disabled></div>
          <div class="col-md-6"><label class="form-label mb-0">Teléfono</label><input class="form-control" [(ngModel)]="telefono"></div>
          <div class="col-md-6"><label class="form-label mb-0">Correo</label><input class="form-control" [(ngModel)]="correo"></div>
          <div class="col-12">
            <button class="btn btn-success" (click)="guardarContacto()">Guardar datos</button>
            @if (msgContacto) { <span class="ms-3">{{ msgContacto }}</span> }
          </div>
        </div>
      </div>
    }

    <div class="card shadow-sm">
      <div class="card-header fw-bold">Cambiar clave</div>
      <div class="card-body row g-2">
        <div class="col-md-4"><input type="password" class="form-control" placeholder="Clave actual" [(ngModel)]="actual"></div>
        <div class="col-md-4"><input type="password" class="form-control" placeholder="Clave nueva" [(ngModel)]="nueva"></div>
        <div class="col-md-4"><input type="password" class="form-control" placeholder="Repetir clave nueva" [(ngModel)]="confirmar"></div>
        <div class="col-12">
          <button class="btn btn-success" (click)="cambiarClave()">Cambiar clave</button>
          @if (msgClave) { <span class="ms-3">{{ msgClave }}</span> }
        </div>
      </div>
    </div>
  </div>`
})
export class PerfilComponent {
  public auth = inject(AuthService);
  private historia = inject(HistoriaService);
  private cdr = inject(ChangeDetectorRef);

  ficha: Paciente | undefined = this.auth.rol === 'paciente' ? this.historia.pacientePorNombre(this.auth.usuarioActual) : undefined;
  telefono = this.ficha?.telefono ?? '';
  correo = this.ficha?.correo ?? '';
  actual = ''; nueva = ''; confirmar = '';
  msgContacto = ''; msgClave = '';

  guardarContacto(): void {
    if (!this.ficha) { return; }
    this.msgContacto = this.historia.actualizarContacto(this.ficha.id, this.telefono, this.correo).mensaje;
    this.cdr.markForCheck();
  }

  cambiarClave(): void {
    const r = this.auth.cambiarClave(this.actual, this.nueva, this.confirmar);
    this.msgClave = r.mensaje;
    if (r.ok) { this.actual = this.nueva = this.confirmar = ''; }
    this.cdr.markForCheck();
  }
}
