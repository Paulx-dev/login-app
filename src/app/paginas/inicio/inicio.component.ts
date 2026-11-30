import { Component, inject } from '@angular/core';                 // Component e inject
import { RouterLink } from '@angular/router';                      // Permite usar routerLink en el HTML
import { AuthService } from '../../servicios/auth.service';        // Para saber quién y con qué rol entró
import { MODULOS } from '../../modulos.config';                       // Módulos por rol
import { CitaService, Cita } from '../../servicios/cita.service';      // Citas y recordatorios
import { FacturacionService } from '../../servicios/facturacion.service'; // Presupuestos y pagos
import { HistoriaService } from '../../servicios/historia.service';   // Pacientes
import { InsumoService } from '../../servicios/insumo.service';        // Inventario
import { SeguimientoService } from '../../servicios/seguimiento.service'; // Controles pendientes

interface Dato { etiqueta: string; valor: string; icono: string; }           // Tarjeta de resumen
interface Aviso { tipo: 'info' | 'warning' | 'danger'; texto: string; }      // Alerta de color
interface Accion { texto: string; ruta: string; }                            // Botón grande de acción
interface PanelRol {                                                         // Todo lo que cambia según el rol
  titulo: string; subtitulo: string; datos: Dato[]; avisos: Aviso[]; accion?: Accion;
}

@Component({
  selector: 'app-inicio',                                          // Etiqueta HTML del componente
  imports: [RouterLink],                                           // Habilita routerLink
  templateUrl: './inicio.component.html',                          // Archivo HTML
  styleUrl: './inicio.component.css'                               // Archivo CSS
})
export class InicioComponent {
  public auth = inject(AuthService);                               // Servicio con el usuario y su rol
  private citasT = inject(CitaService);
  private factT = inject(FacturacionService);
  private historiaT = inject(HistoriaService);
  private insumoT = inject(InsumoService);
  private seguimientoT = inject(SeguimientoService);

  // Los numeros del panel salen de los mismos servicios (datos quemados) que usan los modulos
  get panel(): PanelRol | null {
    switch (this.auth.rol) {
      case 'paciente': return this.panelPaciente();
      case 'odontologo': return this.panelOdontologo();
      case 'recepcionista': return this.panelRecepcion();
      case 'inventario': return this.panelInventario();
      case 'administrador': return this.panelAdministrador();
      default: return null;
    }
  }

  // ---------------------------------------------------------------- Paneles

  private panelPaciente(): PanelRol {
    const nombre = this.auth.usuarioActual;
    const proxima = this.activas().filter(c => c.paciente === nombre && c.inicio > new Date())
      .sort((a, b) => a.inicio.getTime() - b.inicio.getTime())[0];
    const mios = this.factT.listarPresupuestos().filter(p => p.pacienteNombre === nombre);
    const saldo = mios.filter(p => p.estado === 'Aprobado' || p.estado === 'En Curso').reduce((s, p) => s + p.saldoPendiente, 0);
    const porAprobar = mios.filter(p => p.estado === 'Enviado').length;
    return {
      titulo: 'Mi panel', subtitulo: 'Tu próxima cita y tu resumen',
      datos: [
        { etiqueta: 'Próxima cita', valor: proxima ? `${this.fecha(proxima.inicio)} · ${proxima.odontologo} · ${proxima.estado}` : 'Sin citas próximas', icono: 'bi-calendar-check' },
        { etiqueta: 'Saldo pendiente', valor: this.dinero(saldo), icono: 'bi-cash-coin' }
      ],
      avisos: porAprobar ? [{ tipo: 'warning', texto: `Tienes ${porAprobar} presupuesto(s) pendiente(s) de aprobar.` }] : [],
      accion: { texto: 'Agendar cita', ruta: '/citas' }
    };
  }

  private panelOdontologo(): PanelRol {
    const yo = this.auth.usuarioActual;
    const hoy = this.activas().filter(c => c.odontologo === yo && this.esHoy(c.inicio)).sort((a, b) => a.inicio.getTime() - b.inicio.getTime());
    const siguiente = hoy.find(c => c.inicio > new Date()) ?? hoy[0];
    const sinAprobar = this.factT.listarPresupuestos().filter(p => p.estado === 'Enviado').length;
    return {
      titulo: 'Mi agenda de hoy', subtitulo: 'Tus citas y pendientes del día',
      datos: [
        { etiqueta: 'Próximo paciente', valor: siguiente ? `${this.hora(siguiente.inicio)} · ${siguiente.paciente} · ${siguiente.motivo}` : 'Sin citas hoy', icono: 'bi-person-check' },
        { etiqueta: 'Citas de hoy', valor: String(hoy.length), icono: 'bi-calendar-day' },
        { etiqueta: 'Pacientes con control pendiente', valor: String(this.seguimientoT.pendientes().filter(i => i.motivo === 'Control pendiente').length), icono: 'bi-clipboard-check' },
        { etiqueta: 'Presupuestos sin aprobar', valor: String(sinAprobar), icono: 'bi-hourglass-split' }
      ],
      avisos: []
    };
  }

  private panelRecepcion(): PanelRol {
    const citas = this.citasT.citasTabla$.value;
    const hoy = this.activas().filter(c => this.esHoy(c.inicio)).length;
    const nuevas = citas.filter(c => c.estado === 'Pendiente').length;
    const recordatorios = this.citasT.recordatoriosTabla$.value.filter(r => !r.enviado).length;
    const conSaldo = new Set(this.factT.listarPresupuestos()
      .filter(p => (p.estado === 'Aprobado' || p.estado === 'En Curso') && p.saldoPendiente > 0).map(p => p.pacienteNombre)).size;
    return {
      titulo: 'Recepción', subtitulo: 'Movimiento del día',
      datos: [
        { etiqueta: 'Citas de hoy', valor: String(hoy), icono: 'bi-calendar-day' },
        { etiqueta: 'Citas por confirmar', valor: String(nuevas), icono: 'bi-calendar-plus' },
        { etiqueta: 'Recordatorios por enviar', valor: String(recordatorios), icono: 'bi-bell' },
        { etiqueta: 'Pacientes con saldo pendiente', valor: String(conSaldo), icono: 'bi-cash-coin' }
      ],
      avisos: []
    };
  }

  private panelInventario(): PanelRol {
    const bajo = this.insumoT.bajoMinimo().length;
    const vencen = this.insumoT.lotesPorVencer(30).length;
    const movs = this.insumoT.movimientosTabla$.value;
    const hace30 = new Date(); hace30.setDate(hace30.getDate() - 30);
    const avisos: Aviso[] = [];
    if (bajo) { avisos.push({ tipo: 'danger', texto: `${bajo} insumo(s) están en o por debajo del stock mínimo.` }); }
    if (vencen) { avisos.push({ tipo: 'warning', texto: `${vencen} lote(s) vencen en los próximos 30 días.` }); }
    return {
      titulo: 'Inventario', subtitulo: 'Alertas y movimientos recientes',
      datos: [
        { etiqueta: 'Últimos movimientos (30 días)', valor: String(movs.filter(m => m.fecha >= hace30).length), icono: 'bi-arrow-left-right' },
        { etiqueta: 'Compras recientes (30 días)', valor: String(movs.filter(m => m.fecha >= hace30 && m.tipo === 'Entrada').length), icono: 'bi-bag-check' }
      ],
      avisos
    };
  }

  private panelAdministrador(): PanelRol {
    const ahora = new Date();
    const delMes = (f: Date) => f.getMonth() === ahora.getMonth() && f.getFullYear() === ahora.getFullYear();
    const presupuestos = this.factT.listarPresupuestos();
    const ingresos = presupuestos.flatMap(p => p.pagos).filter(pg => delMes(pg.fecha)).reduce((s, pg) => s + pg.monto, 0);
    const nuevos = this.historiaT.listarPacientes().filter(p => delMes(p.fechaApertura)).length;
    const conteo = new Map<string, number>();
    for (const i of presupuestos.filter(p => p.estado !== 'Borrador').flatMap(p => p.items)) { conteo.set(i.nombre, (conteo.get(i.nombre) ?? 0) + 1); }
    const top = [...conteo.entries()].sort((a, b) => b[1] - a[1])[0];
    const bajo = this.insumoT.bajoMinimo().length;
    const inactivos = this.seguimientoT.pendientes().filter(i => i.motivo === 'Paciente inactivo').length;
    const avisos: Aviso[] = [];
    if (bajo) { avisos.push({ tipo: 'danger', texto: `Alerta de inventario: ${bajo} insumo(s) bajo el stock mínimo.` }); }
    if (inactivos) { avisos.push({ tipo: 'warning', texto: `${inactivos} paciente(s) inactivo(s).` }); }
    return {
      titulo: 'Panel de control', subtitulo: 'Indicadores del mes',
      datos: [
        { etiqueta: 'Citas del mes', valor: String(this.citasT.citasTabla$.value.filter(c => delMes(c.inicio)).length), icono: 'bi-calendar-check' },
        { etiqueta: 'Ingresos del mes', valor: this.dinero(ingresos), icono: 'bi-graph-up-arrow' },
        { etiqueta: 'Pacientes nuevos', valor: String(nuevos), icono: 'bi-person-plus' },
        { etiqueta: 'Tratamiento más presupuestado', valor: top ? top[0] : 'Sin datos', icono: 'bi-star' }
      ],
      avisos
    };
  }

  // --------------------------------------------------------------- Ayudas

  private activas(): Cita[] {                                      // Citas que ocupan agenda
    return this.citasT.citasTabla$.value.filter(c => c.estado === 'Pendiente' || c.estado === 'Confirmada' || c.estado === 'Atendida');
  }

  private esHoy(f: Date): boolean {
    const h = new Date();
    return f.getDate() === h.getDate() && f.getMonth() === h.getMonth() && f.getFullYear() === h.getFullYear();
  }

  private hora(f: Date): string {
    return f.toLocaleTimeString('es-EC', { hour: '2-digit', minute: '2-digit' });
  }

  private fecha(f: Date): string {
    return `${f.toLocaleDateString('es-EC')} · ${this.hora(f)}`;
  }

  private dinero(n: number): string {
    return '$' + n.toFixed(2);
  }

  get modulos() {                                                  // Solo los módulos que el rol puede ver, con su título propio
    const rol = this.auth.rol;
    if (!rol) { return []; }
    return MODULOS
      .filter(m => !!m.porRol[rol])
      .map(m => ({ ruta: m.ruta, icono: m.icono, ...m.porRol[rol]! }));
  }
}
