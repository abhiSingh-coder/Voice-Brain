import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { NoteDto, NotesService } from './notes.service';

@Component({
  selector: 'app-notes',
  imports: [DatePipe, FormsModule],
  template: `
    <main>
      <div class="top">
        <div>
          <h1>Notes</h1>
          <p class="muted">{{ visible().length }} {{ visible().length === 1 ? 'note' : 'notes' }}</p>
        </div>
        <button class="btn btn-primary" (click)="openForm()">+ New note</button>
      </div>

      <div class="toolbar">
        <div class="chips">
          <button class="chip" [class.on]="tag() === ''" (click)="tag.set('')">All</button>
          @for (t of allTags(); track t) {
            <button class="chip" [class.on]="tag() === t" (click)="tag.set(t)">#{{ t }}</button>
          }
        </div>
        <input class="search" placeholder="Search notes" [ngModel]="search()" (ngModelChange)="onSearch($event)" />
      </div>

      @if (error()) { <div class="alert alert-error">{{ error() }}</div> }

      @if (loading()) {
        <div class="card empty">Loading...</div>
      } @else if (visible().length === 0) {
        <div class="card empty">No notes here. Say "idea: ..." in a voice note or add one above.</div>
      } @else {
        <ul>
          @for (n of visible(); track n.id) {
            <li class="card item">
              <div class="body">
                <div class="text">{{ n.text }}</div>
                <div class="meta">
                  @for (t of split(n.tags); track t) { <span class="tag">#{{ t }}</span> }
                  <span class="muted">{{ n.createdAt | date: 'd MMM, h:mm a' }}</span>
                  @if (n.voiceInputId) { <span class="muted">· from voice</span> }
                </div>
              </div>
              <div class="row-actions">
                <button class="btn btn-sm" (click)="openForm(n)">Edit</button>
                <button class="btn btn-sm btn-danger" (click)="remove(n)">Delete</button>
              </div>
            </li>
          }
        </ul>
      }

      @if (formOpen()) {
        <div class="backdrop" (click)="closeForm()">
          <form class="card modal" (click)="$event.stopPropagation()" (ngSubmit)="save()">
            <h2>{{ editing() ? 'Edit note' : 'New note' }}</h2>
            <label>Note
              <textarea name="text" rows="4" maxlength="2000" [(ngModel)]="formText" required></textarea>
            </label>
            <label>Tags (comma separated)
              <input name="tags" maxlength="200" [(ngModel)]="formTags" placeholder="idea, api" />
            </label>
            @if (formError()) { <div class="alert alert-error">{{ formError() }}</div> }
            <div class="actions">
              <button type="button" class="btn" (click)="closeForm()">Cancel</button>
              <button class="btn btn-primary" type="submit" [disabled]="saving() || !formText.trim()">
                {{ saving() ? 'Saving...' : 'Save' }}
              </button>
            </div>
          </form>
        </div>
      }
    </main>
  `,
  styles: `
    main { max-width: 880px; margin: 0 auto; padding: 28px 20px 60px; }
    .top { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 20px; }
    .top p { margin: 0; }
    .toolbar { display: flex; gap: 12px; align-items: center; justify-content: space-between; flex-wrap: wrap; margin-bottom: 16px; }
    .chips { display: flex; gap: 6px; flex-wrap: wrap; }
    .chip {
      padding: 5px 12px; font: inherit; font-size: 0.85rem; font-weight: 500;
      color: var(--muted); background: transparent; border: 1px solid var(--border);
      border-radius: 999px; cursor: pointer;
    }
    .chip:hover { background: var(--surface); color: var(--text); }
    .chip.on { background: var(--accent-soft); border-color: var(--accent-soft); color: var(--accent); }
    .search { max-width: 240px; }
    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }
    .item { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding: 14px 16px; }
    .body { min-width: 0; }
    .text { overflow-wrap: anywhere; white-space: pre-wrap; }
    .meta { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-top: 6px; font-size: 0.85rem; }
    .tag { padding: 1px 8px; border-radius: 999px; background: var(--accent-soft); color: var(--accent); font-size: 0.78rem; font-weight: 500; }
    .row-actions { display: flex; gap: 6px; flex-shrink: 0; }
    .empty { padding: 48px 20px; text-align: center; color: var(--muted); }
    .alert { margin-bottom: 14px; }
    .backdrop { position: fixed; inset: 0; background: rgba(17, 24, 39, 0.45); display: grid; place-items: center; padding: 20px; z-index: 10; }
    .modal { width: 100%; max-width: 460px; padding: 24px; display: grid; gap: 14px; }
    .actions { display: flex; justify-content: flex-end; gap: 8px; }
    textarea { resize: vertical; }
    @media (max-width: 560px) {
      .item { flex-direction: column; align-items: stretch; }
      .row-actions { justify-content: flex-end; }
      .search { max-width: none; width: 100%; }
    }
  `
})
export class NotesComponent implements OnInit {
  private api = inject(NotesService);

  all = signal<NoteDto[]>([]);
  tag = signal('');
  search = signal('');
  loading = signal(true);
  saving = signal(false);
  error = signal('');

  formOpen = signal(false);
  editing = signal<NoteDto | null>(null);
  formText = '';
  formTags = '';
  formError = signal('');
  private timer: ReturnType<typeof setTimeout> | undefined;

  // tag chips come from the loaded notes; the tag filter is applied on this page
  allTags = computed(() => [...new Set(this.all().flatMap(n => this.split(n.tags)))].sort());
  visible = computed(() => {
    const t = this.tag();
    return t ? this.all().filter(n => this.split(n.tags).includes(t)) : this.all();
  });

  ngOnInit() { this.load(); }

  load() {
    this.loading.set(true);
    this.api.list(this.search().trim() || undefined).subscribe({
      next: r => {
        this.all.set(r);
        if (this.tag() && !r.some(n => this.split(n.tags).includes(this.tag()))) this.tag.set('');
        this.loading.set(false);
      },
      error: e => { this.loading.set(false); this.error.set(this.message(e)); }
    });
  }

  onSearch(v: string) {
    this.search.set(v);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 300);
  }

  split(tags: string): string[] {
    return tags.split(',').map(t => t.trim()).filter(t => t.length > 0);
  }

  openForm(n?: NoteDto) {
    this.editing.set(n ?? null);
    this.formText = n?.text ?? '';
    this.formTags = n?.tags.split(',').join(', ') ?? '';
    this.formError.set('');
    this.formOpen.set(true);
  }

  closeForm() { this.formOpen.set(false); }

  save() {
    const text = this.formText.trim();
    if (!text) return;
    this.saving.set(true);
    this.formError.set('');

    const n = this.editing();
    const req = n ? this.api.update(n.id, text, this.formTags) : this.api.create(text, this.formTags);
    req.subscribe({
      next: () => { this.saving.set(false); this.formOpen.set(false); this.load(); },
      error: e => { this.saving.set(false); this.formError.set(this.message(e)); }
    });
  }

  remove(n: NoteDto) {
    if (!confirm('Delete this note?')) return;
    this.error.set('');
    this.api.remove(n.id).subscribe({
      next: () => this.all.update(list => list.filter(x => x.id !== n.id)),
      error: e => this.error.set(this.message(e))
    });
  }

  private message(e: HttpErrorResponse): string {
    if (e.status === 0) return 'Cannot reach the server.';
    const first = e.error?.errors ? (Object.values(e.error.errors)[0] as string[])?.[0] : null;
    return first ?? e.error?.detail ?? e.error?.title ?? 'Something went wrong.';
  }
}