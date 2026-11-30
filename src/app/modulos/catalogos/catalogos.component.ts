import { CurrencyPipe } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, inject, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { CatalogoService } from '../../servicios/catalogo.service';
import { Tratamiento, TratamientoService } from '../../servicios/tratamiento.service';

// Modulo IX - Catalogos (administrador): tratamientos y categorias de insumos
@Component({
  selector: 'app-catalogos',
  imports: [FormsModule, CurrencyPipe],
  template: `
  <div class="container py-4">
    <h3 class="mb-3"><i class="bi bi-journal-bookmark"></i> Catálogos</h3>
    @if (mensaje) { <div class="alert alert-info py-2">{{ mensaje }}</div> }

    <div class="row g-4">
      <div class="col-lg-8">
        <div class="card shadow-sm">
          <div class="card-header bg-success text-white">Tratamientos y precios</div>
          <div class="card-body">
            <div class="row g-2 mb-3">
              <div class="col-md-4"><input class="form-control" placeholder="Nombre" [(ngModel)]="form.nombre"></div>
              <div class="col-md-4"><input class="form-control" placeholder="Descripción" [(ngModel)]="form.descripcion"></div>
              <div class="col-md-2"><input type="number" min="0" class="form-control" placeholder="Precio" [(ngModel)]="form.precio"></div>
              <div class="col-md-2"><button class="btn btn-success w-100" (click)="guardarTratamiento()">{{ form.id ? 'Actualizar' : 'Agregar' }}</button></div>
            </div>
            <table class="table table-sm align-middle">
              <thead><tr><th>Nombre</th><th>Descripción</th><th>Precio</th><th></th></tr></thead>
              <tbody>
                @for (t of tratamientos; track t.id) {
                  <tr>
                    <td>{{ t.nombre }}</td><td>{{ t.descripcion }}</td><td>{{ t.precio | currency }}</td>
                    <td class="text-end">
                      <button class="btn btn-sm btn-outline-primary me-1" (click)="editar(t)">Editar</button>
                      <button class="btn btn-sm btn-outline-danger" (click)="eliminar(t)">Eliminar</button>
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="card shadow-sm">
          <div class="card-header bg-success text-white">Categorías de insumos</div>
          <div class="card-body">
            <div class="d-flex gap-2 mb-3">
              <input class="form-control" placeholder="Nueva categoría" [(ngModel)]="categoria">
              <button class="btn btn-success" (click)="agregarCategoria()">+</button>
            </div>
            <ul class="list-group">
              @for (c of categorias; track c) {
                <li class="list-group-item d-flex justify-content-between align-items-center">
                  {{ c }}
                  <button class="btn btn-sm btn-outline-danger" (click)="eliminarCategoria(c)"><i class="bi bi-trash"></i></button>
                </li>
              }
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>`
})
export class CatalogosComponent implements OnInit {
  private tratT = inject(TratamientoService);
  private catT = inject(CatalogoService);
  private destroyRef = inject(DestroyRef);
  private cdr = inject(ChangeDetectorRef);

  tratamientos: Tratamiento[] = [];
  categorias: string[] = [];
  form: Tratamiento = { id: 0, nombre: '', descripcion: '', precio: 0 };
  categoria = '';
  mensaje = '';

  ngOnInit(): void {
    this.tratT.tratamientosTabla$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(d => { this.tratamientos = d; this.cdr.markForCheck(); });
    this.catT.categoriasTabla$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(d => { this.categorias = d; this.cdr.markForCheck(); });
  }

  editar(t: Tratamiento): void { this.form = { ...t }; }

  guardarTratamiento(): void {
    const r = this.tratT.agregar({ ...this.form, precio: +this.form.precio });
    this.mensaje = r.mensaje;
    if (r.ok) { this.form = { id: 0, nombre: '', descripcion: '', precio: 0 }; }
  }

  eliminar(t: Tratamiento): void {
    if (confirm(`¿Eliminar "${t.nombre}" del catálogo? Los presupuestos ya creados no se modifican.`)) {
      this.mensaje = this.tratT.eliminar(t.id).mensaje;
    }
  }

  agregarCategoria(): void {
    const r = this.catT.agregarCategoria(this.categoria);
    this.mensaje = r.mensaje;
    if (r.ok) { this.categoria = ''; }
  }

  eliminarCategoria(c: string): void {
    this.mensaje = this.catT.eliminarCategoria(c).mensaje;
  }
}
