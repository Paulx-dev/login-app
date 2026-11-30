import { inject, Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CitaService } from './cita.service';
import { HistoriaService, Paciente } from './historia.service';

// Dias sin atencion para considerar a un paciente inactivo (el valor definitivo esta por definir con la clinica: RN24)
export const DIAS_INACTIVO = 180;

export type MotivoSeguimiento = 'Control pendiente' | 'Paciente inactivo';
export type ResultadoContacto = 'Contactado' | 'Sin respuesta' | 'Cita agendada';

export interface ItemSeguimiento {
  paciente: Paciente;
  motivo: MotivoSeguimiento;
  detalle: string;
  ultimaAtencion: Date;
  ultimoContacto?: RegistroContacto;
}

export interface RegistroContacto {
  id: number;
  pacienteId: number;
  fecha: Date;
  usuario: string;
  resultado: ResultadoContacto;
  nota: string;
}

@Injectable({ providedIn: 'root' })
export class SeguimientoService {
  private historia = inject(HistoriaService);
  private citas = inject(CitaService);

  private siguiente = 2;
  private contactos: RegistroContacto[] = [
    { id: 1, pacienteId: 4, fecha: this.hace(7), usuario: 'María Vera', resultado: 'Sin respuesta', nota: 'No contestó la llamada.' }
  ];

  public contactosTabla$ = new BehaviorSubject<RegistroContacto[]>(this.contactos);

  // Pacientes sin cita futura que tienen un control pendiente o llevan mucho tiempo sin venir
  pendientes(): ItemSeguimiento[] {
    const ahora = new Date();
    const lista: ItemSeguimiento[] = [];
    for (const p of this.historia.listarPacientes()) {
      const atenciones = this.historia.atencionesDe(p.id);
      if (atenciones.length === 0) { continue; }
      const tieneCita = this.citas.citasTabla$.value.some(c =>
        c.paciente === p.nombre && c.inicio > ahora && (c.estado === 'Pendiente' || c.estado === 'Confirmada'));
      if (tieneCita) { continue; }

      const ultima = atenciones[0];
      const dias = Math.floor((ahora.getTime() - ultima.fecha.getTime()) / 86400000);
      const ultimoContacto = this.contactos.filter(c => c.pacienteId === p.id).sort((a, b) => b.fecha.getTime() - a.fecha.getTime())[0];
      if (dias >= DIAS_INACTIVO) {
        lista.push({ paciente: p, motivo: 'Paciente inactivo', detalle: `Sin atención hace ${dias} días`, ultimaAtencion: ultima.fecha, ultimoContacto });
      } else if (ultima.planTratamiento.trim()) {
        lista.push({ paciente: p, motivo: 'Control pendiente', detalle: `Plan: ${ultima.planTratamiento}`, ultimaAtencion: ultima.fecha, ultimoContacto });
      }
    }
    return lista;
  }

  registrarContacto(pacienteId: number, resultado: ResultadoContacto, nota: string, usuario: string): { ok: boolean; mensaje: string } {
    if (resultado !== 'Sin respuesta' && !nota.trim()) { return { ok: false, mensaje: 'Escribe una nota del contacto.' }; }
    this.contactos.push({ id: this.siguiente++, pacienteId, fecha: new Date(), usuario, resultado, nota: nota.trim() });
    this.contactosTabla$.next([...this.contactos]);
    return { ok: true, mensaje: 'Contacto registrado.' };
  }

  private hace(dias: number): Date {
    const f = new Date(); f.setDate(f.getDate() - dias); return f;
  }
}
