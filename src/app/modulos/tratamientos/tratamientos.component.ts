import { Component, inject, OnInit, DestroyRef } from '@angular/core';
import { CurrencyPipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TratamientoService, Tratamiento } from '../../servicios/tratamiento.service';
import { FacturacionService, Presupuesto } from '../../servicios/facturacion.service';
import { HistoriaService, Paciente, Atencion } from '../../servicios/historia.service';
import { AuthService } from '../../servicios/auth.service';

@Component({
  selector: 'app-tratamientos',
  imports: [CurrencyPipe, FormsModule],
  templateUrl: './tratamientos.component.html',
  styleUrl: './tratamientos.component.css',
})
export class TratamientosComponent implements OnInit {
  // Inyeccion de servicios
  private tratT = inject(TratamientoService);
  private factT = inject(FacturacionService);
  private historiaT = inject(HistoriaService);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);

  // Variables de estado
  tratamientos: Tratamiento[] = []; 
  presupuestos: Presupuesto[] = [];
  pacientes: Paciente[] = []; 
  presupuestoSeleccionado: Presupuesto | null = null; 
  nuevoPaciente = ''; 
  ultimaAtencion: Atencion | null = null; 
  descripcion: { [id: number]: string } = {}; 

  // El paciente es quien aprueba o rechaza el presupuesto enviado
  get esPaciente(): boolean {
    return this.auth.rol === 'paciente';
  }

  // Getter para saber si el usuario puede editar
  get puedeEditar(): boolean {
    return this.auth.rol === 'odontologo' || this.auth.rol === 'administrador';
  }

  // Al iniciar la pantalla
  ngOnInit(): void {
    //Escucha cambios en el catalogo
    this.tratT.tratamientosTabla$.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(data => this.tratamientos = data);

    //Escucha cambios en los presupuestos
    this.factT.presupuestosTabla$.pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(data => {
        // El paciente solo ve los suyos y no ve los borradores (aun no se los han enviado)
        this.presupuestos = this.auth.rol === 'paciente'
          ? data.filter(p => p.pacienteNombre === this.auth.usuarioActual && p.estado !== 'Borrador')
          : data;
        // Mantiene actualizado el presupuesto que esta seleccionado en pantalla
        if (this.presupuestoSeleccionado) {
          this.presupuestoSeleccionado = this.presupuestos.find(p => p.id === this.presupuestoSeleccionado!.id) || null;
        }
      });

    //Carga la lista de pacientes
    this.pacientes = this.historiaT.listarPacientes();
  }

  // Crea un presupuesto nuevo
  crearPresupuesto() {
    if (!this.nuevoPaciente.trim()) return; // Si no hay paciente no hace nada
    
    // Busca al paciente para obtener su historia clinica
    const pacienteReal = this.pacientes.find(p => p.nombre === this.nuevoPaciente);
    if (pacienteReal) {
      const atenciones = this.historiaT.atencionesDe(pacienteReal.id);
      this.ultimaAtencion = atenciones.length > 0 ? atenciones[0] : null; // Guarda la ultima atencion
    }
    
    // Le pide al servicio crear el presupuesto
    const nuevo = this.factT.crearPresupuesto(this.nuevoPaciente);
    this.presupuestoSeleccionado = nuevo; // Lo selecciona
    this.nuevoPaciente = ''; // Limpia el dropdown
  }

  // Cuando el usuario hace clic en un presupuesto de la lista
  seleccionarPresupuesto(p: Presupuesto) {
    this.presupuestoSeleccionado = p;
    this.descripcion = {}; // Limpia las cajas de texto
    
    // Busca la recomendacion medica del paciente
    const pacienteReal = this.pacientes.find(pac => pac.nombre === p.pacienteNombre);
    if (pacienteReal) {
      const atenciones = this.historiaT.atencionesDe(pacienteReal.id);
      this.ultimaAtencion = atenciones.length > 0 ? atenciones[0] : null;
    } else {
      this.ultimaAtencion = null;
    }
  }

  // Agrega un tratamiento al presupuesto seleccionado
  agregar(t: Tratamiento) {
    if (!this.presupuestoSeleccionado) return;
    
    const notaEscrita = this.descripcion[t.id] || ''; // Obtiene la nota de la caja de texto

    // Clona el tratamiento y le agrega la nota
    const nuevoItem: Tratamiento = {
      ...t,
      nota: notaEscrita
    };

    // Le envia el item al servicio
    this.factT.agregarItemAPresupuesto(this.presupuestoSeleccionado.id, nuevoItem);
    this.descripcion[t.id] = ''; // Limpia la caja de texto
  }

  // Aplica el descuento
  aplicarDescuento(monto: number) {
    if (!this.presupuestoSeleccionado) return;
    const descuento = isNaN(monto) ? 0 : monto; // Si no es numero, lo vuelve 0
    const res = this.factT.aplicarDescuento(this.presupuestoSeleccionado.id, descuento);
    if (!res.ok) {
      alert(res.mensaje); // Solo alerta si el descuento es mayor al total
    }
  }

  // El odontologo envia el presupuesto al paciente para que lo apruebe
  enviar() {
    if (!this.presupuestoSeleccionado) return;
    const res = this.factT.enviarPresupuesto(this.presupuestoSeleccionado.id);
    if (!res.ok) { alert(res.mensaje); }
  }

  // El paciente aprueba o rechaza el presupuesto
  responder(aprobar: boolean) {
    if (!this.presupuestoSeleccionado) return;
    const pregunta = aprobar ? '¿Aprobar este presupuesto?' : '¿Rechazar este presupuesto?';
    if (!confirm(pregunta)) return;
    const res = this.factT.responderPresupuesto(this.presupuestoSeleccionado.id, aprobar);
    if (!res.ok) { alert(res.mensaje); }
  }

  // Elimina el presupuesto
  eliminar() {
    if (!this.presupuestoSeleccionado) return;
    // Pide confirmacion al usuario
    if (confirm(`¿Estas seguro de eliminar el presupuesto de ${this.presupuestoSeleccionado.pacienteNombre}?`)) {
      const res = this.factT.eliminarPresupuesto(this.presupuestoSeleccionado.id);
      if (res.ok) {
        this.presupuestoSeleccionado = null; // Limpia la pantalla
      } else {
        alert(res.mensaje);
      }
    }
  }
}