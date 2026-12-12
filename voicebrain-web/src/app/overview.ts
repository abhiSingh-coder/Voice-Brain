import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { NoteDto, NotesService, TranscriptDto } from './notes.service';
import { TaskDto, TasksService } from './tasks.service';
import { UiService } from './ui.service';

@Component({
  selector: 'app-overview',
  imports: [DatePipe, RouterLink],
  template: `
    <main class="page-shell">
      <div class="hero">
        <div>
          <h1>{{ greeting() }}</h1>
          <p class="muted">{{ todayLabel }} · Here is your VoiceBrain pulse</p>
        </div>

        <div class="hero-actions">
          <button class="btn" type="button" [disabled]="loading()" (click)="exportAll()">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
              <polyline points="7 10 12 15 17 10" />
              <line x1="12" y1="15" x2="12" y2="3" />
            </svg>
            <span>Export .md</span>
          </button>
          <a class="btn btn-primary" routerLink="/tasks" [queryParams]="{ new: '1' }">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            <span>New task</span>
          </a>
        </div>
      </div>

      @if (error()) {
        <div class="alert alert-error error-banner">{{ error() }}</div>
      }

      @if (loading()) {
        <div class="kpi-grid">
          <div class="skeleton-card kpi-skel"></div>
          <div class="skeleton-card kpi-skel"></div>
          <div class="skeleton-card kpi-skel"></div>
          <div class="skeleton-card kpi-skel"></div>
        </div>
        <div class="skeleton-list" style="margin-top: 16px;">
          <div class="skeleton-card"></div>
          <div class="skeleton-card"></div>
        </div>
      } @else {
        <section class="kpi-grid">
          <a class="card card-interactive kpi" routerLink="/tasks" [queryParams]="{ status: 'Pending' }">
            <div class="kpi-top">
              <span class="kpi-label">Active Tasks</span>
              <span class="kpi-icon kpi-indigo">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                  <path d="M9 11l3 3L22 4" />
                  <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
                </svg>
              </span>
            </div>
            <div class="kpi-val">{{ activeCount() }}</div>
            <div class="kpi-sub">
              @if (overdueCount() > 0) {
                <span class="late">{{ overdueCount() }} overdue</span>
              } @else {
                <span class="muted">All on track</span>
              }
            </div>
          </a>

          <a class="card card-interactive kpi" routerLink="/tasks" [queryParams]="{ status: 'Done' }">
            <div class="kpi-top">
              <span class="kpi-label">Completion</span>
              <span class="kpi-icon kpi-green">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                  <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
                </svg>
              </span>
            </div>
            <div class="kpi-val">{{ completionRate() }}%</div>
            <div class="progress-track">
              <div class="progress-fill" [style.width.%]="completionRate()"></div>
            </div>
          </a>

          <a class="card card-interactive kpi" routerLink="/notes">
            <div class="kpi-top">
              <span class="kpi-label">Notes</span>
              <span class="kpi-icon kpi-amber">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                </svg>
              </span>
            </div>
            <div class="kpi-val">{{ notes().length }}</div>
            <div class="kpi-sub muted">{{ uniqueTagCount() }} unique tags</div>
          </a>

          <a class="card card-interactive kpi" routerLink="/transcripts">
            <div class="kpi-top">
              <span class="kpi-label">Voice Memos</span>
              <span class="kpi-icon kpi-purple">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                  <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                  <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                </svg>
              </span>
            </div>
            <div class="kpi-val">{{ transcripts().length }}</div>
            <div class="kpi-sub muted">{{ voiceOriginCount() }} converted items</div>
          </a>
        </section>

        <div class="dash-grid">
          <section class="card panel-card">
            <div class="panel-head">
              <div>
                <h2>Due Today & Overdue</h2>
                <p class="muted">Quickly check off urgent tasks</p>
              </div>
              <a class="btn btn-ghost btn-sm" routerLink="/tasks">View all →</a>
            </div>

            @if (urgentTasks().length === 0) {
              <div class="mini-empty muted">Nothing overdue or due today. Nice work!</div>
            } @else {
              <ul class="urgent-list">
                @for (t of urgentTasks(); track t.id) {
                  <li class="urgent-row">
                    <button
                      type="button"
                      class="check-btn"
                      (click)="completeTask(t)"
                      aria-label="Mark task done"
                      title="Mark done"
                    ></button>
                    <div class="urgent-body">
                      <div class="urgent-title">{{ t.title }}</div>
                      <div class="urgent-meta">
                        @if (t.dueAt) {
                          <span [class.late]="isLate(t)">
                            {{ isLate(t) ? 'Overdue · ' : '' }}{{ t.dueAt | date: 'EEE d MMM, h:mm a' }}
                          </span>
                        }
                      </div>
                    </div>
                  </li>
                }
              </ul>
            }
          </section>

          <section class="card panel-card">
            <div class="panel-head">
              <div>
                <h2>7-Day Capture Activity</h2>
                <p class="muted">Tasks, notes & voice memos created</p>
              </div>
            </div>

            <div class="chart">
              @for (bar of weeklyActivity(); track bar.label) {
                <div class="chart-col" [title]="bar.label + ': ' + bar.total + ' items'">
                  <div class="bar-wrap">
                    <div class="bar-fill" [style.height.%]="bar.heightPct">
                      @if (bar.total > 0) {
                        <span class="bar-num">{{ bar.total }}</span>
                      }
                    </div>
                  </div>
                  <span class="bar-label">{{ bar.label }}</span>
                </div>
              }
            </div>
          </section>
        </div>

        <div class="dash-grid" style="margin-top: 16px;">
          <section class="card panel-card">
            <div class="panel-head">
              <div>
                <h2>Top Note Tags</h2>
                <p class="muted">Click any tag to filter your notes</p>
              </div>
              <a class="btn btn-ghost btn-sm" routerLink="/notes">All notes →</a>
            </div>

            @if (topTags().length === 0) {
              <div class="mini-empty muted">No tags yet.</div>
            } @else {
              <div class="tag-cloud">
                @for (tg of topTags(); track tg.name) {
                  <a class="tag-stat" routerLink="/notes" [queryParams]="{ tag: tg.name }">
                    <span>#{{ tg.name }}</span>
                    <span class="tag-count">{{ tg.count }}</span>
                  </a>
                }
              </div>
            }
          </section>

          <section class="card panel-card">
            <div class="panel-head">
              <div>
                <h2>Recent Transcripts</h2>
                <p class="muted">Latest Whisper voice captures</p>
              </div>
              <a class="btn btn-ghost btn-sm" routerLink="/transcripts">View all →</a>
            </div>

            @if (recentTranscripts().length === 0) {
              <div class="mini-empty muted">No voice transcripts recorded yet.</div>
            } @else {
              <ul class="tr-list">
                @for (tr of recentTranscripts(); track tr.id) {
                  <li class="tr-row">
                    <div class="tr-text">“{{ tr.transcript || 'Empty transcript' }}”</div>
                    <div class="tr-meta">
                      <span class="muted">{{ tr.createdAt | date: 'd MMM, h:mm a' }}</span>
                      <span class="muted">· {{ tr.status }}</span>
                    </div>
                  </li>
                }
              </ul>
            }
          </section>
        </div>
      }
    </main>
  `,
  styles: `
    .hero {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 16px;
      flex-wrap: wrap;
      margin-bottom: 22px;
    }

    .hero p { margin: 0; font-size: 0.9rem; }

    .hero-actions {
      display: flex;
      gap: 10px;
      flex-wrap: wrap;
    }

    .error-banner { margin-bottom: 16px; }

    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 12px;
      margin-bottom: 16px;
    }

    .kpi-skel { height: 112px; }

    .kpi {
      padding: 16px 18px;
      text-decoration: none;
      color: inherit;
      display: grid;
      gap: 8px;
    }

    .kpi-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .kpi-label {
      font-size: 0.8rem;
      font-weight: 600;
      color: var(--muted);
    }

    .kpi-icon {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      display: grid;
      place-items: center;
    }
    .kpi-indigo { background: var(--accent-soft); color: var(--accent); }
    .kpi-green { background: var(--success-soft); color: var(--success); }
    .kpi-amber { background: var(--warn-soft); color: var(--warn); }
    .kpi-purple { background: rgba(168, 85, 247, 0.14); color: #a855f7; }

    .kpi-val {
      font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
      font-size: 1.7rem;
      font-weight: 700;
      line-height: 1.1;
    }

    .kpi-sub { font-size: 0.8rem; }
    .late { color: var(--danger); font-weight: 600; }

    .progress-track {
      height: 6px;
      border-radius: 999px;
      background: var(--surface-subtle);
      overflow: hidden;
      margin-top: 4px;
    }
    .progress-fill {
      height: 100%;
      border-radius: 999px;
      background: var(--success);
      transition: width 0.35s ease;
    }

    .dash-grid {
      display: grid;
      grid-template-columns: 1.1fr 0.9fr;
      gap: 16px;
    }

    .panel-card {
      padding: 18px 20px;
      display: flex;
      flex-direction: column;
      gap: 14px;
    }

    .panel-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
    }
    .panel-head p { margin: 2px 0 0; font-size: 0.82rem; }

    .mini-empty {
      padding: 24px 0;
      text-align: center;
      font-size: 0.88rem;
    }

    .urgent-list, .tr-list {
      list-style: none;
      margin: 0;
      padding: 0;
      display: grid;
      gap: 10px;
    }

    .urgent-row {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
    }

    .check-btn {
      width: 20px;
      height: 20px;
      border-radius: 50%;
      border: 2px solid var(--border-strong);
      background: transparent;
      cursor: pointer;
      flex-shrink: 0;
      transition: border-color 0.15s, background-color 0.15s;
    }
    .check-btn:hover {
      border-color: var(--success);
      background: var(--success-soft);
    }

    .urgent-body { min-width: 0; }
    .urgent-title { font-weight: 500; font-size: 0.9rem; overflow-wrap: anywhere; }
    .urgent-meta { font-size: 0.78rem; color: var(--muted); margin-top: 2px; }

    .chart {
      display: grid;
      grid-template-columns: repeat(7, 1fr);
      gap: 10px;
      align-items: end;
      height: 150px;
      padding-top: 16px;
    }

    .chart-col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      height: 100%;
    }

    .bar-wrap {
      flex: 1;
      width: 100%;
      max-width: 34px;
      display: flex;
      align-items: flex-end;
      background: var(--surface-subtle);
      border-radius: 8px;
      overflow: hidden;
    }

    .bar-fill {
      width: 100%;
      min-height: 4px;
      border-radius: 8px 8px 0 0;
      background: var(--accent-gradient);
      display: flex;
      justify-content: center;
      align-items: flex-start;
      padding-top: 4px;
      transition: height 0.35s ease;
    }

    .bar-num {
      font-size: 0.68rem;
      font-weight: 700;
      color: #fff;
    }

    .bar-label {
      font-size: 0.74rem;
      color: var(--muted);
      font-weight: 500;
    }

    .tag-cloud {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
    }

    .tag-stat {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 11px;
      border-radius: 999px;
      background: var(--accent-soft);
      color: var(--accent);
      text-decoration: none;
      font-size: 0.82rem;
      font-weight: 600;
      transition: filter 0.15s;
    }
    .tag-stat:hover { filter: brightness(0.92); }
    .tag-count {
      padding: 0 6px;
      border-radius: 999px;
      background: var(--surface);
      color: var(--text);
      font-size: 0.72rem;
    }

    .tr-row {
      padding: 10px 12px;
      border-radius: 10px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
    }

    .tr-text {
      font-size: 0.86rem;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .tr-meta {
      margin-top: 4px;
      font-size: 0.76rem;
    }

    @media (max-width: 780px) {
      .kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
      .dash-grid { grid-template-columns: 1fr; }
    }
  `
})
export class OverviewComponent implements OnInit {
  private tasksApi = inject(TasksService);
  private notesApi = inject(NotesService);
  private ui = inject(UiService);

  tasks = signal<TaskDto[]>([]);
  notes = signal<NoteDto[]>([]);
  transcripts = signal<TranscriptDto[]>([]);
  loading = signal(true);
  error = signal('');

  todayLabel = new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' });

  greeting = computed(() => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  });

  activeCount = computed(() => this.tasks().filter(t => t.status === 'Pending' || t.status === 'Snoozed').length);

  overdueCount = computed(() =>
    this.tasks().filter(t => this.isLate(t)).length
  );

  completionRate = computed(() => {
    const total = this.tasks().length;
    if (total === 0) return 0;
    const done = this.tasks().filter(t => t.status === 'Done').length;
    return Math.round((done / total) * 100);
  });

  uniqueTagCount = computed(() => {
    const set = new Set(
      this.notes().flatMap(n => n.tags.split(',').map(t => t.trim()).filter(Boolean))
    );
    return set.size;
  });

  voiceOriginCount = computed(() =>
    this.tasks().filter(t => t.voiceInputId !== null).length +
    this.notes().filter(n => n.voiceInputId !== null).length
  );

  urgentTasks = computed(() => {
    const now = new Date();
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime();
    return this.tasks()
      .filter(t => (t.status === 'Pending' || t.status === 'Snoozed') && !!t.dueAt && new Date(t.dueAt).getTime() < endOfToday)
      .sort((a, b) => new Date(a.dueAt!).getTime() - new Date(b.dueAt!).getTime())
      .slice(0, 5);
  });

  topTags = computed(() => {
    const counts = new Map<string, number>();
    for (const n of this.notes()) {
      for (const raw of n.tags.split(',')) {
        const tag = raw.trim();
        if (tag) counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([name, count]) => ({ name, count }));
  });

  recentTranscripts = computed(() =>
    [...this.transcripts()]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, 3)
  );

  weeklyActivity = computed(() => {
    const days: { key: string; label: string; total: number }[] = [];
    const now = new Date();
    for (let i = 6; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const label = d.toLocaleDateString(undefined, { weekday: 'short' });
      days.push({ key, label, total: 0 });
    }

    const bucket = new Map(days.map(d => [d.key, d]));
    const countDate = (iso: string) => {
      const d = new Date(iso);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const item = bucket.get(key);
      if (item) item.total++;
    };

    for (const t of this.tasks()) countDate(t.createdAt);
    for (const n of this.notes()) countDate(n.createdAt);
    for (const tr of this.transcripts()) countDate(tr.createdAt);

    const max = Math.max(1, ...days.map(d => d.total));
    return days.map(d => ({
      ...d,
      heightPct: d.total === 0 ? 4 : Math.max(18, Math.round((d.total / max) * 100))
    }));
  });

  ngOnInit() {
    forkJoin({
      tasks: this.tasksApi.list(),
      notes: this.notesApi.list(),
      transcripts: this.notesApi.transcripts()
    }).subscribe({
      next: res => {
        this.tasks.set(res.tasks);
        this.notes.set(res.notes);
        this.transcripts.set(res.transcripts);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
        this.error.set('Could not load dashboard summary.');
      }
    });
  }

  completeTask(t: TaskDto) {
    this.tasksApi.update(t, { status: 'Done' }).subscribe({
      next: updated => {
        this.tasks.update(list => list.map(x => x.id === updated.id ? updated : x));
        this.ui.toast('Task completed');
      },
      error: () => this.ui.toast('Could not update task (it may have changed elsewhere)', 'error')
    });
  }

  exportAll() {
    this.ui.exportWorkspaceMarkdown(this.tasks(), this.notes(), this.transcripts());
  }

  isLate(t: TaskDto) {
    return (t.status === 'Pending' || t.status === 'Snoozed')
      && !!t.dueAt && new Date(t.dueAt).getTime() < Date.now();
  }
}