import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { combineLatest } from 'rxjs';
import { AuthService } from '../../servicios/auth.service';
import { Cita, CitaService } from '../../servicios/cita.service';
import { FacturacionService, Presupuesto } from '../../servicios/facturacion.service';
import { InsumoService, Movimiento } from '../../servicios/insumo.service';

interface Tabla {
  id: string;
  titulo: string;
  columnas: string[];
  filas: (string | number)[][];
}

// Reportes segun el rol: odontologo (su actividad), recepcionista (citas), encargado (consumo de insumos), administrador (todo)
@Component({
  selector: 'app-reportes',
  template: `
  <div class="container py-4">
    <h3 class="mb-1"><i class="bi bi-bar-chart-line"></i> Reportes</h3>
    <p class="text-muted">{{ subtitulo }}</p>

    @for (t of tablas; track t.id) {
      <div class="card shadow-sm mb-4">
        <div class="card-header d-flex justify-content-between align-items-center">
          <span class="fw-bold">{{ t.titulo }}</span>
          <button class="btn btn-sm btn-outline-success" (click)="exportar(t)"><i class="bi bi-download"></i> Exportar CSV</button>
        </div>
        <div class="table-responsive">
          <table class="table table-sm table-striped mb-0">
            <thead><tr>@for (c of t.columnas; track c) { <th>{{ c }}</th> }</tr></thead>
            <tbody>
              @for (f of t.filas; track $index) {
                <tr>@for (v of f; track $index) { <td>{{ v }}</td> }</tr>
              } @empty {
                <tr><td [attr.colspan]="t.columnas.length" class="text-center text-muted">Sin datos.</td></tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    }
  </div>`
})
export class ReportesComponent implements OnInit {
  private auth = inject(AuthService);
  private citasT = inject(CitaService);
  private factT = inject(FacturacionService);
  private insumoT = inject(InsumoService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  tablas: Tabla[] = [];

  get subtitulo(): string {
    switch (this.auth.rol) {
      case 'odontologo': return 'Resumen de tu actividad clínica.';
      case 'recepcionista': return 'Reportes básicos de las citas.';
      case 'inventario': return 'Consumo de insumos y movimientos.';
      default: return 'Indicadores de toda la clínica.';
    }
  }

  ngOnInit(): void {
    combineLatest([this.citasT.citasTabla$, this.factT.presupuestosTabla$, this.insumoT.movimientosTabla$])
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(([citas, presupuestos, movimientos]) => {
        this.tablas = this.armar(citas, presupuestos, movimientos);
        this.cdr.markForCheck();
      });
  }

  // Descarga la tabla como CSV (separador ; y BOM para que Excel respete las tildes)
  exportar(t: Tabla): void {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const csv = [t.columnas, ...t.filas].map(f => f.map(esc).join(';')).join('\r\n');
    const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `reporte-${t.id}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  private armar(citas: Cita[], presupuestos: Presupuesto[], movimientos: Movimiento[]): Tabla[] {
    const rol = this.auth.rol;
    const salida: Tabla[] = [];

    // Citas (todos menos el encargado de inventario). El odontologo solo ve las suyas.
    if (rol !== 'inventario') {
      const mias = rol === 'odontologo' ? citas.filter(c => c.odontologo === this.auth.usuarioActual) : citas;
      salida.push({
        id: 'citas-por-estado', titulo: 'Citas por estado', columnas: ['Estado', 'Cantidad'],
        filas: this.contar(mias.map(c => c.estado))
      });
      if (rol !== 'odontologo') {
        salida.push({
          id: 'citas-por-odontologo', titulo: 'Citas por odontólogo', columnas: ['Odontólogo', 'Cantidad'],
          filas: this.contar(mias.map(c => c.odontologo))
        });
      }
    }

    // Tratamientos mas presupuestados (odontologo y administrador)
    if (rol === 'odontologo' || rol === 'administrador') {
      const items = presupuestos.filter(p => p.estado !== 'Borrador').flatMap(p => p.items.map(i => i.nombre));
      salida.push({
        id: 'tratamientos', titulo: 'Tratamientos más presupuestados', columnas: ['Tratamiento', 'Veces'],
        filas: this.contar(items)
      });
    }

    // Ingresos y saldos (solo administrador)
    if (rol === 'administrador') {
      const pagos = presupuestos.flatMap(p => p.pagos);
      const porMetodo = ['Efectivo', 'Tarjeta', 'Transferencia'].map(m => [
        m, pagos.filter(pg => pg.metodoPago === m).length,
        '$' + pagos.filter(pg => pg.metodoPago === m).reduce((s, pg) => s + pg.monto, 0).toFixed(2)
      ]);
      salida.push({ id: 'ingresos', titulo: 'Ingresos por método de pago', columnas: ['Método', 'N.º de pagos', 'Total'], filas: porMetodo });
      salida.push({
        id: 'saldos', titulo: 'Saldos pendientes por paciente', columnas: ['Paciente', 'Total', 'Saldo pendiente', 'Estado'],
        filas: presupuestos
          .filter(p => p.estado === 'Aprobado' || p.estado === 'En Curso')
          .map(p => [p.pacienteNombre, '$' + p.total.toFixed(2), '$' + p.saldoPendiente.toFixed(2), p.estado])
      });
    }

    // Consumo de insumos (encargado y administrador)
    if (rol === 'inventario' || rol === 'administrador') {
      const salidas = movimientos.filter(m => m.tipo === 'Salida');
      const porInsumo = new Map<string, number>();
      for (const m of salidas) { porInsumo.set(m.insumo, (porInsumo.get(m.insumo) ?? 0) + m.cantidad); }
      salida.push({
        id: 'consumo-insumos', titulo: 'Consumo de insumos (salidas)', columnas: ['Insumo', 'Unidades consumidas'],
        filas: [...porInsumo.entries()].sort((a, b) => b[1] - a[1]).map(([n, c]) => [n, c])
      });
      const ajustes = movimientos.filter(m => m.tipo === 'Ajuste');
      salida.push({
        id: 'mermas', titulo: 'Mermas y vencidos', columnas: ['Insumo', 'Motivo', 'Cantidad'],
        filas: ajustes.map(m => [m.insumo, m.detalle, m.cantidad])
      });
    }
    return salida;
  }

  // Cuenta repeticiones y ordena de mayor a menor
  private contar(valores: string[]): (string | number)[][] {
    const mapa = new Map<string, number>();
    for (const v of valores) { mapa.set(v, (mapa.get(v) ?? 0) + 1); }
    return [...mapa.entries()].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n]);
  }
}
