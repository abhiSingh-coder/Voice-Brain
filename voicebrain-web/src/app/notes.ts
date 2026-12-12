import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NoteDto, NotesService } from './notes.service';
import { UiService } from './ui.service';

const PINNED_KEY = 'vb_pinned_notes';

@Component({
  selector: 'app-notes',
  imports: [DatePipe, FormsModule],
  template: `
    <main class="page-shell">
      <div class="top">
        <div>
          <div class="title-row">
            <h1>Notes</h1>
            <span class="count-pill">{{ visible().length }}</span>
          </div>
          <p class="muted">Ideas, snippets & voice thoughts tagged automatically</p>
        </div>

        <div class="top-actions">
          <div class="view-switch" role="group" aria-label="View mode">
            <button
              type="button"
              class="view-btn"
              [class.on]="layout() === 'grid'"
              (click)="layout.set('grid')"
              aria-label="Grid view"
              title="Grid view"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <rect x="3" y="3" width="7" height="7" rx="1" />
                <rect x="14" y="3" width="7" height="7" rx="1" />
                <rect x="3" y="14" width="7" height="7" rx="1" />
                <rect x="14" y="14" width="7" height="7" rx="1" />
              </svg>
            </button>
            <button
              type="button"
              class="view-btn"
              [class.on]="layout() === 'list'"
              (click)="layout.set('list')"
              aria-label="List view"
              title="List view"
            >
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <line x1="8" y1="6" x2="21" y2="6" />
                <line x1="8" y1="12" x2="21" y2="12" />
                <line x1="8" y1="18" x2="21" y2="18" />
                <line x1="3" y1="6" x2="3.01" y2="6" />
                <line x1="3" y1="12" x2="3.01" y2="12" />
                <line x1="3" y1="18" x2="3.01" y2="18" />
              </svg>
            </button>
          </div>

          <button class="btn btn-primary" type="button" (click)="openForm()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>New note</span>
          </button>
        </div>
      </div>

      <div class="toolbar">
        <div class="chips">
          <button class="chip" [class.on]="tag() === ''" (click)="tag.set('')">All</button>
          @for (t of allTags(); track t) {
            <button class="chip" [class.on]="tag() === t" (click)="tag.set(tag() === t ? '' : t)">#{{ t }}</button>
          }
        </div>

        <div class="controls-right">
          <select class="sort-select" [ngModel]="sortMode()" (ngModelChange)="sortMode.set($event)" aria-label="Sort notes">
            <option value="newest">Sort: Newest</option>
            <option value="oldest">Sort: Oldest</option>
            <option value="alpha">Sort: A–Z</option>
          </select>

          <div class="search-box">
            <span class="search-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input placeholder="Search notes..." [ngModel]="search()" (ngModelChange)="onSearch($event)" />
            @if (search()) {
              <button class="clear-btn" type="button" (click)="onSearch('')" aria-label="Clear search">×</button>
            }
          </div>
        </div>
      </div>

      @if (error()) { <div class="alert alert-error error-banner">{{ error() }}</div> }

      @if (loading()) {
        <div class="skeleton-list">
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
        </div>
      } @else if (visible().length === 0) {
        <div class="card empty-card">
          <div class="empty-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
            </svg>
          </div>
          <h3>No notes here</h3>
          <p>Say "idea: ..." in a voice note or add one manually to build your knowledge base.</p>
          <button class="btn btn-primary btn-sm" type="button" (click)="openForm()">+ Create note</button>
        </div>
      } @else {
        <ul [class.grid]="layout() === 'grid'">
          @for (n of visible(); track n.id) {
            <li class="card card-interactive item" [class.pinned]="isPinned(n.id)">
              <div class="body">
                <div class="note-top-row">
                  @if (isPinned(n.id)) {
                    <span class="pin-badge">Pinned</span>
                  }
                  <button
                    type="button"
                    class="pin-toggle"
                    [class.on]="isPinned(n.id)"
                    (click)="togglePin(n.id)"
                    [attr.aria-label]="isPinned(n.id) ? 'Unpin note' : 'Pin note'"
                    [title]="isPinned(n.id) ? 'Unpin' : 'Pin to top'"
                  >
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M12 17v5" />
                      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
                    </svg>
                  </button>
                </div>

                <div class="text">{{ n.text }}</div>

                @if (split(n.tags).length > 0) {
                  <div class="tags-row">
                    @for (t of split(n.tags); track t) {
                      <button type="button" class="tag" (click)="tag.set(tag() === t ? '' : t)">#{{ t }}</button>
                    }
                  </div>
                }
              </div>

              <div class="card-foot">
                <div class="meta">
                  <span class="muted">{{ n.createdAt | date: 'd MMM, h:mm a' }}</span>
                  @if (n.voiceInputId; as vid) {
                    <button type="button" class="voice-pill voice-btn" (click)="ui.previewTranscript(vid)" title="View original Whisper transcript">
                      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                        <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                        <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                      </svg>
                      Voice
                    </button>
                  }
                </div>

                <div class="row-actions">
                  <button class="btn btn-ghost btn-icon" type="button" (click)="downloadNote(n)" aria-label="Download note as Markdown" title="Export .md">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="7 10 12 15 17 10" />
                      <line x1="12" y1="15" x2="12" y2="3" />
                    </svg>
                  </button>
                  <button class="btn btn-ghost btn-icon" type="button" (click)="copy(n)" aria-label="Copy note" title="Copy">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                    </svg>
                  </button>
                  <button class="btn btn-ghost btn-icon" type="button" (click)="openForm(n)" aria-label="Edit note" title="Edit">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </button>
                  <button class="btn btn-ghost btn-icon btn-danger" type="button" (click)="remove(n)" aria-label="Delete note" title="Delete">
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    </svg>
                  </button>
                </div>
              </div>
            </li>
          }
        </ul>
      }

      @if (formOpen()) {
        <div class="backdrop" (click)="closeForm()">
          <form class="card modal" (click)="$event.stopPropagation()" (ngSubmit)="save()">
            <div class="modal-head">
              <h2>{{ editing() ? 'Edit note' : 'New note' }}</h2>
              <button type="button" class="btn btn-ghost btn-icon" (click)="closeForm()" aria-label="Close">×</button>
            </div>

            <label>
              <span class="label-row">
                <span>Note</span>
                <span class="char-count">{{ formText.length }} / 2000</span>
              </span>
              <textarea name="text" rows="5" maxlength="2000" [(ngModel)]="formText" placeholder="Write your idea or note..." required></textarea>
            </label>

            <label>Tags (comma separated)
              <input name="tags" maxlength="200" [(ngModel)]="formTags" placeholder="idea, api, reading" />
            </label>

            @if (split(formTags).length > 0) {
              <div class="tags-row">
                @for (t of split(formTags); track t) {
                  <span class="tag">#{{ t }}</span>
                }
              </div>
            }

            @if (formError()) { <div class="alert alert-error">{{ formError() }}</div> }

            <div class="modal-actions">
              <button type="button" class="btn" (click)="closeForm()">Cancel</button>
              <button class="btn btn-primary" type="submit" [disabled]="saving() || !formText.trim()">
                {{ saving() ? 'Saving...' : 'Save note' }}
              </button>
            </div>
          </form>
        </div>
      }
    </main>
  `,
  styles: `
    .top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 22px;
    }

    .title-row { display: flex; align-items: center; gap: 10px; }

    .count-pill {
      padding: 2px 9px;
      border-radius: 999px;
      font-size: 0.78rem;
      font-weight: 600;
      background: var(--accent-soft);
      color: var(--accent);
    }

    .top p { margin: 0; font-size: 0.9rem; }

    .top-actions { display: flex; align-items: center; gap: 10px; }

    .view-switch {
      display: inline-flex;
      padding: 3px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
    }

    .view-btn {
      width: 30px;
      height: 30px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
      transition: all 0.15s;
    }
    .view-btn.on { background: var(--accent-soft); color: var(--accent); }

    .toolbar {
      display: flex;
      gap: 12px;
      align-items: center;
      justify-content: space-between;
      flex-wrap: wrap;
      margin-bottom: 16px;
    }

    .controls-right {
      display: flex;
      align-items: center;
      gap: 8px;
      flex-wrap: wrap;
    }

    .sort-select {
      width: auto;
      padding: 6px 10px;
      font-size: 0.82rem;
    }

    .error-banner { margin-bottom: 14px; }

    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
    }

    ul.grid {
      grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
      align-items: stretch;
    }

    .item {
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 14px;
      padding: 16px 18px;
    }

    .item.pinned {
      border-color: rgba(99, 102, 241, 0.45);
      box-shadow: 0 0 0 1px rgba(99, 102, 241, 0.15), var(--shadow-sm);
    }

    .body { min-width: 0; display: grid; gap: 10px; }

    .note-top-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 20px;
    }

    .pin-badge {
      font-size: 0.7rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--accent);
      background: var(--accent-soft);
      padding: 1px 7px;
      border-radius: 999px;
    }

    .pin-toggle {
      margin-left: auto;
      width: 26px;
      height: 26px;
      border: 0;
      border-radius: 7px;
      background: transparent;
      color: var(--muted);
      display: grid;
      place-items: center;
      cursor: pointer;
    }
    .pin-toggle:hover, .pin-toggle.on {
      color: var(--accent);
      background: var(--accent-soft);
    }

    .text {
      overflow-wrap: anywhere;
      white-space: pre-wrap;
      line-height: 1.6;
      color: var(--text);
    }

    .tags-row { display: flex; gap: 6px; flex-wrap: wrap; }

    .tag {
      padding: 2px 9px;
      border-radius: 999px;
      border: 0;
      background: var(--accent-soft);
      color: var(--accent);
      font: inherit;
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
    }
    button.tag:hover { filter: brightness(0.94); }

    .card-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding-top: 10px;
      border-top: 1px solid var(--border);
    }

    .meta {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
      font-size: 0.8rem;
    }

    .voice-btn { cursor: pointer; }
    .voice-btn:hover { border-color: var(--accent); color: var(--accent); }

    .row-actions { display: flex; gap: 2px; flex-shrink: 0; }

    .label-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .char-count { font-size: 0.75rem; color: var(--muted); font-weight: 500; }

    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
    textarea { resize: vertical; }
  `
})
export class NotesComponent implements OnInit {
  private api = inject(NotesService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  ui = inject(UiService);

  all = signal<NoteDto[]>([]);
  pinnedIds = signal<number[]>(this.readPins());
  layout = signal<'grid' | 'list'>('grid');
  sortMode = signal<'newest' | 'oldest' | 'alpha'>('newest');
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

  allTags = computed(() => [...new Set(this.all().flatMap(n => this.split(n.tags)))].sort());

  visible = computed(() => {
    const t = this.tag();
    const filtered = t ? this.all().filter(n => this.split(n.tags).includes(t)) : [...this.all()];
    const mode = this.sortMode();
    const pins = new Set(this.pinnedIds());

    return filtered.sort((a, b) => {
      const aPin = pins.has(a.id) ? 1 : 0;
      const bPin = pins.has(b.id) ? 1 : 0;
      if (aPin !== bPin) return bPin - aPin;

      if (mode === 'alpha') return a.text.localeCompare(b.text);
      const diff = new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      return mode === 'oldest' ? -diff : diff;
    });
  });

  ngOnInit() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const q = params.get('q') ?? '';
        const t = params.get('tag') ?? '';
        const openNew = params.get('new') === '1';

        this.search.set(q);
        if (t) this.tag.set(t);
        if (openNew) this.openForm();
        this.load();
      });
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.formOpen()) this.closeForm();
  }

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

  isPinned(id: number): boolean {
    return this.pinnedIds().includes(id);
  }

  togglePin(id: number) {
    const currentlyPinned = this.isPinned(id);
    const next = currentlyPinned
      ? this.pinnedIds().filter(x => x !== id)
      : [id, ...this.pinnedIds()];
    this.pinnedIds.set(next);
    localStorage.setItem(PINNED_KEY, JSON.stringify(next));
    this.ui.toast(!currentlyPinned ? 'Note pinned' : 'Note unpinned', 'info');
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
      next: () => {
        this.saving.set(false);
        this.formOpen.set(false);
        this.ui.toast(n ? 'Note updated' : 'Note created');
        this.load();
      },
      error: e => { this.saving.set(false); this.formError.set(this.message(e)); }
    });
  }

  downloadNote(n: NoteDto) {
    const tags = this.split(n.tags).map(t => `#${t}`).join(' ');
    const md = `${tags ? tags + '\n\n' : ''}${n.text}\n\n---\n_Created ${new Date(n.createdAt).toLocaleString()}_\n`;
    this.ui.downloadMarkdown(`voicebrain-note-${n.id}.md`, md);
    this.ui.toast('Note exported as .md', 'info');
  }

  async copy(n: NoteDto) {
    try {
      await navigator.clipboard.writeText(n.text);
      this.ui.toast('Note copied to clipboard', 'info');
    } catch {
      this.ui.toast('Could not copy to clipboard', 'error');
    }
  }

  async remove(n: NoteDto) {
    const ok = await this.ui.confirm({
      title: 'Delete note',
      message: 'Are you sure you want to permanently delete this note?',
      confirmText: 'Delete',
      danger: true
    });
    if (!ok) return;

    this.error.set('');
    this.api.remove(n.id).subscribe({
      next: () => {
        this.all.update(list => list.filter(x => x.id !== n.id));
        this.ui.toast('Note deleted', 'info');
      },
      error: e => this.error.set(this.message(e))
    });
  }

  private readPins(): number[] {
    try {
      const raw = localStorage.getItem(PINNED_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }

  private message(e: HttpErrorResponse): string {
    if (e.status === 0) return 'Cannot reach the server.';
    const first = e.error?.errors ? (Object.values(e.error.errors)[0] as string[])?.[0] : null;
    return first ?? e.error?.detail ?? e.error?.title ?? 'Something went wrong.';
  }
}