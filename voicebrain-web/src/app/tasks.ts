import { Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { TaskDto, TasksService } from './tasks.service';

const FILTERS = ['All', 'Pending', 'Snoozed', 'Done', 'Missed'] as const;

@Component({
  selector: 'app-tasks',
  imports: [DatePipe, FormsModule],
  template: `
    <main>
      <div class="top">
        <div>
          <h1>Tasks</h1>
          <p class="muted">{{ tasks().length }} {{ tasks().length === 1 ? 'task' : 'tasks' }}</p>
        </div>
        <button class="btn btn-primary" (click)="showForm.set(!showForm())">
          {{ showForm() ? 'Close' : '+ New task' }}
        </button>
      </div>

      @if (showForm()) {
        <form class="card add" (ngSubmit)="add()">
          <label>Title
            <input name="title" [(ngModel)]="newTitle" maxlength="300" placeholder="What needs doing?" required />
          </label>
          <label>Due (optional)
            <input name="due" type="datetime-local" [(ngModel)]="newDue" />
          </label>
          <div class="actions">
            <button class="btn btn-primary" type="submit" [disabled]="saving() || !newTitle.trim()">
              {{ saving() ? 'Saving...' : 'Add task' }}
            </button>
          </div>
        </form>
      }

      <div class="toolbar">
        <div class="chips">
          @for (f of filters; track f) {
            <button class="chip" [class.on]="filter() === f" (click)="setFilter(f)">{{ f }}</button>
          }
        </div>
        <input class="search" placeholder="Search tasks" [ngModel]="search()" (ngModelChange)="onSearch($event)" />
      </div>

      @if (error()) { <div class="alert alert-error">{{ error() }}</div> }

      @if (loading()) {
        <div class="card empty">Loading...</div>
      } @else if (tasks().length === 0) {
        <div class="card empty">No tasks here. Send a voice note to the bot or add one above.</div>
      } @else {
        <ul>
          @for (t of tasks(); track t.id) {
            <li class="card item" [class.done]="t.status === 'Done'">
              <div class="body">
                <div class="title">{{ t.title }}</div>
                <div class="meta">
                  <span class="badge" [class]="'badge badge-' + t.status.toLowerCase()">{{ t.status }}</span>
                  @if (t.dueAt) {
                    <span [class.late]="isLate(t)">{{ t.dueAt | date: 'EEE d MMM, h:mm a' }}</span>
                  } @else {
                    <span class="muted">No due date</span>
                  }
                  @if (t.voiceInputId) { <span class="muted">· from voice</span> }
                </div>
              </div>
              <div class="row-actions">
                @if (t.status === 'Done') {
                  <button class="btn btn-sm" (click)="setStatus(t, 'Pending')">Reopen</button>
                } @else {
                  <button class="btn btn-sm" (click)="setStatus(t, 'Done')">Done</button>
                }
                <button class="btn btn-sm" (click)="openEdit(t)">Edit</button>
                <button class="btn btn-sm btn-danger" (click)="remove(t)">Delete</button>
              </div>
            </li>
          }
        </ul>
      }
        @if (editing()) {
        <div class="backdrop" (click)="closeEdit()">
          <form class="card modal" (click)="$event.stopPropagation()" (ngSubmit)="saveEdit()">
            <h2>Edit task</h2>

            <label>Title
              <input name="etitle" [(ngModel)]="editTitle" maxlength="300" required />
            </label>
            <label>Due
              <input name="edue" type="datetime-local" [(ngModel)]="editDue" />
            </label>
            <label>Status
              <select name="estatus" [(ngModel)]="editStatus">
                @for (s of statuses; track s) { <option [value]="s">{{ s }}</option> }
              </select>
            </label>

            @if (conflict()) {
              <div class="alert alert-warn">
                This task was changed elsewhere, for example from Telegram, so your save was not applied.
                <button type="button" class="btn btn-sm" (click)="reloadEdit()">Load latest</button>
              </div>
            }
            @if (editError()) { <div class="alert alert-error">{{ editError() }}</div> }

            <div class="actions">
              <button type="button" class="btn" (click)="closeEdit()">Cancel</button>
              <button class="btn btn-primary" type="submit" [disabled]="saving() || !editTitle.trim()">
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
    .add { padding: 20px; display: grid; gap: 14px; margin-bottom: 20px; }
    .actions { display: flex; justify-content: flex-end; }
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
    .item { display: flex; justify-content: space-between; align-items: center; gap: 16px; padding: 14px 16px; }
    .body { min-width: 0; }
    .title { font-weight: 500; overflow-wrap: anywhere; }
    .done .title { color: var(--muted); text-decoration: line-through; }
    .meta { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; margin-top: 4px; font-size: 0.85rem; color: var(--muted); }
    .late { color: var(--danger); font-weight: 500; }
    .row-actions { display: flex; gap: 6px; flex-shrink: 0; }
    .empty { padding: 48px 20px; text-align: center; color: var(--muted); }
    .alert { margin-bottom: 14px; }
    @media (max-width: 560px) {
      .item { flex-direction: column; align-items: stretch; }
      .row-actions { justify-content: flex-end; }
      .search { max-width: none; width: 100%; }
    }
    .backdrop {
      position: fixed; inset: 0; background: rgba(17, 24, 39, 0.45);
      display: grid; place-items: center; padding: 20px; z-index: 10;
    }
    .modal { width: 100%; max-width: 440px; padding: 24px; display: grid; gap: 14px; }
    .modal .actions { gap: 8px; }
    .alert-warn { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  `
})
export class TasksComponent implements OnInit {
  private api = inject(TasksService);

  filters = FILTERS;
  tasks = signal<TaskDto[]>([]);
  filter = signal<(typeof FILTERS)[number]>('All');
  search = signal('');
  loading = signal(true);
  saving = signal(false);
  error = signal('');
  showForm = signal(false);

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

  ngOnInit() { this.load(); }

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
    this.timer = setTimeout(() => this.load(), 300);   // wait for typing to pause
  }

  add() {
    const title = this.newTitle.trim();
    if (!title) return;
    this.error.set('');
    this.saving.set(true);
    // datetime-local has no zone, so turn it into an exact UTC instant
    const due = this.newDue ? new Date(this.newDue).toISOString() : null;

    this.api.create(title, due).subscribe({
      next: () => {
        this.saving.set(false);
        this.newTitle = '';
        this.newDue = '';
        this.showForm.set(false);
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
      },
      error: e => {
        this.error.set(this.message(e));
        if (e.status === 409) this.load();   // stale version: show the fresh data
      }
    });
  }

  remove(t: TaskDto) {
    if (!confirm(`Delete "${t.title}"?`)) return;
    this.error.set('');
    this.api.remove(t.id).subscribe({
      next: () => this.tasks.update(list => list.filter(x => x.id !== t.id)),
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

    // only send a new due date if the user changed it, so an overdue task can still be renamed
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
      },
      error: e => {
        this.saving.set(false);
        if (e.status === 409) this.conflict.set(true);
        else this.editError.set(this.message(e));
      }
    });
  }

  // fetch the newest version and refill the form, so the next save uses the fresh rowVersion
  reloadEdit() {
    const t = this.editing();
    if (!t) return;
    this.api.get(t.id).subscribe({
      next: fresh => {
        this.editing.set(fresh);
        this.fillEdit(fresh);
        this.conflict.set(false);
        this.tasks.update(list => list.map(x => x.id === fresh.id ? fresh : x));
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