import { Component, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ProductService } from '../../../../core/services/product';
import { PRODUCT_CATEGORIES, Product, ProductInput } from '../../../../shared/models/product.interface';
import { apiError } from '../../../../shared/utils/format';

// Add or edit a product (admins). Stock isn't edited here: counted products use "Adjust stock",
// phones tracked by IMEI are received one by one.
@Component({
  selector: 'app-product-form-modal',
  imports: [ReactiveFormsModule],
  templateUrl: './product-form-modal.html',
})
export class ProductFormModal {
  private products = inject(ProductService);

  /** The product to edit, or null to add one */
  product = input<Product | null>(null);
  saved = output<Product>();
  close = output<void>();

  categories = PRODUCT_CATEGORIES;
  saving = signal(false);
  error = signal<string | null>(null);

  form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(200)] }),
    barcode: new FormControl('', { nonNullable: true }),
    category: new FormControl('Accessory', { nonNullable: true }),
    price: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    cost: new FormControl<number | null>(null, Validators.min(0)),
    stock_quantity: new FormControl<number | null>(0, Validators.min(0)),
    min_stock_level: new FormControl<number | null>(2, Validators.min(0)),
    track_imei: new FormControl(false, { nonNullable: true }),
    is_taxable: new FormControl(true, { nonNullable: true }),
  });

  ngOnInit() {
    const p = this.product();
    if (p) {
      this.form.patchValue({
        name: p.name,
        barcode: p.barcode ?? '',
        category: p.category,
        price: Number(p.price),
        cost: p.cost === null ? null : Number(p.cost),
        min_stock_level: p.min_stock_level,
        track_imei: p.track_imei,
        is_taxable: p.is_taxable,
      });
      this.form.controls.track_imei.disable();
    }
    // Phones are usually tracked by IMEI
    this.form.controls.category.valueChanges.subscribe((c) => {
      if (!this.product() && (c === 'Phone' || c === 'Tablet')) this.form.controls.track_imei.setValue(true);
    });
  }

  onSubmit() {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.error.set('Fill in the name and a price.');
      return;
    }
    const v = this.form.getRawValue();
    const input: ProductInput = {
      name: v.name.trim(),
      barcode: v.barcode.trim() || null,
      category: v.category,
      price: Number(v.price),
      cost: v.cost === null || (v.cost as unknown) === '' ? null : Number(v.cost),
      min_stock_level: Number(v.min_stock_level ?? 0),
      is_taxable: v.is_taxable,
    };
    const existing = this.product();
    if (!existing) {
      input.track_imei = v.track_imei;
      if (!v.track_imei) input.stock_quantity = Number(v.stock_quantity ?? 0);
    }

    this.saving.set(true);
    this.error.set(null);
    const request = existing ? this.products.updateProduct(existing.id, input) : this.products.createProduct(input);
    request.subscribe({
      next: (p) => {
        this.saving.set(false);
        this.saved.emit(p);
      },
      error: (err) => {
        this.saving.set(false);
        this.error.set(apiError(err, 'Could not save the product.'));
      },
    });
  }
}
