import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export interface Insumo {
  id: number;
  codigo: string;
  nombre: string;
  categoria: string;
  stock: number;
  stockMinimo: number;                 // Por debajo de este valor se genera la alerta de reposicion
  proveedor: string;
  precio: number;
}

export interface Proveedor {
  id: number;
  nombre: string;
  ruc: string;
  telefono: string;
  correo: string;
}

// Un lote es una entrada de mercaderia con su fecha de vencimiento (se consume primero el que vence antes: PEPS/FEFO)
export interface Lote {
  insumoId: number;
  lote: string;
  vencimiento: Date | null;
  cantidad: number;
}

export type TipoMovimiento = 'Entrada' | 'Salida' | 'Ajuste';
export type MotivoAjuste = 'Merma' | 'Vencido' | 'Daño' | 'Conteo fisico';

// Una linea del kardex
export interface Movimiento {
  id: number;
  fecha: Date;
  insumoId: number;
  insumo: string;
  tipo: TipoMovimiento;
  detalle: string;                     // Compra a X / Consumo en consulta / Merma...
  cantidad: number;                    // Siempre positiva; el tipo dice si suma o resta
  saldo: number;                       // Stock despues del movimiento
  lote?: string;
  costoUnitario?: number;
  usuario: string;
}

export interface DatosCompra {
  insumoId: number;
  proveedor: string;
  cantidad: number;
  costoUnitario: number;
  lote: string;
  vencimiento: string;                 // yyyy-MM-dd (puede ir vacio)
}

export interface ResultadoInsumo { ok: boolean; mensaje: string; }

// Categorias de insumos (las mantiene el administrador en Catalogos)
export const CATEGORIAS_INICIALES = ['Anestesia', 'Restauración', 'Bioseguridad', 'Cirugía', 'Ortodoncia', 'Endodoncia'];

@Injectable({ providedIn: 'root' })
export class InsumoService {

  private insumos: Insumo[] = [
    { id: 1, codigo: 'INS-001', nombre: 'Anestesia Lidocaína 2%',   categoria: 'Anestesia',    stock: 40, stockMinimo: 15, proveedor: 'DentalPro',  precio: 1.50 },
    { id: 2, codigo: 'INS-002', nombre: 'Resina compuesta A2',      categoria: 'Restauración', stock: 15, stockMinimo: 10, proveedor: '3M Ecuador', precio: 28.00 },
    { id: 3, codigo: 'INS-003', nombre: 'Guantes de nitrilo (caja)', categoria: 'Bioseguridad', stock: 25, stockMinimo: 10, proveedor: 'MedSupply',  precio: 9.50 },
    { id: 4, codigo: 'INS-004', nombre: 'Mascarillas (caja)',       categoria: 'Bioseguridad', stock: 8,  stockMinimo: 12, proveedor: 'MedSupply',  precio: 6.00 },
    { id: 5, codigo: 'INS-005', nombre: 'Hilo de sutura 4-0',       categoria: 'Cirugía',      stock: 50, stockMinimo: 20, proveedor: 'DentalPro',  precio: 2.20 },
    { id: 6, codigo: 'INS-006', nombre: 'Brackets metálicos (kit)', categoria: 'Ortodoncia',   stock: 6,  stockMinimo: 8,  proveedor: 'OrthoMax',   precio: 45.00 }
  ];

  private proveedores: Proveedor[] = [
    { id: 1, nombre: 'DentalPro',  ruc: '0991111111001', telefono: '042111111', correo: 'ventas@dentalpro.com' },
    { id: 2, nombre: '3M Ecuador', ruc: '0992222222001', telefono: '042222222', correo: 'contacto@3m.com.ec' },
    { id: 3, nombre: 'MedSupply',  ruc: '0993333333001', telefono: '042333333', correo: 'pedidos@medsupply.com' },
    { id: 4, nombre: 'OrthoMax',   ruc: '0994444444001', telefono: '042444444', correo: 'info@orthomax.com' }
  ];

  private lotes: Lote[] = this.crearLotesIniciales();
  private movimientos: Movimiento[] = this.crearMovimientosIniciales();

  private siguienteId = 7;
  private siguienteProveedor = 5;
  private siguienteMovimiento = 100;

  // Tablas reactivas (mismo patron del profesor)
  public insumosTabla$ = new BehaviorSubject<Insumo[]>(this.insumos);
  public proveedoresTabla$ = new BehaviorSubject<Proveedor[]>(this.proveedores);
  public movimientosTabla$ = new BehaviorSubject<Movimiento[]>(this.movimientos);

  // ------------------------------------------------------------------ Insumos

  listar(): Insumo[] {                                   // READ
    return [...this.insumos];
  }

  agregar(datos: Omit<Insumo, 'id'>): ResultadoInsumo {  // CREATE
    if (!datos.nombre.trim() || !datos.codigo.trim()) { return { ok: false, mensaje: 'Escribe el código y el nombre.' }; }
    if (this.insumos.some(i => i.codigo === datos.codigo.trim())) { return { ok: false, mensaje: 'Ya existe un insumo con ese código.' }; }
    if (datos.precio < 0 || datos.stockMinimo < 0) { return { ok: false, mensaje: 'Precio y stock mínimo no pueden ser negativos.' }; }

    const nuevo: Insumo = { ...datos, codigo: datos.codigo.trim(), nombre: datos.nombre.trim(), id: this.siguienteId++, stock: 0 };
    this.insumos.push(nuevo);
    this.emitir();
    if (datos.stock > 0) {                               // El saldo inicial entra al kardex como una entrada
      this.entrada(nuevo, datos.stock, 'Saldo inicial', 'SALDO-INICIAL', null, datos.precio, 'Sistema');
    }
    return { ok: true, mensaje: 'Insumo creado.' };
  }

  modificar(insumo: Insumo): ResultadoInsumo {           // UPDATE (el stock solo cambia con movimientos del kardex)
    const i = this.insumos.findIndex(x => x.id === insumo.id);
    if (i === -1) { return { ok: false, mensaje: 'Insumo no encontrado.' }; }
    if (this.insumos.some(x => x.id !== insumo.id && x.codigo === insumo.codigo.trim())) {
      return { ok: false, mensaje: 'Ya existe otro insumo con ese código.' };
    }
    this.insumos[i] = { ...insumo, stock: this.insumos[i].stock };
    this.emitir();
    return { ok: true, mensaje: 'Insumo modificado.' };
  }

  eliminar(id: number): ResultadoInsumo {                // DELETE (si tiene movimientos no se borra)
    if (this.movimientos.some(m => m.insumoId === id && m.detalle !== 'Saldo inicial')) {
      return { ok: false, mensaje: 'El insumo tiene movimientos en el kardex; no se puede eliminar.' };
    }
    this.insumos = this.insumos.filter(x => x.id !== id);
    this.lotes = this.lotes.filter(l => l.insumoId !== id);
    this.emitir();
    return { ok: true, mensaje: 'Insumo eliminado.' };
  }

  // ------------------------------------------------------------- Proveedores

  listarProveedores(): Proveedor[] {
    return [...this.proveedores];
  }

  agregarProveedor(datos: Omit<Proveedor, 'id'>): ResultadoInsumo {
    if (!datos.nombre.trim()) { return { ok: false, mensaje: 'Escribe el nombre del proveedor.' }; }
    if (!/^\d{13}$/.test(datos.ruc.trim())) { return { ok: false, mensaje: 'El RUC debe tener 13 números.' }; }
    if (this.proveedores.some(p => p.ruc === datos.ruc.trim())) { return { ok: false, mensaje: 'Ya existe un proveedor con ese RUC.' }; }
    this.proveedores.push({ ...datos, id: this.siguienteProveedor++, nombre: datos.nombre.trim(), ruc: datos.ruc.trim() });
    this.proveedoresTabla$.next([...this.proveedores]);
    return { ok: true, mensaje: 'Proveedor registrado.' };
  }

  eliminarProveedor(id: number): ResultadoInsumo {
    const p = this.proveedores.find(x => x.id === id);
    if (!p) { return { ok: false, mensaje: 'Proveedor no encontrado.' }; }
    if (this.insumos.some(i => i.proveedor === p.nombre)) { return { ok: false, mensaje: 'Hay insumos asociados a este proveedor.' }; }
    this.proveedores = this.proveedores.filter(x => x.id !== id);
    this.proveedoresTabla$.next([...this.proveedores]);
    return { ok: true, mensaje: 'Proveedor eliminado.' };
  }

  // ------------------------------------------------------ Compras, kardex, ajustes

  registrarCompra(d: DatosCompra, usuario: string): ResultadoInsumo {
    const insumo = this.insumos.find(i => i.id === d.insumoId);
    if (!insumo) { return { ok: false, mensaje: 'Selecciona un insumo.' }; }
    if (!d.proveedor) { return { ok: false, mensaje: 'Selecciona un proveedor.' }; }
    if (!(d.cantidad > 0)) { return { ok: false, mensaje: 'La cantidad debe ser mayor a 0.' }; }
    if (!(d.costoUnitario > 0)) { return { ok: false, mensaje: 'El costo unitario debe ser mayor a 0.' }; }
    if (!d.lote.trim()) { return { ok: false, mensaje: 'Escribe el número de lote.' }; }
    const venc = d.vencimiento ? new Date(d.vencimiento + 'T00:00:00') : null;
    if (venc && venc <= new Date()) { return { ok: false, mensaje: 'No se puede ingresar mercadería ya vencida.' }; }

    this.entrada(insumo, d.cantidad, `Compra a ${d.proveedor}`, d.lote.trim(), venc, d.costoUnitario, usuario);
    return { ok: true, mensaje: `Compra registrada: +${d.cantidad} ${insumo.nombre}.` };
  }

  registrarSalida(insumoId: number, cantidad: number, detalle: string, usuario: string): ResultadoInsumo {
    return this.salida(insumoId, cantidad, 'Salida', detalle.trim() || 'Consumo en consulta', usuario);
  }

  registrarAjuste(insumoId: number, cantidad: number, motivo: MotivoAjuste, usuario: string): ResultadoInsumo {
    return this.salida(insumoId, cantidad, 'Ajuste', motivo, usuario);
  }

  kardexDe(insumoId: number): Movimiento[] {
    return this.movimientos.filter(m => m.insumoId === insumoId);
  }

  // ----------------------------------------------------------------- Alertas

  bajoMinimo(): Insumo[] {
    return this.insumos.filter(i => i.stock <= i.stockMinimo);
  }

  lotesPorVencer(dias = 30): Lote[] {
    const limite = new Date(); limite.setDate(limite.getDate() + dias);
    return this.lotes.filter(l => l.cantidad > 0 && l.vencimiento !== null && l.vencimiento <= limite);
  }

  listarLotes(): Lote[] {
    return [...this.lotes].filter(l => l.cantidad > 0);
  }

  nombreInsumo(id: number): string {
    return this.insumos.find(i => i.id === id)?.nombre ?? '';
  }

  // ----------------------------------------------------------------- Internos

  private entrada(insumo: Insumo, cantidad: number, detalle: string, lote: string,
                  vencimiento: Date | null, costo: number, usuario: string): void {
    insumo.stock += cantidad;
    const existente = this.lotes.find(l => l.insumoId === insumo.id && l.lote === lote);
    if (existente) { existente.cantidad += cantidad; }
    else { this.lotes.push({ insumoId: insumo.id, lote, vencimiento, cantidad }); }
    this.anotar(insumo, 'Entrada', detalle, cantidad, lote, costo, usuario);
    this.emitir();
  }

  private salida(insumoId: number, cantidad: number, tipo: 'Salida' | 'Ajuste', detalle: string, usuario: string): ResultadoInsumo {
    const insumo = this.insumos.find(i => i.id === insumoId);
    if (!insumo) { return { ok: false, mensaje: 'Selecciona un insumo.' }; }
    if (!(cantidad > 0) || !Number.isInteger(cantidad)) { return { ok: false, mensaje: 'La cantidad debe ser un entero mayor a 0.' }; }
    if (cantidad > insumo.stock) { return { ok: false, mensaje: `Stock insuficiente: solo hay ${insumo.stock}.` }; }

    // Se descuenta primero del lote que vence antes (los que no vencen van al final)
    let pendiente = cantidad;
    const usados: string[] = [];
    const ordenados = this.lotes
      .filter(l => l.insumoId === insumoId && l.cantidad > 0)
      .sort((a, b) => (a.vencimiento?.getTime() ?? Infinity) - (b.vencimiento?.getTime() ?? Infinity));
    for (const l of ordenados) {
      if (pendiente === 0) { break; }
      const toma = Math.min(l.cantidad, pendiente);
      l.cantidad -= toma;
      pendiente -= toma;
      usados.push(l.lote);
    }
    insumo.stock -= cantidad;
    this.anotar(insumo, tipo, detalle, cantidad, usados.join(', '), undefined, usuario);
    this.emitir();
    return { ok: true, mensaje: `${tipo} registrada: -${cantidad} ${insumo.nombre}. Saldo: ${insumo.stock}.` };
  }

  private anotar(insumo: Insumo, tipo: TipoMovimiento, detalle: string, cantidad: number,
                 lote: string, costo: number | undefined, usuario: string, fecha = new Date()): void {
    this.movimientos.unshift({
      id: this.siguienteMovimiento++, fecha, insumoId: insumo.id, insumo: insumo.nombre,
      tipo, detalle, cantidad, saldo: insumo.stock, lote, costoUnitario: costo, usuario
    });
  }

  private emitir(): void {
    this.insumosTabla$.next([...this.insumos]);
    this.movimientosTabla$.next([...this.movimientos]);
  }

  private crearLotesIniciales(): Lote[] {
    const en = (dias: number): Date => { const f = new Date(); f.setDate(f.getDate() + dias); return f; };
    return [
      { insumoId: 1, lote: 'L-2026-01', vencimiento: en(20),  cantidad: 15 },   // vence pronto (alerta)
      { insumoId: 1, lote: 'L-2026-07', vencimiento: en(300), cantidad: 25 },
      { insumoId: 2, lote: 'L-3M-221',  vencimiento: en(200), cantidad: 15 },
      { insumoId: 3, lote: 'L-MS-118',  vencimiento: en(500), cantidad: 25 },
      { insumoId: 4, lote: 'L-MS-119',  vencimiento: en(450), cantidad: 8 },
      { insumoId: 5, lote: 'L-DP-310',  vencimiento: en(25),  cantidad: 10 },   // vence pronto (alerta)
      { insumoId: 5, lote: 'L-DP-415',  vencimiento: en(400), cantidad: 40 },
      { insumoId: 6, lote: 'L-OM-009',  vencimiento: null,    cantidad: 6 }
    ];
  }

  private crearMovimientosIniciales(): Movimiento[] {
    const hace = (dias: number): Date => { const f = new Date(); f.setDate(f.getDate() - dias); return f; };
    const base: Movimiento[] = [];
    let id = 1;
    // Una entrada inicial por lote (para que el kardex cuadre con el stock)
    for (const l of this.lotes) {
      const ins = this.insumos.find(i => i.id === l.insumoId)!;
      base.push({ id: id++, fecha: hace(60), insumoId: ins.id, insumo: ins.nombre, tipo: 'Entrada',
        detalle: `Compra a ${ins.proveedor}`, cantidad: l.cantidad, saldo: 0, lote: l.lote, costoUnitario: ins.precio, usuario: 'Carlos Ruiz' });
    }
    // Saldo acumulado por insumo
    const acumulado: Record<number, number> = {};
    for (const m of base) { acumulado[m.insumoId] = (acumulado[m.insumoId] ?? 0) + m.cantidad; m.saldo = acumulado[m.insumoId]; }
    return base.reverse();                                // La mas reciente primero
  }
}
