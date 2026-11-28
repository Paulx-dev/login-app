import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Tratamiento, Resultado } from './tratamiento.service';

// Interfaz que define como se registra un pago
export interface Pago {
  id: number;
  monto: number;
  fecha: Date;
  metodoPago: 'Efectivo' | 'Tarjeta' | 'Transferencia'; // Solo permite estos metodos
}

// Tipo que define los estados posibles de un presupuesto
export type EstadoPresupuesto = 'Borrador' | 'Aprobado' | 'En Curso' | 'Pagado';

// Interfaz que define la estructura de un presupuesto completo
export interface Presupuesto {
  id: number;
  pacienteNombre: string;
  items: Tratamiento[];
  subtotal: number;
  descuento: number;
  total: number;
  estado: EstadoPresupuesto;
  pagos: Pago[];
  saldoPendiente: number;
}

@Injectable({ providedIn: 'root' })
export class FacturacionService {
  
  private siguientePresupuestoId = 3; // Generador de id para presupuestos
  private siguientePagoId = 2; // Generador de id para pagos

  // Datos de presupuestos iniciales
  private presupuestos: Presupuesto[] = [
    {
      id: 1,
      pacienteNombre: 'Maria Perez',
      items: [
        { id: 1, nombre: 'Limpieza dental', descripcion: '', precio: 30 },
        { id: 2, nombre: 'Obturacion con resina', descripcion: '', precio: 45 }
      ],
      subtotal: 75, descuento: 0, total: 75, estado: 'Aprobado', pagos: [], saldoPendiente: 75
    },
    {
      id: 2,
      pacienteNombre: 'Juan Mora',
      items: [{ id: 3, nombre: 'Endodoncia', descripcion: '', precio: 120 }],
      subtotal: 120, descuento: 20, total: 100, estado: 'En Curso',
      pagos: [{ id: 1, monto: 40, fecha: new Date(), metodoPago: 'Efectivo' }],
      saldoPendiente: 60
    }
  ];

  public presupuestosTabla$ = new BehaviorSubject<Presupuesto[]>(this.presupuestos); // Observable para reactividad de la tabla

  // Emite los cambios a los componentes suscritos
  private emitir(): void {
    this.presupuestosTabla$.next([...this.presupuestos]);
  }

  // Retorna la lista de presupuestos
  listarPresupuestos(): Presupuesto[] {
    return [...this.presupuestos];
  }

  // Crea un presupuesto vacio en estado Borrador
  crearPresupuesto(pacienteNombre: string): Presupuesto {
    const nuevo: Presupuesto = {
      id: this.siguientePresupuestoId++,
      pacienteNombre, items: [], subtotal: 0, descuento: 0, total: 0, estado: 'Borrador', pagos: [], saldoPendiente: 0
    };
    this.presupuestos.push(nuevo); // Agrega a la lista
    this.emitir(); // Notifica a la tabla
    return nuevo;
  }

  // Agrega un tratamiento al presupuesto
  agregarItemAPresupuesto(presupuestoId: number, item: Tratamiento): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    if (!p) { return { ok: false, mensaje: 'Presupuesto no encontrado.' }; }
    if (p.estado !== 'Borrador') { return { ok: false, mensaje: 'Solo se editan presupuestos en Borrador.' }; }

    p.items.push({ ...item }); // Agrega el tratamiento
    this.recalcular(p); // Actualiza los totales
    this.emitir();
    return { ok: true, mensaje: 'Tratamiento agregado.' };
  }

  // Quita un tratamiento del presupuesto
  quitarItemDePresupuesto(presupuestoId: number, itemId: number): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    if (!p) { return { ok: false, mensaje: 'Presupuesto no encontrado.' }; }
    if (p.estado !== 'Borrador') { return { ok: false, mensaje: 'Solo se editan presupuestos en Borrador.' }; }

    p.items = p.items.filter(i => i.id !== itemId); // Filtra y quita el item
    this.recalcular(p);
    this.emitir();
    return { ok: true, mensaje: 'Tratamiento quitado.' };
  }

  // Aplica un descuento al presupuesto
  aplicarDescuento(presupuestoId: number, descuento: number): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    if (!p) { return { ok: false, mensaje: 'Presupuesto no encontrado.' }; }
    if (descuento < 0 || descuento > p.subtotal) { return { ok: false, mensaje: 'Descuento invalido.' }; } // Validacion

    p.descuento = descuento;
    this.recalcular(p);
    this.emitir();
    return { ok: true, mensaje: 'Descuento aplicado.' };
  }

  // Cambia el estado de Borrador a Aprobado
  aprobarPresupuesto(presupuestoId: number): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    if (!p) { return { ok: false, mensaje: 'Presupuesto no encontrado.' }; }
    if (p.items.length === 0) { return { ok: false, mensaje: 'No puedes aprobar un presupuesto vacio.' }; }

    p.estado = 'Aprobado'; // Cambia el estado para que pase a facturacion
    this.emitir();
    return { ok: true, mensaje: 'Presupuesto aprobado.' };
  }

  // Elimina un presupuesto (solo si esta en borrador)
  eliminarPresupuesto(presupuestoId: number): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    if (!p) { return { ok: false, mensaje: 'Presupuesto no encontrado.' }; }
    if (p.estado !== 'Borrador') { return { ok: false, mensaje: 'Solo se pueden eliminar presupuestos en Borrador.' }; }

    this.presupuestos = this.presupuestos.filter(x => x.id !== presupuestoId); // Lo saca de la lista
    this.emitir();
    return { ok: true, mensaje: 'Presupuesto eliminado.' };
  }

  // Registra un pago o abono
  registrarPago(presupuestoId: number, monto: number, metodoPago: Pago['metodoPago']): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    if (!p) { return { ok: false, mensaje: 'Presupuesto no encontrado.' }; }
    if (p.estado === 'Borrador') { return { ok: false, mensaje: 'Debes aprobar el presupuesto antes de cobrar.' }; }
    if (monto <= 0) { return { ok: false, mensaje: 'El monto debe ser mayor a 0.' }; }
    if (monto > p.saldoPendiente) { return { ok: false, mensaje: 'El monto supera el saldo pendiente.' }; }

    p.pagos.push({ id: this.siguientePagoId++, monto, fecha: new Date(), metodoPago }); // Guarda el pago
    p.saldoPendiente -= monto; // Resta el saldo
    p.estado = p.saldoPendiente === 0 ? 'Pagado' : 'En Curso'; // Actualiza el estado segun el saldo

    this.emitir();
    return { ok: true, mensaje: `Pago de $${monto} registrado. Saldo: $${p.saldoPendiente}` };
  }

  // Funcion matematica para recalcular todos los valores del presupuesto
  private recalcular(p: Presupuesto): void {
    p.subtotal = p.items.reduce((s, i) => s + i.precio, 0); // Suma items
    p.total = p.subtotal - p.descuento; // Resta descuento
    const pagado = p.pagos.reduce((s, pg) => s + pg.monto, 0); // Suma pagos
    p.saldoPendiente = p.total - pagado; // Calcula deuda
  }
}