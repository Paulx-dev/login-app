import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { CATEGORIAS_INICIALES } from './insumo.service';

// Catalogos simples que mantiene el administrador (los tratamientos se mantienen en TratamientoService)
@Injectable({ providedIn: 'root' })
export class CatalogoService {
  private categorias: string[] = [...CATEGORIAS_INICIALES];
  public categoriasTabla$ = new BehaviorSubject<string[]>(this.categorias);

  agregarCategoria(nombre: string): { ok: boolean; mensaje: string } {
    const n = nombre.trim();
    if (!n) { return { ok: false, mensaje: 'Escribe el nombre de la categoría.' }; }
    if (this.categorias.some(c => c.toLowerCase() === n.toLowerCase())) { return { ok: false, mensaje: 'Esa categoría ya existe.' }; }
    this.categorias.push(n);
    this.categoriasTabla$.next([...this.categorias]);
    return { ok: true, mensaje: 'Categoría agregada.' };
  }

  eliminarCategoria(nombre: string): { ok: boolean; mensaje: string } {
    this.categorias = this.categorias.filter(c => c !== nombre);
    this.categoriasTabla$.next([...this.categorias]);
    return { ok: true, mensaje: 'Categoría eliminada.' };
  }
}
