import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

// Interfaz que define como se ve un tratamiento en el catalogo
export interface Tratamiento {
  id: number; 
  nombre: string; 
  descripcion: string;
  precio: number;
  nota?: string;
}

// Interfaz para estandarizar las respuestas de las funciones
export interface Resultado {
  ok: boolean;
  mensaje: string;
}

@Injectable({ providedIn: 'root' })
export class TratamientoService {
  
  private siguienteId = 6;
  // Arreglo con datos quemados
  private tratamientos: Tratamiento[] = [
    { id: 1, nombre: 'Limpieza dental', descripcion: 'Profilaxis y fluor', precio: 30 },
    { id: 2, nombre: 'Obturacion con resina', descripcion: 'Restauracion de caries', precio: 45 },
    { id: 3, nombre: 'Endodoncia', descripcion: 'Tratamiento de conducto', precio: 120 },
    { id: 4, nombre: 'Corona', descripcion: 'Corona dental', precio: 150 },
    { id: 5, nombre: 'Extraccion', descripcion: 'Extraccion simple', precio: 35 }
  ];
  
  public tratamientosTabla$ = new BehaviorSubject<Tratamiento[]>(this.tratamientos); // Observable que notifica a las tablas cuando cambia el catalogo

  // Funcion privada para emitir los cambios
  private emitir(): void {
    this.tratamientosTabla$.next([...this.tratamientos]); // Envia una copia del arreglo
  }

  // Funcion para obtener la lista actual de tratamientos
  listar(): Tratamiento[] {
    return [...this.tratamientos]; // Retorna una copia para proteger los datos originales
  }

  // Funcion para agregar o modificar un tratamiento
  agregar(t: Tratamiento): Resultado {
    if (!t.nombre.trim()) { return { ok: false, mensaje: 'Escribe el nombre.' }; } // Validacion de nombre
    if (!(t.precio > 0)) { return { ok: false, mensaje: 'El precio debe ser mayor a 0.' }; } // Validacion de precio

    if (t.id === 0) { // Si el id es 0 es un registro nuevo
      this.tratamientos.push({ ...t, id: this.siguienteId++ }); // Agrega con id nuevo
      this.emitir(); // Notifica a la tabla
      return { ok: true, mensaje: 'Tratamiento agregado.' };
    }
    
    // Si ya existe el id busca el indice y lo actualiza
    const i = this.tratamientos.findIndex(x => x.id === t.id);
    if (i === -1) { return { ok: false, mensaje: 'No se encontro el tratamiento.' }; }
    this.tratamientos[i] = { ...t };
    this.emitir(); // Notifica a la tabla
    return { ok: true, mensaje: 'Tratamiento modificado.' };
  }

  // Funcion para eliminar un tratamiento por su id
  eliminar(id: number): Resultado {
    this.tratamientos = this.tratamientos.filter(x => x.id !== id); // Filtra y excluye el id
    this.emitir(); // Notifica a la tabla
    return { ok: true, mensaje: 'Tratamiento eliminado.' };
  }
}