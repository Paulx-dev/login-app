import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTableDataSource, MatTableModule } from '@angular/material/table';
import { AuthService } from '../../servicios/auth.service';
import { DatosCompra, Insumo, InsumoService, Lote, MotivoAjuste, Movimiento, Proveedor } from '../../servicios/insumo.service';
import { DialogoInsumoComponent } from './dialogo-insumo/dialogo-insumo.component';

type Vista = 'insumos' | 'proveedores' | 'compras' | 'kardex' | 'consumo';

@Component({
  imports: [CurrencyPipe, DatePipe, FormsModule, MatTableModule, MatFormFieldModule, MatInputModule, MatButtonModule, MatDialogModule],
  selector: 'app-inventario',
  styleUrl: './inventario.component.css',
  templateUrl: './inventario.component.html',
})
export class InventarioComponent implements OnInit {
  private servicio = inject(InsumoService);
  private dialog = inject(MatDialog);
  private auth = inject(AuthService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);              // La app no usa zone.js: avisamos cuando cambian los datos

  columnas = ['codigo', 'nombre', 'categoria', 'stock', 'stockMinimo', 'proveedor', 'precio', 'acciones'];
  dataSource = new MatTableDataSource<Insumo>([]);

  vista: Vista = 'insumos';
  insumos: Insumo[] = [];
  proveedores: Proveedor[] = [];
  movimientos: Movimiento[] = [];
  lotes: Lote[] = [];
  mensaje = '';
  mensajeOk = true;

  // Formularios
  nuevoProveedor = { nombre: '', ruc: '', telefono: '', correo: '' };
  compra: DatosCompra = this.compraVacia();
  consumo = { insumoId: 0, cantidad: 1, detalle: '' };
  ajuste: { insumoId: number; cantidad: number; motivo: MotivoAjuste } = { insumoId: 0, cantidad: 1, motivo: 'Merma' };
  filtroKardex = 0;                                       // 0 = todos los insumos

  // El odontologo solo consulta el stock (RF Consulta de stock); el encargado y el administrador operan
  get puedeEditar(): boolean {
    return this.auth.rol !== 'odontologo';
  }

  get esAdministrador(): boolean {
    return this.auth.rol === 'administrador';
  }

  get bajoMinimo(): Insumo[] {
    return this.insumos.filter(i => i.stock <= i.stockMinimo);
  }

  get porVencer(): Lote[] {
    return this.servicio.lotesPorVencer(30);
  }

  get movimientosFiltrados(): Movimiento[] {
    return this.filtroKardex ? this.movimientos.filter(m => m.insumoId === +this.filtroKardex) : this.movimientos;
  }

  ngOnInit(): void {
    this.servicio.insumosTabla$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(data => {
      this.insumos = data;
      this.dataSource.data = data;
      this.lotes = this.servicio.listarLotes();
      this.cdr.markForCheck();
    });
    this.servicio.proveedoresTabla$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(d => { this.proveedores = d; this.cdr.markForCheck(); });
    this.servicio.movimientosTabla$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(d => { this.movimientos = d; this.cdr.markForCheck(); });
  }

  cambiarVista(v: Vista): void {
    this.vista = v;
    this.mensaje = '';
  }

  nombreInsumo(id: number): string {
    return this.servicio.nombreInsumo(id);
  }

  estaBajo(i: Insumo): boolean {
    return i.stock <= i.stockMinimo;
  }

  filtrar(texto: string): void {
    this.dataSource.filter = texto.trim().toLowerCase();
  }

  // ---------------------------------------------------------------- Insumos

  nuevo(): void {
    this.dialog.open(DialogoInsumoComponent, { width: '420px', data: null })
      .afterClosed().subscribe((res?: Insumo) => {
        if (res) { this.avisar(this.servicio.agregar(res)); }
      });
  }

  modificar(insumo: Insumo): void {
    this.dialog.open(DialogoInsumoComponent, { width: '420px', data: insumo })
      .afterClosed().subscribe((res?: Insumo) => {
        if (res) { this.avisar(this.servicio.modificar(res)); }
      });
  }

  eliminar(insumo: Insumo): void {
    if (confirm(`¿Eliminar "${insumo.nombre}"?`)) {
      this.avisar(this.servicio.eliminar(insumo.id));
    }
  }

  // ------------------------------------------------------------ Proveedores

  guardarProveedor(): void {
    const r = this.servicio.agregarProveedor(this.nuevoProveedor);
    if (r.ok) { this.nuevoProveedor = { nombre: '', ruc: '', telefono: '', correo: '' }; }
    this.avisar(r);
  }

  eliminarProveedor(p: Proveedor): void {
    if (confirm(`¿Eliminar al proveedor "${p.nombre}"?`)) { this.avisar(this.servicio.eliminarProveedor(p.id)); }
  }

  // ---------------------------------------------------------------- Compras

  guardarCompra(): void {
    const r = this.servicio.registrarCompra({ ...this.compra, insumoId: +this.compra.insumoId }, this.auth.usuarioActual);
    if (r.ok) { this.compra = this.compraVacia(); }
    this.avisar(r);
  }

  alElegirInsumo(): void {                                // Sugiere el proveedor habitual del insumo
    const i = this.insumos.find(x => x.id === +this.compra.insumoId);
    if (i) { this.compra.proveedor = i.proveedor; this.compra.costoUnitario = i.precio; }
  }

  // ------------------------------------------------------ Consumo y ajustes

  guardarConsumo(): void {
    const r = this.servicio.registrarSalida(+this.consumo.insumoId, +this.consumo.cantidad, this.consumo.detalle, this.auth.usuarioActual);
    if (r.ok) { this.consumo = { insumoId: 0, cantidad: 1, detalle: '' }; }
    this.avisar(r);
  }

  guardarAjuste(): void {
    const r = this.servicio.registrarAjuste(+this.ajuste.insumoId, +this.ajuste.cantidad, this.ajuste.motivo, this.auth.usuarioActual);
    if (r.ok) { this.ajuste = { insumoId: 0, cantidad: 1, motivo: 'Merma' }; }
    this.avisar(r);
  }

  // ---------------------------------------------------------------- Interno

  private avisar(r: { ok: boolean; mensaje: string }): void {
    this.mensaje = r.mensaje;
    this.mensajeOk = r.ok;
    this.cdr.markForCheck();
  }

  private compraVacia(): DatosCompra {
    return { insumoId: 0, proveedor: '', cantidad: 1, costoUnitario: 0, lote: '', vencimiento: '' };
  }
}
