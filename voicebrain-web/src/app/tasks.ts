import { Component, DestroyRef, HostListener, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TaskDto, TasksService } from './tasks.service';
import { UiService } from './ui.service';

const FILTERS = ['All', 'Pending', 'Snoozed', 'Done', 'Missed'] as const;

interface TaskGroup {
  label: string;
  items: TaskDto[];
}

@Component({
  selector: 'app-tasks',
  imports: [DatePipe, FormsModule],
  template: `
    <main class="page-shell">
      <div class="top">
        <div>
          <div class="title-row">
            <h1>Tasks</h1>
            <span class="count-pill">{{ sortedTasks().length }}</span>
          </div>
          <p class="muted">Action items extracted from your voice notes & manual entries · Press <kbd class="kbd-hint">N</kbd> to add</p>
        </div>

        <button class="btn btn-primary" type="button" (click)="showForm.set(!showForm())">
          @if (showForm()) {
            <span>Close</span>
          } @else {
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>New task</span>
          }
        </button>
      </div>

      @if (filter() === 'All' && tasks().length > 0) {
        <div class="card progress-card">
          <div class="progress-info">
            <span class="progress-text">{{ doneCount() }} of {{ tasks().length }} completed</span>
            <span class="muted">{{ completionPct() }}%</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill" [style.width.%]="completionPct()"></div>
          </div>
        </div>
      }

      @if (showForm()) {
        <form class="card add" (ngSubmit)="add()">
          <div class="add-grid">
            <label>Title
              <input name="title" [(ngModel)]="newTitle" maxlength="300" placeholder="What needs doing?" required />
            </label>
            <label>Due (optional)
              <input name="due" type="datetime-local" [(ngModel)]="newDue" />
            </label>
          </div>
          <div class="quick-row">
            <div class="quick-presets">
              <button type="button" class="preset" (click)="setQuickDue('new', 'tonight')">Tonight 6 PM</button>
              <button type="button" class="preset" (click)="setQuickDue('new', 'tomorrow')">Tomorrow 9 AM</button>
              <button type="button" class="preset" (click)="setQuickDue('new', 'nextweek')">Next week</button>
              @if (newDue) {
                <button type="button" class="preset" (click)="setQuickDue('new', 'clear')">Clear</button>
              }
            </div>
            <button class="btn btn-primary" type="submit" [disabled]="saving() || !newTitle.trim()">
              {{ saving() ? 'Saving...' : 'Add task' }}
            </button>
          </div>
        </form>
      }

      <div class="toolbar">
        <div class="chips" role="tablist" aria-label="Filter tasks by status">
          @for (f of filters; track f) {
            <button class="chip" [class.on]="filter() === f" (click)="setFilter(f)">{{ f }}</button>
          }
        </div>

        <div class="controls-right">
          <select class="sort-select" [ngModel]="sortMode()" (ngModelChange)="sortMode.set($event)" aria-label="Sort tasks">
            <option value="smart">Sort: Smart</option>
            <option value="due">Sort: Due soonest</option>
            <option value="newest">Sort: Newest</option>
          </select>

          <button
            type="button"
            class="btn btn-sm"
            [class.group-on]="grouped()"
            (click)="grouped.set(!grouped())"
            title="Toggle smart date grouping"
          >
            {{ grouped() ? 'Grouped' : 'Flat list' }}
          </button>

          <div class="search-box">
            <span class="search-icon">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
            </span>
            <input placeholder="Search tasks..." [ngModel]="search()" (ngModelChange)="onSearch($event)" />
            @if (search()) {
              <button class="clear-btn" type="button" (click)="onSearch('')" aria-label="Clear search">×</button>
            }
          </div>
        </div>
      </div>

      @if (error()) {
        <div class="alert alert-error error-banner"><span>{{ error() }}</span></div>
      }

      @if (loading()) {
        <div class="skeleton-list">
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
        </div>
      } @else if (sortedTasks().length === 0) {
        <div class="card empty-card">
          <div class="empty-icon">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M9 11l3 3L22 4" />
              <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </svg>
          </div>
          <h3>No tasks found</h3>
          <p>Send a voice note to the Telegram bot or create a task above to get started.</p>
          @if (!showForm()) {
            <button class="btn btn-primary btn-sm" type="button" (click)="showForm.set(true)">+ Create first task</button>
          }
        </div>
      } @else {
        @for (grp of displayGroups(); track grp.label) {
          @if (grp.label) {
            <div class="group-heading">
              <span>{{ grp.label }}</span>
              <span class="group-count">{{ grp.items.length }}</span>
            </div>
          }

          <ul>
            @for (t of grp.items; track t.id) {
              <li class="card card-interactive item" [class.done]="t.status === 'Done'" [class.overdue]="isLate(t)">
                <button
                  type="button"
                  class="check-btn"
                  [class.checked]="t.status === 'Done'"
                  (click)="setStatus(t, t.status === 'Done' ? 'Pending' : 'Done')"
                  [attr.aria-label]="t.status === 'Done' ? 'Reopen task' : 'Mark task done'"
                  [title]="t.status === 'Done' ? 'Reopen' : 'Mark done'"
                >
                  @if (t.status === 'Done') {
                    <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                  }
                </button>

                <div class="body">
                  <div class="title">{{ t.title }}</div>
                  <div class="meta">
                    <span class="badge" [class]="'badge badge-' + t.status.toLowerCase()">{{ t.status }}</span>
                    @if (t.dueAt) {
                      <span class="due-chip" [class.late]="isLate(t)">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                        <span>{{ isLate(t) ? 'Overdue · ' : '' }}{{ t.dueAt | date: 'EEE d MMM, h:mm a' }}</span>
                      </span>
                    } @else {
                      <span class="muted">No due date</span>
                    }

                    @if (t.voiceInputId; as vid) {
                      <button type="button" class="voice-pill voice-btn" (click)="ui.previewTranscript(vid)" title="View original Whisper transcript">
                        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                          <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                          <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                        </svg>
                        Voice
                      </button>
                    }
                  </div>
                </div>

                <div class="row-actions">
                  @if (t.status !== 'Done') {
                    <div class="snooze-wrap" (click)="$event.stopPropagation()">
                      <button
                        class="btn btn-ghost btn-icon"
                        type="button"
                        (click)="toggleSnooze(t.id)"
                        aria-label="Snooze task"
                        title="Snooze"
                      >
                        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                          <circle cx="12" cy="12" r="10" />
                          <polyline points="12 6 12 12 16 14" />
                        </svg>
                      </button>

                      @if (snoozeMenuId() === t.id) {
                        <div class="card snooze-menu">
                          <div class="snooze-title">Snooze until</div>
                          <button type="button" (click)="snoozeTask(t, '1h')">In 1 hour</button>
                          <button type="button" (click)="snoozeTask(t, 'tonight')">Tonight 6 PM</button>
                          <button type="button" (click)="snoozeTask(t, 'tomorrow')">Tomorrow 9 AM</button>
                          <button type="button" (click)="snoozeTask(t, 'nextweek')">Next week</button>
                        </div>
                      }
                    </div>
                  }

                  <button class="btn btn-ghost btn-icon" type="button" (click)="openEdit(t)" aria-label="Edit task" title="Edit">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7" />
                      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z" />
                    </svg>
                  </button>
                  <button class="btn btn-ghost btn-icon btn-danger" type="button" (click)="remove(t)" aria-label="Delete task" title="Delete">
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                    </svg>
                  </button>
                </div>
              </li>
            }
          </ul>
        }
      }

      @if (editing()) {
        <div class="backdrop" (click)="closeEdit()">
          <form class="card modal" (click)="$event.stopPropagation()" (ngSubmit)="saveEdit()">
            <div class="modal-head">
              <h2>Edit task</h2>
              <button type="button" class="btn btn-ghost btn-icon" (click)="closeEdit()" aria-label="Close">×</button>
            </div>

            <label>Title
              <input name="etitle" [(ngModel)]="editTitle" maxlength="300" required />
            </label>

            <label>Due
              <input name="edue" type="datetime-local" [(ngModel)]="editDue" />
            </label>

            <div class="quick-presets">
              <button type="button" class="preset" (click)="setQuickDue('edit', 'tonight')">Tonight 6 PM</button>
              <button type="button" class="preset" (click)="setQuickDue('edit', 'tomorrow')">Tomorrow 9 AM</button>
              <button type="button" class="preset" (click)="setQuickDue('edit', 'nextweek')">Next week</button>
              @if (editDue) {
                <button type="button" class="preset" (click)="setQuickDue('edit', 'clear')">Clear</button>
              }
            </div>

            <label>Status
              <select name="estatus" [(ngModel)]="editStatus">
                @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
              </select>
            </label>

            @if (conflict()) {
              <div class="alert alert-warn conflict-box">
                <span>This task was changed elsewhere (e.g. Telegram). Your save was not applied.</span>
                <button type="button" class="btn btn-sm" (click)="reloadEdit()">Load latest</button>
              </div>
            }
            @if (editError()) { <div class="alert alert-error">{{ editError() }}</div> }

            <div class="modal-actions">
              <button type="button" class="btn" (click)="closeEdit()">Cancel</button>
              <button class="btn btn-primary" type="submit" [disabled]="saving() || !editTitle.trim()">
                {{ saving() ? 'Saving...' : 'Save changes' }}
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

    .kbd-hint {
      padding: 0 5px;
      border-radius: 4px;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      font-family: inherit;
      font-size: 0.72rem;
      font-weight: 600;
    }

    .progress-card {
      padding: 12px 16px;
      margin-bottom: 16px;
      display: grid;
      gap: 8px;
    }

    .progress-info {
      display: flex;
      justify-content: space-between;
      font-size: 0.8rem;
      font-weight: 600;
    }

    .progress-track {
      height: 6px;
      border-radius: 999px;
      background: var(--surface-subtle);
      overflow: hidden;
    }

    .progress-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--accent-gradient);
      transition: width 0.3s ease;
    }

    .add {
      padding: 18px 20px;
      display: grid;
      gap: 14px;
      margin-bottom: 20px;
      animation: fadeUp 0.18s ease-out;
    }

    .add-grid {
      display: grid;
      grid-template-columns: 1.5fr 1fr;
      gap: 12px;
    }

    .quick-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      flex-wrap: wrap;
    }

    .quick-presets { display: flex; gap: 6px; flex-wrap: wrap; }

    .preset {
      padding: 4px 10px;
      font: inherit;
      font-size: 0.76rem;
      font-weight: 500;
      color: var(--muted);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 999px;
      cursor: pointer;
      transition: all 0.15s;
    }
    .preset:hover {
      color: var(--accent);
      border-color: rgba(99, 102, 241, 0.35);
      background: var(--accent-soft);
    }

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

    .group-on {
      background: var(--accent-soft);
      color: var(--accent);
      border-color: rgba(99, 102, 241, 0.35);
    }

    .group-heading {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 18px 0 8px;
      font-size: 0.78rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.05em;
      color: var(--muted);
    }

    .group-count {
      padding: 1px 7px;
      border-radius: 999px;
      background: var(--surface);
      border: 1px solid var(--border);
      font-size: 0.72rem;
    }

    .error-banner { margin-bottom: 14px; }

    ul {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }

    .item {
      display: flex;
      align-items: center;
      gap: 14px;
      padding: 14px 16px;
      position: relative;
    }

    .item.overdue { border-left: 3px solid var(--danger); }

    .check-btn {
      width: 22px;
      height: 22px;
      flex-shrink: 0;
      border-radius: 50%;
      border: 2px solid var(--border-strong);
      background: transparent;
      color: #fff;
      display: grid;
      place-items: center;
      cursor: pointer;
      padding: 0;
      transition: all 0.16s ease;
    }
    .check-btn:hover { border-color: var(--accent); background: var(--accent-soft); }
    .check-btn.checked { border-color: var(--success); background: var(--success); }

    .body { flex: 1; min-width: 0; }

    .title {
      font-weight: 500;
      font-size: 0.95rem;
      overflow-wrap: anywhere;
    }
    .done .title { color: var(--muted); text-decoration: line-through; }

    .meta {
      display: flex;
      gap: 10px;
      align-items: center;
      flex-wrap: wrap;
      margin-top: 6px;
      font-size: 0.82rem;
      color: var(--muted);
    }

    .due-chip { display: inline-flex; align-items: center; gap: 4px; }
    .late { color: var(--danger); font-weight: 600; }

    .voice-btn {
      cursor: pointer;
      transition: border-color 0.15s, color 0.15s;
    }
    .voice-btn:hover { border-color: var(--accent); color: var(--accent); }

    .row-actions {
      display: flex;
      gap: 4px;
      flex-shrink: 0;
      align-items: center;
    }

    .snooze-wrap { position: relative; }

    .snooze-menu {
      position: absolute;
      right: 0;
      top: 38px;
      width: 165px;
      padding: 6px;
      z-index: 25;
      box-shadow: var(--shadow-lg);
      display: grid;
      gap: 2px;
      animation: modalIn 0.14s ease-out;
    }

    .snooze-title {
      padding: 4px 8px;
      font-size: 0.72rem;
      font-weight: 700;
      text-transform: uppercase;
      color: var(--muted);
    }

    .snooze-menu button {
      border: 0;
      background: transparent;
      color: var(--text);
      font: inherit;
      font-size: 0.82rem;
      text-align: left;
      padding: 6px 8px;
      border-radius: 7px;
      cursor: pointer;
    }
    .snooze-menu button:hover {
      background: var(--accent-soft);
      color: var(--accent);
    }

    .conflict-box { justify-content: space-between; flex-wrap: wrap; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 4px; }

    @media (max-width: 640px) {
      .add-grid { grid-template-columns: 1fr; }
      .item { align-items: flex-start; }
      .controls-right { width: 100%; }
    }
  `
})
export class TasksComponent implements OnInit {
  private api = inject(TasksService);
  private route = inject(ActivatedRoute);
  private destroyRef = inject(DestroyRef);
  ui = inject(UiService);

  filters = FILTERS;
  tasks = signal<TaskDto[]>([]);
  filter = signal<(typeof FILTERS)[number]>('All');
  search = signal('');
  sortMode = signal<'smart' | 'due' | 'newest'>('smart');
  grouped = signal(true);

  loading = signal(true);
  saving = signal(false);
  error = signal('');
  showForm = signal(false);
  snoozeMenuId = signal<number | null>(null);

  newTitle = '';
  newDue = '';
  statuses = ['Pending', 'Snoozed', 'Done', 'Missed'];
  editing = signal<TaskDto | null>(null);
  conflict = signal(false);
  editError = signal('');
  editTitle = '';
  editDue = '';
  editStatus = 'Pending';
  private editDueOriginal = '';
  private timer: ReturnType<typeof setTimeout> | undefined;

  doneCount = computed(() => this.tasks().filter(t => t.status === 'Done').length);
  completionPct = computed(() => {
    const total = this.tasks().length;
    return total ? Math.round((this.doneCount() / total) * 100) : 0;
  });

  sortedTasks = computed(() => {
    const list = [...this.tasks()];
    const mode = this.sortMode();
    if (mode === 'newest') {
      return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }
    if (mode === 'due') {
      return list.sort((a, b) => {
        if (!a.dueAt && !b.dueAt) return 0;
        if (!a.dueAt) return 1;
        if (!b.dueAt) return -1;
        return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      });
    }
    return list.sort((a, b) => {
      const aDone = a.status === 'Done' ? 1 : 0;
      const bDone = b.status === 'Done' ? 1 : 0;
      if (aDone !== bDone) return aDone - bDone;
      if (a.dueAt && b.dueAt) return new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime();
      if (a.dueAt) return -1;
      if (b.dueAt) return 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  });

  displayGroups = computed<TaskGroup[]>(() => {
    const items = this.sortedTasks();
    if (!this.grouped() || this.filter() === 'Done') {
      return [{ label: '', items }];
    }

    const now = new Date();
    const nowMs = now.getTime();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();

    const buckets: Record<string, TaskDto[]> = {
      Overdue: [],
      Today: [],
      Upcoming: [],
      'No due date': [],
      Completed: []
    };

    for (const t of items) {
      if (t.status === 'Done') {
        buckets['Completed'].push(t);
      } else if (!t.dueAt) {
        buckets['No due date'].push(t);
      } else {
        const dueMs = new Date(t.dueAt).getTime();
        if (dueMs < nowMs) buckets['Overdue'].push(t);
        else if (dueMs < endOfToday) buckets['Today'].push(t);
        else buckets['Upcoming'].push(t);
      }
    }

    return Object.entries(buckets)
      .filter(([, arr]) => arr.length > 0)
      .map(([label, arr]) => ({ label, items: arr }));
  });

  ngOnInit() {
    this.route.queryParamMap
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(params => {
        const q = params.get('q') ?? '';
        const status = params.get('status');
        const openNew = params.get('new') === '1';

        if (status && (FILTERS as readonly string[]).includes(status)) {
          this.filter.set(status as (typeof FILTERS)[number]);
        }
        this.search.set(q);
        if (openNew) this.showForm.set(true);
        this.load();
      });
  }

  @HostListener('document:click')
  onDocClick() {
    if (this.snoozeMenuId() !== null) this.snoozeMenuId.set(null);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent) {
    if (e.key === 'Escape') {
      if (this.editing()) this.closeEdit();
      if (this.snoozeMenuId() !== null) this.snoozeMenuId.set(null);
      return;
    }

    if (
      e.key.toLowerCase() === 'n' &&
      !e.metaKey && !e.ctrlKey && !e.altKey &&
      !this.editing() && !this.ui.commandOpen() &&
      !this.isTypingTarget(e.target)
    ) {
      e.preventDefault();
      this.showForm.update(v => !v);
    }
  }

  private isTypingTarget(target: EventTarget | null): boolean {
    const el = target as HTMLElement | null;
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  load() {
    this.loading.set(true);
    const status = this.filter() === 'All' ? undefined : this.filter();
    this.api.list(status, this.search().trim() || undefined).subscribe({
      next: r => { this.tasks.set(r); this.loading.set(false); },
      error: e => { this.loading.set(false); this.error.set(this.message(e)); }
    });
  }

  setFilter(f: (typeof FILTERS)[number]) { this.filter.set(f); this.load(); }

  onSearch(v: string) {
    this.search.set(v);
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.load(), 300);
  }

  toggleSnooze(id: number) {
    this.snoozeMenuId.update(curr => curr === id ? null : id);
  }

  snoozeTask(t: TaskDto, preset: '1h' | 'tonight' | 'tomorrow' | 'nextweek') {
    this.snoozeMenuId.set(null);
    const d = new Date();
    if (preset === '1h') {
      d.setHours(d.getHours() + 1);
    } else if (preset === 'tonight') {
      if (d.getHours() >= 18) d.setHours(d.getHours() + 2, 0, 0, 0);
      else d.setHours(18, 0, 0, 0);
    } else if (preset === 'tomorrow') {
      d.setDate(d.getDate() + 1);
      d.setHours(9, 0, 0, 0);
    } else {
      d.setDate(d.getDate() + 7);
      d.setHours(9, 0, 0, 0);
    }

    this.api.update(t, { status: 'Snoozed', dueAt: d.toISOString() }).subscribe({
      next: updated => {
        this.tasks.update(list => list.map(x => x.id === updated.id ? updated : x));
        if (this.filter() !== 'All' && this.filter() !== 'Snoozed') this.load();
        this.ui.toast(`Snoozed until ${d.toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}`);
      },
      error: e => {
        this.error.set(this.message(e));
        if (e.status === 409) this.load();
      }
    });
  }

  setQuickDue(target: 'new' | 'edit', preset: 'tonight' | 'tomorrow' | 'nextweek' | 'clear') {
    let value = '';
    if (preset !== 'clear') {
      const d = new Date();
      if (preset === 'tonight') {
        if (d.getHours() >= 18) d.setHours(d.getHours() + 2, 0, 0, 0);
        else d.setHours(18, 0, 0, 0);
      } else if (preset === 'tomorrow') {
        d.setDate(d.getDate() + 1);
        d.setHours(9, 0, 0, 0);
      } else if (preset === 'nextweek') {
        d.setDate(d.getDate() + 7);
        d.setHours(9, 0, 0, 0);
      }
      value = this.toLocalInput(d.toISOString());
    }
    if (target === 'new') this.newDue = value;
    else this.editDue = value;
  }

  add() {
    const title = this.newTitle.trim();
    if (!title) return;
    this.error.set('');
    this.saving.set(true);
    const due = this.newDue ? new Date(this.newDue).toISOString() : null;

    this.api.create(title, due).subscribe({
      next: () => {
        this.saving.set(false);
        this.newTitle = '';
        this.newDue = '';
        this.showForm.set(false);
        this.ui.toast('Task created');
        this.load();
      },
      error: e => { this.saving.set(false); this.error.set(this.message(e)); }
    });
  }

  setStatus(t: TaskDto, status: 'Done' | 'Pending') {
    this.error.set('');
    this.api.update(t, { status }).subscribe({
      next: updated => {
        this.tasks.update(list => list.map(x => x.id === updated.id ? updated : x));
        if (this.filter() !== 'All' && this.filter() !== updated.status) this.load();
        this.ui.toast(status === 'Done' ? 'Task completed' : 'Task reopened');
      },
      error: e => {
        this.error.set(this.message(e));
        if (e.status === 409) this.load();
      }
    });
  }

  async remove(t: TaskDto) {
    const ok = await this.ui.confirm({
      title: 'Delete task',
      message: `Are you sure you want to delete "${t.title}"?`,
      confirmText: 'Delete',
      danger: true
    });
    if (!ok) return;

    this.error.set('');
    this.api.remove(t.id).subscribe({
      next: () => {
        this.tasks.update(list => list.filter(x => x.id !== t.id));
        this.ui.toast('Task deleted', 'info');
      },
      error: e => this.error.set(this.message(e))
    });
  }

  isLate(t: TaskDto) {
    return (t.status === 'Pending' || t.status === 'Snoozed')
      && !!t.dueAt && new Date(t.dueAt).getTime() < Date.now();
  }

  private message(e: HttpErrorResponse): string {
    if (e.status === 0) return 'Cannot reach the server.';
    if (e.status === 409) return 'This task was changed elsewhere (for example from Telegram). The list has been refreshed, so try again.';
    const first = e.error?.errors ? (Object.values(e.error.errors)[0] as string[])?.[0] : null;
    return first ?? e.error?.detail ?? e.error?.title ?? 'Something went wrong.';
  }

  openEdit(t: TaskDto) {
    this.fillEdit(t);
    this.conflict.set(false);
    this.editError.set('');
    this.editing.set(t);
  }

  closeEdit() { this.editing.set(null); }

  private fillEdit(t: TaskDto) {
    this.editTitle = t.title;
    this.editStatus = t.status;
    this.editDueOriginal = this.toLocalInput(t.dueAt);
    this.editDue = this.editDueOriginal;
  }

  saveEdit() {
    const t = this.editing();
    const title = this.editTitle.trim();
    if (!t || !title) return;

    this.editError.set('');
    this.conflict.set(false);
    this.saving.set(true);

    const dueChanged = this.editDue !== this.editDueOriginal;
    const dueAt = dueChanged
      ? (this.editDue ? new Date(this.editDue).toISOString() : null)
      : t.dueAt;

    this.api.update(t, { title, dueAt, status: this.editStatus as TaskDto['status'] }).subscribe({
      next: updated => {
        this.saving.set(false);
        this.editing.set(null);
        this.tasks.update(list => list.map(x => x.id === updated.id ? updated : x));
        if (this.filter() !== 'All' && this.filter() !== updated.status) this.load();
        this.ui.toast('Task updated');
      },
      error: e => {
        this.saving.set(false);
        if (e.status === 409) this.conflict.set(true);
        else this.editError.set(this.message(e));
      }
    });
  }

  reloadEdit() {
    const t = this.editing();
    if (!t) return;
    this.api.get(t.id).subscribe({
      next: fresh => {
        this.editing.set(fresh);
        this.fillEdit(fresh);
        this.conflict.set(false);
        this.tasks.update(list => list.map(x => x.id === fresh.id ? fresh : x));
        this.ui.toast('Loaded latest version', 'info');
      },
      error: e => {
        if (e.status === 404) { this.editing.set(null); this.load(); }
        else this.editError.set(this.message(e));
      }
    });
  }

  private toLocalInput(iso: string | null): string {
    if (!iso) return '';
    const d = new Date(iso);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  }
}