import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Tratamiento, Resultado } from './tratamiento.service';

// Comprobante electronico del SRI (SIMULADO con datos quemados; en el sistema real lo autoriza el SRI)
export interface Comprobante {
  numero: string;            // 001-001-000000001 (establecimiento-punto de emision-secuencial)
  claveAcceso: string;       // 49 digitos
  fechaAutorizacion: Date;
  estado: 'Autorizado' | 'Anulado';
  baseImponible: number;
  iva: number;
  total: number;
}

// Interfaz que define como se registra un pago
export interface Pago {
  id: number;
  monto: number;
  fecha: Date;
  metodoPago: 'Efectivo' | 'Tarjeta' | 'Transferencia'; // Solo permite estos metodos
  comprobante?: Comprobante;
}

// Tipo que define los estados posibles de un presupuesto
// Borrador (odontologo) -> Enviado (esperando al paciente) -> Aprobado | Rechazado -> En Curso -> Pagado
export type EstadoPresupuesto = 'Borrador' | 'Enviado' | 'Rechazado' | 'Aprobado' | 'En Curso' | 'Pagado';

// Los servicios de salud llevan tarifa 0% de IVA (valor por confirmar con el contador de la clinica)
export const TARIFA_IVA = 0;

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
  pagosAnulados?: Pago[];
  saldoPendiente: number;
}

@Injectable({ providedIn: 'root' })
export class FacturacionService {
  
  private siguientePresupuestoId = 5; // Generador de id para presupuestos
  private siguientePagoId = 3; // Generador de id para pagos
  private siguienteSecuencial = 1; // Secuencial del comprobante electronico

  // Datos de presupuestos iniciales
  private presupuestos: Presupuesto[] = [
    {
      id: 1,
      pacienteNombre: 'María Pérez',
      items: [
        { id: 1, nombre: 'Limpieza dental', descripcion: '', precio: 30 },
        { id: 2, nombre: 'Obturacion con resina', descripcion: '', precio: 45 }
      ],
      subtotal: 75, descuento: 0, total: 75, estado: 'Aprobado', pagos: [], saldoPendiente: 75
    },
    {
      id: 3,
      pacienteNombre: 'Ana Pérez',
      items: [{ id: 2, nombre: 'Obturacion con resina', descripcion: 'Restauracion de caries', precio: 45, nota: 'Pieza 26' }],
      subtotal: 45, descuento: 0, total: 45, estado: 'Enviado', pagos: [], saldoPendiente: 45
    },
    {
      id: 4,
      pacienteNombre: 'Ana Pérez',
      items: [{ id: 1, nombre: 'Limpieza dental', descripcion: 'Profilaxis y fluor', precio: 30 }],
      subtotal: 30, descuento: 0, total: 30, estado: 'En Curso',
      pagos: [{ id: 2, monto: 10, fecha: new Date(), metodoPago: 'Tarjeta', comprobante: undefined }],
      saldoPendiente: 20
    },
    {
      id: 2,
      pacienteNombre: 'Juan Mora',
      items: [{ id: 3, nombre: 'Endodoncia', descripcion: '', precio: 120 }],
      subtotal: 120, descuento: 20, total: 100, estado: 'En Curso',
      pagos: [{ id: 1, monto: 40, fecha: new Date(), metodoPago: 'Efectivo', comprobante: undefined }],
      saldoPendiente: 60
    }
  ];

  public presupuestosTabla$ = new BehaviorSubject<Presupuesto[]>(this.presupuestos); // Observable para reactividad de la tabla

  constructor() {
    // Los pagos de ejemplo tambien tienen su comprobante autorizado
    for (const p of this.presupuestos) {
      for (const pg of p.pagos) { pg.comprobante = this.emitirComprobante(pg.monto, pg.fecha); }
    }
  }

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

  // El odontologo envia el presupuesto al paciente (Borrador -> Enviado)
  enviarPresupuesto(presupuestoId: number): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    if (!p) { return { ok: false, mensaje: 'Presupuesto no encontrado.' }; }
    if (p.estado !== 'Borrador') { return { ok: false, mensaje: 'Solo se envian presupuestos en Borrador.' }; }
    if (p.items.length === 0) { return { ok: false, mensaje: 'No puedes enviar un presupuesto vacio.' }; }

    p.estado = 'Enviado';
    this.emitir();
    return { ok: true, mensaje: 'Presupuesto enviado al paciente para su aprobacion.' };
  }

  // El paciente aprueba o rechaza el presupuesto (Enviado -> Aprobado | Rechazado)
  responderPresupuesto(presupuestoId: number, aprobar: boolean): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    if (!p) { return { ok: false, mensaje: 'Presupuesto no encontrado.' }; }
    if (p.estado !== 'Enviado') { return { ok: false, mensaje: 'Este presupuesto no esta pendiente de aprobacion.' }; }

    p.estado = aprobar ? 'Aprobado' : 'Rechazado';
    this.emitir();
    return { ok: true, mensaje: aprobar ? 'Presupuesto aprobado.' : 'Presupuesto rechazado.' };
  }

  // Cambia el estado de Borrador a Aprobado (aprobacion directa, se mantiene por compatibilidad)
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
    if (p.estado !== 'Aprobado' && p.estado !== 'En Curso') { return { ok: false, mensaje: 'Solo se cobran presupuestos aprobados por el paciente.' }; }
    if (monto <= 0) { return { ok: false, mensaje: 'El monto debe ser mayor a 0.' }; }
    if (monto > p.saldoPendiente) { return { ok: false, mensaje: 'El monto supera el saldo pendiente.' }; }

    const fecha = new Date();
    p.pagos.push({ id: this.siguientePagoId++, monto, fecha, metodoPago, comprobante: this.emitirComprobante(monto, fecha) }); // Guarda el pago y su comprobante
    p.saldoPendiente -= monto; // Resta el saldo
    p.estado = p.saldoPendiente === 0 ? 'Pagado' : 'En Curso'; // Actualiza el estado segun el saldo

    this.emitir();
    return { ok: true, mensaje: `Pago de $${monto} registrado. Saldo: $${p.saldoPendiente}` };
  }

  // Anula el comprobante de un pago (solo administrador) y devuelve el monto al saldo
  anularComprobante(presupuestoId: number, pagoId: number): Resultado {
    const p = this.presupuestos.find(x => x.id === presupuestoId);
    const pg = p?.pagos.find(x => x.id === pagoId);
    if (!p || !pg || !pg.comprobante) { return { ok: false, mensaje: 'Comprobante no encontrado.' }; }
    if (pg.comprobante.estado === 'Anulado') { return { ok: false, mensaje: 'El comprobante ya esta anulado.' }; }

    pg.comprobante.estado = 'Anulado';
    p.pagos = p.pagos.filter(x => x.id !== pagoId);          // El pago anulado deja de contar
    p.pagosAnulados = [...(p.pagosAnulados ?? []), pg];
    this.recalcular(p);
    p.estado = p.pagos.length === 0 ? 'Aprobado' : 'En Curso';
    this.emitir();
    return { ok: true, mensaje: `Comprobante ${pg.comprobante.numero} anulado.` };
  }

  // Genera el texto XML (simulado) del comprobante para descargarlo
  xmlComprobante(p: Presupuesto, pg: Pago): string {
    const c = pg.comprobante!;
    return `<?xml version="1.0" encoding="UTF-8"?>\n<factura id="comprobante" version="1.1.0">\n` +
      `  <infoTributaria>\n    <razonSocial>DentalCare S.A.</razonSocial>\n    <ruc>0999999999001</ruc>\n` +
      `    <claveAcceso>${c.claveAcceso}</claveAcceso>\n    <estab>001</estab>\n    <ptoEmi>001</ptoEmi>\n` +
      `    <secuencial>${c.numero.split('-')[2]}</secuencial>\n  </infoTributaria>\n` +
      `  <infoFactura>\n    <fechaEmision>${c.fechaAutorizacion.toLocaleDateString('es-EC')}</fechaEmision>\n` +
      `    <razonSocialComprador>${p.pacienteNombre}</razonSocialComprador>\n` +
      `    <totalSinImpuestos>${c.baseImponible.toFixed(2)}</totalSinImpuestos>\n` +
      `    <importeTotal>${c.total.toFixed(2)}</importeTotal>\n    <formaPago>${pg.metodoPago}</formaPago>\n  </infoFactura>\n` +
      `  <!-- Documento simulado con fines academicos: no tiene validez tributaria -->\n</factura>\n`;
  }

  // Arma un comprobante con numero secuencial y clave de acceso de 49 digitos (simulados)
  private emitirComprobante(monto: number, fecha: Date): Comprobante {
    const sec = String(this.siguienteSecuencial++).padStart(9, '0');
    const dd = String(fecha.getDate()).padStart(2, '0');
    const mm = String(fecha.getMonth() + 1).padStart(2, '0');
    const clave = (dd + mm + fecha.getFullYear() + '01' + '0999999999001' + '1' + '001001' + sec + '12345678' + '1').padEnd(49, '0').slice(0, 49);
    const iva = Math.round(monto * TARIFA_IVA) / 100;
    return { numero: `001-001-${sec}`, claveAcceso: clave, fechaAutorizacion: fecha, estado: 'Autorizado', baseImponible: monto, iva, total: monto + iva };
  }

  // Funcion matematica para recalcular todos los valores del presupuesto
  private recalcular(p: Presupuesto): void {
    p.subtotal = p.items.reduce((s, i) => s + i.precio, 0); // Suma items
    p.total = p.subtotal - p.descuento; // Resta descuento
    const pagado = p.pagos.reduce((s, pg) => s + pg.monto, 0); // Suma pagos
    p.saldoPendiente = p.total - pagado; // Calcula deuda
  }
}