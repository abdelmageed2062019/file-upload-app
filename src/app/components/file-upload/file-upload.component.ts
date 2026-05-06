import { Component, signal, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { HttpEventType, HttpEvent, HttpErrorResponse } from '@angular/common/http';
import { UploadService } from '../../services/upload.service';
import { EMPTY, timer, throwError } from 'rxjs';
import { catchError, mergeMap, retryWhen } from 'rxjs/operators';

@Component({
  selector: 'app-file-upload',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './file-upload.component.html',
  styleUrl: './file-upload.component.css'
})
export class FileUploadComponent {
  private uploadService = inject(UploadService);

  fileName = signal<string | null>(null);
  uploadProgress = signal<number>(0);
  isUploading = signal<boolean>(false);
  uploadSuccess = signal<boolean>(false);
  uploadError = signal<string | null>(null);
  isIndeterminate = signal<boolean>(false);
  isDragActive = signal<boolean>(false);

  private readonly successVisibleMs = 2000;
  private readonly maxFileBytes = 25 * 1024 * 1024;
  private readonly allowedMimeTypes = new Set<string>([
    'image/png',
    'image/jpeg',
    'application/pdf'
  ]);

  private progressTarget = 0;
  private progressIntervalId: number | null = null;
  private finishTimeoutId: number | null = null;
  private resetTimeoutId: number | null = null;

  private clearTimers() {
    if (this.progressIntervalId !== null) {
      window.clearInterval(this.progressIntervalId);
      this.progressIntervalId = null;
    }
    if (this.finishTimeoutId !== null) {
      window.clearTimeout(this.finishTimeoutId);
      this.finishTimeoutId = null;
    }
    if (this.resetTimeoutId !== null) {
      window.clearTimeout(this.resetTimeoutId);
      this.resetTimeoutId = null;
    }
  }

  private resetUi() {
    this.fileName.set(null);
    this.uploadProgress.set(0);
    this.isUploading.set(false);
    this.uploadSuccess.set(false);
    this.uploadError.set(null);
    this.isIndeterminate.set(false);
  }

  private validateFile(file: File): string | null {
    if (!this.allowedMimeTypes.has(file.type)) {
      return 'Unsupported file type. Please upload PNG, JPEG, or PDF.';
    }
    if (file.size > this.maxFileBytes) {
      return 'File is too large. Max size is 25MB.';
    }
    return null;
  }

  private getErrorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse) {
      const payload = error.error as any;
      if (typeof payload === 'string' && payload.trim().length > 0) {
        return payload;
      }
      if (payload && typeof payload.message === 'string' && payload.message.trim().length > 0) {
        return payload.message;
      }
      if (error.status === 0) {
        return 'Network error. Please check the API is running.';
      }
      return `Upload failed (HTTP ${error.status}).`;
    }
    if (error instanceof Error && error.message.trim().length > 0) {
      return error.message;
    }
    return 'Upload failed';
  }

  onFileSelected(event: Event) {
    const target = event.target as HTMLInputElement;
    const file = target.files?.[0];
    if (file) {
      const validationError = this.validateFile(file);
      if (validationError) {
        this.fileName.set(null);
        this.uploadError.set(validationError);
        return;
      }

      this.fileName.set(file.name);
      this.upload(file);
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragActive.set(true);
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragActive.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    event.stopPropagation();
    this.isDragActive.set(false);

    const file = event.dataTransfer?.files?.[0];
    if (!file) {
      return;
    }

    const validationError = this.validateFile(file);
    if (validationError) {
      this.fileName.set(null);
      this.uploadError.set(validationError);
      return;
    }

    this.fileName.set(file.name);
    this.upload(file);
  }

  upload(file: File) {
    this.clearTimers();

    this.isUploading.set(true);
    this.uploadProgress.set(0);
    this.uploadSuccess.set(false);
    this.uploadError.set(null);
    this.isIndeterminate.set(false);

    this.progressTarget = 0;
    const startedAt = window.performance.now();
    const minUiMs = 900;
    const tickMs = 50;

    this.progressIntervalId = window.setInterval(() => {
      const current = this.uploadProgress();
      if (current >= this.progressTarget) {
        return;
      }

      const delta = this.progressTarget - current;
      const step = Math.max(1, Math.ceil(delta * 0.25));
      this.uploadProgress.set(Math.min(this.progressTarget, current + step));
    }, tickMs);

    this.uploadService
      .uploadFile(file)
      .pipe(
        retryWhen((errors) =>
          errors.pipe(
            mergeMap((error, attemptIndex) => {
              const httpError = error as HttpErrorResponse;
              const status = typeof httpError?.status === 'number' ? httpError.status : 0;
              const shouldRetry = attemptIndex === 0 && (status === 0 || status >= 500);
              if (!shouldRetry) {
                return throwError(() => error);
              }
              this.isIndeterminate.set(true);
              this.progressTarget = Math.max(this.progressTarget, 10);
              return timer(800);
            })
          )
        ),
        catchError((error: unknown) => {
          this.clearTimers();
          this.isUploading.set(false);
          this.isIndeterminate.set(false);
          this.uploadError.set(this.getErrorMessage(error));
          return EMPTY;
        })
      )
      .subscribe({
        next: (event: HttpEvent<any>) => {
          if (event.type === HttpEventType.UploadProgress) {
            const total = event.total;
            if (typeof total === 'number' && total > 0) {
              this.isIndeterminate.set(false);
              const percent = Math.round((100 * event.loaded) / total);
              this.progressTarget = Math.max(this.progressTarget, Math.min(99, percent));
            } else {
              this.isIndeterminate.set(true);
              this.progressTarget = Math.max(this.progressTarget, 15);
            }
          } else if (event.type === HttpEventType.Response) {
            this.isIndeterminate.set(false);
            this.progressTarget = 100;
            const elapsed = window.performance.now() - startedAt;
            const remaining = Math.max(0, minUiMs - elapsed);

            this.finishTimeoutId = window.setTimeout(() => {
              this.clearTimers();
              this.uploadProgress.set(100);
              this.isUploading.set(false);
              this.uploadSuccess.set(true);
              this.resetTimeoutId = window.setTimeout(() => {
                this.resetUi();
              }, this.successVisibleMs);
            }, remaining);
          }
        }
      });
  }
}
