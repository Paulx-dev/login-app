import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, DestroyRef, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { AuthService } from '../../servicios/auth.service';
import { FacturacionService, Pago, Presupuesto } from '../../servicios/facturacion.service';
import { DialogoPagoComponent } from './dialogo-pago/dialogo-pago.component';

@Component({
  selector: 'app-facturacion',
  imports: [CurrencyPipe, DatePipe, MatButtonModule, MatDialogModule],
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
  abierto: number | null = null;   // Presupuesto con el detalle de pagos desplegado
  mensaje = '';

  // Saber si es paciente
  get esPaciente(): boolean {
    return this.auth.rol === 'paciente';
  }

  // Saber si puede cobrar
  get puedeCobrar(): boolean {
    return this.auth.rol === 'administrador' || this.auth.rol === 'recepcionista';
  }

  // Solo el administrador puede anular comprobantes
  get esAdministrador(): boolean {
    return this.auth.rol === 'administrador';
  }

  // Se cobra solo lo que el paciente ya aprobo (no se muestran borradores, enviados ni rechazados)
  private visibles(data: Presupuesto[]): Presupuesto[] {
    const propios = this.esPaciente ? data.filter(p => p.pacienteNombre === this.auth.usuarioActual) : data;
    return propios.filter(p => p.estado === 'Aprobado' || p.estado === 'En Curso' || p.estado === 'Pagado');
  }

  ngOnInit(): void {
    this.facturaT.presupuestosTabla$
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(data => {
        this.presupuestos = this.visibles(data);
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
        
        this.presupuestos = this.visibles(this.facturaT.listarPresupuestos());
        this.calcularResumenes();

        // Fuerza a la pantalla a actualizarse en el mismo instante
        this.cdr.detectChanges();
      }
    });
  }

  // Despliega u oculta los pagos y comprobantes de un presupuesto
  alternar(p: Presupuesto): void {
    this.abierto = this.abierto === p.id ? null : p.id;
  }

  // Descarga el comprobante electronico (XML simulado)
  descargar(p: Presupuesto, pg: Pago): void {
    const xml = this.facturaT.xmlComprobante(p, pg);
    const url = URL.createObjectURL(new Blob([xml], { type: 'application/xml' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `comprobante-${pg.comprobante!.numero}.xml`;
    a.click();
    URL.revokeObjectURL(url);
  }

  anular(p: Presupuesto, pg: Pago): void {
    if (!confirm(`¿Anular el comprobante ${pg.comprobante!.numero}? El valor volverá al saldo pendiente.`)) { return; }
    this.mensaje = this.facturaT.anularComprobante(p.id, pg.id).mensaje;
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