import { CurrencyPipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { AuthService } from '../../servicios/auth.service';
import { FacturacionService, Presupuesto } from '../../servicios/facturacion.service';
import { DialogoPagoComponent } from './dialogo-pago/dialogo-pago.component';

@Component({
  selector: 'app-facturacion',
  imports: [CurrencyPipe, MatButtonModule, MatDialogModule],
  templateUrl: './facturacion.component.html',
  styleUrl: './facturacion.component.css',
})
export class FacturacionComponent implements OnInit {
  private auth = inject(AuthService);
  private facturaT = inject(FacturacionService);
  private dialog = inject(MatDialog);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  presupuestos: Presupuesto[] = [];
  cobradoHoy = 0;
  porCobrar = 0;
  facturasEmitidas = 0;

  // Saber si es paciente
  get esPaciente(): boolean {
    return this.auth.rol === 'paciente';
  }

  // Saber si puede cobrar
  get puedeCobrar(): boolean {
    return this.auth.rol === 'administrador' || this.auth.rol === 'recepcionista';
  }

  ngOnInit(): void {
    this.facturaT.presupuestosTabla$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(data => {
        // Filtra presupuestos si es paciente
        let visibles = this.esPaciente
          ? data.filter(p => p.pacienteNombre === this.auth.usuarioActual)
          : data;
        // Muestra solo los aprobados o pagados, no muestra borradores
        this.presupuestos = visibles.filter(p => p.estado !== 'Borrador');
        this.calcularResumenes();
      });
  }

  // Calcula los numeros de las tarjetas de arriba
  private calcularResumenes(): void {
    this.facturasEmitidas = this.presupuestos.length;
    // Suma todo el dinero cobrado
    this.cobradoHoy = this.presupuestos.reduce(
      (suma, p) => suma + p.pagos.reduce((s, pago) => s + pago.monto, 0), 0
    );
    // Suma todo el saldo pendiente
    this.porCobrar = this.presupuestos
      .filter(p => p.estado !== 'Pagado')
      .reduce((suma, p) => suma + p.saldoPendiente, 0);
  }

  // Abre el modal para registrar el pago
  registrarPago(presupuesto: Presupuesto): void {
    this.dialog.open(DialogoPagoComponent, {
      width: '420px',
      data: { presupuesto } // Le pasa el presupuesto al modal
    }).afterClosed().subscribe((res?: any) => {
      if (res) {
        // Si el modal devolvio datos, se registra el pago
        this.facturaT.registrarPago(presupuesto.id, res.monto, res.metodo);
        
        // Se actualiza la lista local inmediatamente
        let nuevaLista = this.facturaT.listarPresupuestos();
        if (this.esPaciente) {
          nuevaLista = nuevaLista.filter(p => p.pacienteNombre === this.auth.usuarioActual);
        }
        
        this.presupuestos = nuevaLista.filter(p => p.estado !== 'Borrador');
        this.calcularResumenes();
        
        // Fuerza a la pantalla a actualizarse en el mismo instante
        this.cdr.detectChanges(); 
      }
    });
  }

  // Color del badge segun el estado
  claseEstado(estado: Presupuesto['estado']): string {
    switch (estado) {
      case 'Pagado': return 'bg-success';
      case 'Aprobado': return 'bg-primary';
      case 'En Curso': return 'bg-warning text-dark';
      case 'Borrador': return 'bg-secondary';
      default: return 'bg-light';
    }
  }
}