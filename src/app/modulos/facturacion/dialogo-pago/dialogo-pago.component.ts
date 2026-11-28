import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatDialogModule, MatDialogRef, MAT_DIALOG_DATA } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { CurrencyPipe } from '@angular/common';
import { Presupuesto } from '../../../servicios/facturacion.service';

export interface ResultadoPago {
  monto: number;
  metodo: 'Efectivo' | 'Tarjeta' | 'Transferencia';
}

@Component({
  selector: 'app-dialogo-pago',
  imports: [FormsModule, MatDialogModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatButtonModule, CurrencyPipe],
  template: `
    <h2 mat-dialog-title>Registrar pago</h2>
    
    <mat-dialog-content class="d-flex flex-column pt-2">
      <!-- Resumen del paciente -->
      <div class="alert alert-info py-2 mb-3">
        <div><strong>Paciente:</strong> {{ data.presupuesto.pacienteNombre }}</div>
        <div><strong>Total:</strong> {{ data.presupuesto.total | currency }}</div>
        <div><strong>Saldo pendiente:</strong> {{ data.presupuesto.saldoPendiente | currency }}</div>
      </div>

      <!-- Campo del monto -->
      <mat-form-field appearance="outline">
        <mat-label>Monto a pagar</mat-label>
        <input matInput type="number" [(ngModel)]="monto" min="0.01" [max]="data.presupuesto.saldoPendiente">
        <span matPrefix>$&nbsp;</span>
      </mat-form-field>

      <!-- Selector del metodo de pago -->
      <mat-form-field appearance="outline">
        <mat-label>Metodo de pago</mat-label>
        <mat-select [(ngModel)]="metodo">
          <mat-option value="Efectivo">Efectivo</mat-option>
          <mat-option value="Tarjeta">Tarjeta</mat-option>
          <mat-option value="Transferencia">Transferencia</mat-option>
        </mat-select>
      </mat-form-field>

      <!-- Mensaje de error -->
      @if (error) { 
        <div class="alert alert-danger py-2 mb-0">{{ error }}</div> 
      }
    </mat-dialog-content>

    <mat-dialog-actions align="end">
      <button mat-button (click)="cancelar()">Cancelar</button>
      <button mat-flat-button (click)="guardar()">Registrar</button>
    </mat-dialog-actions>
  `
})
export class DialogoPagoComponent {
  private ref = inject(MatDialogRef<DialogoPagoComponent>);
  data = inject<{ presupuesto: Presupuesto }>(MAT_DIALOG_DATA); // Recibe el presupuesto
  
  monto: number | null = null;
  metodo: 'Efectivo' | 'Tarjeta' | 'Transferencia' = 'Efectivo';
  error = '';

  // Cierra el modal sin guardar
  cancelar(): void {
    this.ref.close();
  }

  // Valida y guarda
  guardar(): void {
    if (!this.monto || this.monto <= 0) {
      this.error = 'Ingresa un monto valido mayor a 0.';
      return;
    }
    if (this.monto > this.data.presupuesto.saldoPendiente) {
      this.error = 'El monto no puede superar el saldo pendiente.';
      return;
    }
    // Si todo esta bien, cierra el modal y devuelve los datos
    this.ref.close({ monto: this.monto, metodo: this.metodo } as ResultadoPago);
  }
}