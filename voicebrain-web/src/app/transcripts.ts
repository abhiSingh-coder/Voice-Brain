import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { NotesService, TranscriptDto } from './notes.service';

@Component({
  selector: 'app-transcripts',
  imports: [DatePipe, FormsModule],
  template: `
    <main>
      <div class="top">
        <div>
          <h1>Transcripts</h1>
          <p class="muted">What you actually said, as Whisper heard it</p>
        </div>
        <input class="search" placeholder="Search transcripts" [ngModel]="search()" (ngModelChange)="onSearch($event)" />
      </div>

      @if (error()) { <div class="alert alert-error">{{ error() }}</div> }

      @if (loading()) {
        <div class="card empty">Loading...</div>
      } @else if (items().length === 0) {
        <div class="card empty">No transcripts found.</div>
      } @else {
        <ul>
          @for (t of items(); track t.id) {
            <li class="card item">
              <div class="text">{{ t.transcript }}</div>
              <div class="meta">
                <span [class]="'badge ' + badge(t.status)">{{ t.status }}</span>
                <span class="muted">{{ t.createdAt | date: 'EEE d MMM, h:mm a' }}</span>
              </div>
            </li>
          }
        </ul>
      }
    </main>
  `,
  styles: `
    main { max-width: 880px; margin: 0 auto; padding: 28px 20px 60px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; flex-wrap: wrap; margin-bottom: 20px; }
    .top p { margin: 0; }
    .search { max-width: 240px; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .item { padding: 14px 16px; }
    .text { overflow-wrap: anywhere; }
    .meta { display: flex; gap: 10px; align-items: center; margin-top: 8px; font-size: 0.85rem; }
    .empty { padding: 48px 20px; text-align: center; color: var(--muted); }
    @media (max-width: 560px) { .search { max-width: none; width: 100%; } }
  `
})
export class TranscriptsComponent implements OnInit {
  private api = inject(NotesService);

  items = signal<TranscriptDto[]>([]);
  search = signal('');
  loading = signal(true);
  error = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;

  ngOnInit() { this.load(); }

  load() {
    this.loading.set(true);
    this.api.transcripts(this.search().trim() || undefined).subscribe({
      next: r => { this.items.set(r); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(e.status === 0 ? 'Cannot reach the server.' : 'Something went wrong.'); }
    });
  }

  onSearch(v: string) {
    this.search.set(v);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 300);
  }

  badge(status: string) {
    return status === 'Confirmed' ? 'badge-done'
      : status === 'Failed' ? 'badge-missed'
      : status === 'Structured' ? 'badge-pending'
      : '';
  }
}