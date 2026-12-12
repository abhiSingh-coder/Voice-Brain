import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NotesService, TranscriptDto } from './notes.service';
import { TasksService } from './tasks.service';
import { UiService } from './ui.service';

@Component({
  selector: 'app-transcripts',
  imports: [DatePipe, FormsModule],
  template: `
    <main class="page-shell">
      <div class="top">
        <div>
          <div class="title-row">
            <h1>Transcripts</h1>
            <span class="count-pill">{{ visible().length }}</span>
          </div>
          <p class="muted">Raw speech-to-text transcripts captured by Whisper · Convert any memo to a Task or Note</p>
        </div>

        <div class="search-box">
          <span class="search-icon">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </span>
          <input placeholder="Search transcripts..." [ngModel]="search()" (ngModelChange)="onSearch($event)" />
          @if (search()) {
            <button class="clear-btn" type="button" (click)="onSearch('')" aria-label="Clear search">×</button>
          }
        </div>
      </div>

      <div class="chips filter-bar">
        <button class="chip" [class.on]="statusFilter() === 'All'" (click)="statusFilter.set('All')">
          All ({{ items().length }})
        </button>
        @for (st of availableStatuses(); track st.name) {
          <button class="chip" [class.on]="statusFilter() === st.name" (click)="statusFilter.set(st.name)">
            {{ st.name }} ({{ st.count }})
          </button>
        }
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
              <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
              <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
              <line x1="12" y1="19" x2="12" y2="22" />
            </svg>
          </div>
          <h3>No transcripts found</h3>
          <p>Voice memos sent to your VoiceBrain bot will appear here once transcribed.</p>
        </div>
      } @else {
        <ul>
          @for (t of visible(); track t.id) {
            <li class="card card-interactive item">
              <div class="wave-badge" aria-hidden="true">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                  <path d="M12 4v16M8 8v8M16 7v10M4 11v2M20 10v4" />
                </svg>
              </div>

              <div class="content">
                @if (t.transcript) {
                  <div class="text">“{{ t.transcript }}”</div>
                } @else {
                  <div class="text muted">No transcript text available.</div>
                }

                <div class="foot">
                  <div class="meta">
                    <span [class]="'badge ' + badge(t.status)">{{ t.status }}</span>
                    <span class="muted">{{ relative(t.createdAt) }} · {{ t.createdAt | date: 'EEE d MMM, h:mm a' }}</span>
                    @if (t.transcript) {
                      <span class="muted">· {{ wordCount(t.transcript) }} words</span>
                    }
                  </div>

                  @if (t.transcript) {
                    <div class="tr-actions">
                      <button type="button" class="btn btn-sm" (click)="openConvert('task', t.transcript)">+ Task</button>
                      <button type="button" class="btn btn-sm" (click)="openConvert('note', t.transcript)">+ Note</button>
                      <button
                        type="button"
                        class="btn btn-ghost btn-icon"
                        (click)="copy(t.transcript)"
                        aria-label="Copy transcript"
                        title="Copy transcript"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <rect x="9" y="9" width="13" height="13" rx="2" ry="2" />
                          <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
                        </svg>
                      </button>
                    </div>
                  }
                </div>
              </div>
            </li>
          }
        </ul>
      }

      @if (convertMode(); as mode) {
        <div class="backdrop" (click)="closeConvert()">
          <form class="card modal" (click)="$event.stopPropagation()" (ngSubmit)="submitConvert()">
            <div class="modal-head">
              <h2>{{ mode === 'task' ? 'Create task from transcript' : 'Save transcript as note' }}</h2>
              <button type="button" class="btn btn-ghost btn-icon" (click)="closeConvert()" aria-label="Close">×</button>
            </div>

            @if (mode === 'task') {
              <label>Task title
                <input name="convTitle" [(ngModel)]="convTitle" maxlength="300" required />
              </label>
              <label>Due (optional)
                <input name="convDue" type="datetime-local" [(ngModel)]="convDue" />
              </label>
            } @else {
              <label>Note
                <textarea name="convNote" rows="5" maxlength="2000" [(ngModel)]="convNoteText" required></textarea>
              </label>
              <label>Tags (comma separated)
                <input name="convTags" maxlength="200" [(ngModel)]="convTags" placeholder="voice, transcript" />
              </label>
            }

            <div class="modal-actions">
              <button type="button" class="btn" (click)="closeConvert()">Cancel</button>
              <button
                class="btn btn-primary"
                type="submit"
                [disabled]="saving() || (mode === 'task' ? !convTitle.trim() : !convNoteText.trim())"
              >
                {{ saving() ? 'Saving...' : (mode === 'task' ? 'Create task' : 'Save note') }}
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
      margin-bottom: 18px;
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

    .top p { margin: 0; font-size: 0.88rem; }
    .filter-bar { margin-bottom: 16px; }
    .error-banner { margin-bottom: 14px; }

    ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 10px; }

    .item {
      display: flex;
      align-items: flex-start;
      gap: 14px;
      padding: 16px 18px;
    }

    .wave-badge {
      width: 34px;
      height: 34px;
      border-radius: 10px;
      flex-shrink: 0;
      display: grid;
      place-items: center;
      background: var(--accent-soft);
      color: var(--accent);
      margin-top: 2px;
    }

    .content { flex: 1; min-width: 0; }

    .text { overflow-wrap: anywhere; line-height: 1.6; font-size: 0.95rem; }

    .foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 12px;
    }

    .meta {
      display: flex;
      gap: 10px;
      align-items: center;
      flex-wrap: wrap;
      font-size: 0.8rem;
    }

    .tr-actions { display: flex; align-items: center; gap: 6px; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }
    textarea { resize: vertical; }
  `
})
export class TranscriptsComponent implements OnInit {
  private api = inject(NotesService);
  private tasksApi = inject(TasksService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  private ui = inject(UiService);

  items = signal<TranscriptDto[]>([]);
  statusFilter = signal<string>('All');
  search = signal('');
  loading = signal(true);
  saving = signal(false);
  error = signal('');

  convertMode = signal<'task' | 'note' | null>(null);
  convTitle = '';
  convDue = '';
  convNoteText = '';
  convTags = 'voice';

  private timer: ReturnType<typeof setTimeout> | undefined;

  availableStatuses = computed(() => {
    const map = new Map<string, number>();
    for (const item of this.items()) {
      map.set(item.status, (map.get(item.status) ?? 0) + 1);
    }
    return [...map.entries()].map(([name, count]) => ({ name, count }));
  });

  visible = computed(() => {
    const st = this.statusFilter();
    return st === 'All' ? this.items() : this.items().filter(t => t.status === st);
  });

  ngOnInit() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        this.search.set(params.get('q') ?? '');
        this.load();
      });
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.convertMode()) this.closeConvert();
  }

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

  openConvert(mode: 'task' | 'note', text: string) {
    this.convertMode.set(mode);
    if (mode === 'task') {
      this.convTitle = text.slice(0, 300);
      this.convDue = '';
    } else {
      this.convNoteText = text.slice(0, 2000);
      this.convTags = 'voice';
    }
  }

  closeConvert() {
    this.convertMode.set(null);
  }

  submitConvert() {
    const mode = this.convertMode();
    if (!mode) return;
    this.saving.set(true);

    if (mode === 'task') {
      const due = this.convDue ? new Date(this.convDue).toISOString() : null;
      this.tasksApi.create(this.convTitle.trim(), due).subscribe({
        next: () => {
          this.saving.set(false);
          this.convertMode.set(null);
          this.ui.toast('Task created from transcript');
        },
        error: () => {
          this.saving.set(false);
          this.ui.toast('Could not create task', 'error');
        }
      });
    } else {
      this.api.create(this.convNoteText.trim(), this.convTags).subscribe({
        next: () => {
          this.saving.set(false);
          this.convertMode.set(null);
          this.ui.toast('Saved as note');
        },
        error: () => {
          this.saving.set(false);
          this.ui.toast('Could not save note', 'error');
        }
      });
    }
  }

  async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      this.ui.toast('Transcript copied to clipboard', 'info');
    } catch {
      this.ui.toast('Could not copy to clipboard', 'error');
    }
  }

  wordCount(text: string): number {
    return text.trim().split(/\s+/).filter(Boolean).length;
  }

  relative(iso: string): string {
    const diffSec = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
    if (diffSec < 60) return 'Just now';
    const min = Math.floor(diffSec / 60);
    if (min < 60) return `${min}m ago`;
    const hr = Math.floor(min / 60);
    if (hr < 24) return `${hr}h ago`;
    const days = Math.floor(hr / 24);
    if (days === 1) return 'Yesterday';
    if (days < 7) return `${days}d ago`;
    return `${Math.floor(days / 7)}w ago`;
  }

  badge(status: string) {
    return status === 'Confirmed' ? 'badge-done'
      : status === 'Failed' ? 'badge-missed'
      : status === 'Structured' ? 'badge-pending'
      : '';
  }
}