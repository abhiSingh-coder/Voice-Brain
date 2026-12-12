import { Component, ElementRef, HostListener, OnInit, ViewChild, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, of } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { AuthService } from './auth.service';
import { NoteDto, NotesService, TranscriptDto } from './notes.service';
import { TaskDto, TasksService } from './tasks.service';
import { UiService } from './ui.service';

interface PaletteEntry {
  id: string;
  group: 'Action' | 'Task' | 'Note' | 'Transcript';
  title: string;
  subtitle?: string;
  shortcut?: string;
  run: () => void;
}

@Component({
  selector: 'app-command-palette',
  imports: [FormsModule],
  template: `
    <div class="backdrop palette-backdrop" (click)="ui.closeCommandPalette()">
      <div class="card palette" (click)="$event.stopPropagation()" role="dialog" aria-modal="true" aria-label="Command palette">
        <div class="palette-input-row">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <circle cx="11" cy="11" r="8" />
            <line x1="21" y1="21" x2="16.65" y2="16.65" />
          </svg>
          <input
            #searchInput
            name="paletteQuery"
            [ngModel]="query()"
            (ngModelChange)="onQuery($event)"
            placeholder="Search tasks, notes, transcripts or run a command..."
            autocomplete="off"
          />
          <kbd class="kbd">ESC</kbd>
        </div>

        <div class="palette-results">
          @if (loading()) {
            <div class="palette-empty muted">Loading your workspace...</div>
          } @else if (results().length === 0) {
            <div class="palette-empty muted">No matching commands or items for "{{ query() }}".</div>
          } @else {
            @for (item of results(); track item.id; let i = $index) {
              <button
                type="button"
                class="palette-item"
                [class.active]="activeIndex() === i"
                (mouseenter)="activeIndex.set(i)"
                (click)="execute(item)"
              >
                <span class="group-tag" [class]="'group-' + item.group.toLowerCase()">{{ item.group }}</span>
                <div class="item-text">
                  <div class="item-title">{{ item.title }}</div>
                  @if (item.subtitle) {
                    <div class="item-sub">{{ item.subtitle }}</div>
                  }
                </div>
                @if (item.shortcut) {
                  <kbd class="kbd">{{ item.shortcut }}</kbd>
                }
              </button>
            }
          }
        </div>

        <div class="palette-foot">
          <span><kbd class="kbd">↑</kbd> <kbd class="kbd">↓</kbd> navigate</span>
          <span><kbd class="kbd">↵</kbd> open</span>
          <span><kbd class="kbd">ESC</kbd> close</span>
        </div>
      </div>
    </div>
  `,
  styles: `
    .palette-backdrop {
      align-items: start;
      padding-top: min(14vh, 110px);
    }

    .palette {
      width: 100%;
      max-width: 580px;
      overflow: hidden;
      box-shadow: var(--shadow-lg);
      animation: modalIn 0.16s cubic-bezier(0.16, 1, 0.3, 1);
    }

    .palette-input-row {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 12px 16px;
      border-bottom: 1px solid var(--border);
      color: var(--muted);
    }

    .palette-input-row input {
      border: 0;
      padding: 4px 0;
      background: transparent;
      box-shadow: none !important;
      font-size: 0.96rem;
    }

    .palette-results {
      max-height: 360px;
      overflow-y: auto;
      padding: 8px;
      display: grid;
      gap: 2px;
    }

    .palette-empty {
      padding: 28px 16px;
      text-align: center;
      font-size: 0.88rem;
    }

    .palette-item {
      width: 100%;
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 9px 12px;
      border: 0;
      border-radius: 10px;
      background: transparent;
      color: var(--text);
      font: inherit;
      text-align: left;
      cursor: pointer;
    }

    .palette-item.active { background: var(--accent-soft); }

    .group-tag {
      font-size: 0.7rem;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      padding: 2px 7px;
      border-radius: 6px;
      flex-shrink: 0;
      background: var(--surface-subtle);
      color: var(--muted);
    }
    .group-action { background: var(--accent-soft); color: var(--accent); }
    .group-task { background: var(--success-soft); color: var(--success); }
    .group-note { background: var(--warn-soft); color: var(--warn); }

    .item-text { flex: 1; min-width: 0; }

    .item-title {
      font-size: 0.88rem;
      font-weight: 500;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .item-sub {
      font-size: 0.76rem;
      color: var(--muted);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .palette-foot {
      display: flex;
      gap: 14px;
      padding: 9px 16px;
      border-top: 1px solid var(--border);
      background: var(--surface-subtle);
      font-size: 0.76rem;
      color: var(--muted);
    }

    .kbd {
      display: inline-flex;
      align-items: center;
      padding: 1px 6px;
      border-radius: 5px;
      border: 1px solid var(--border-strong);
      background: var(--surface);
      color: var(--muted);
      font-family: inherit;
      font-size: 0.7rem;
      font-weight: 600;
    }
  `
})
export class CommandPaletteComponent implements OnInit {
  @ViewChild('searchInput') searchInput?: ElementRef<HTMLInputElement>;

  ui = inject(UiService);
  private router = inject(Router);
  private auth = inject(AuthService);
  private tasksApi = inject(TasksService);
  private notesApi = inject(NotesService);

  query = signal('');
  activeIndex = signal(0);
  loading = signal(true);

  private tasks = signal<TaskDto[]>([]);
  private notes = signal<NoteDto[]>([]);
  private transcripts = signal<TranscriptDto[]>([]);

  private baseActions: PaletteEntry[] = [
    {
      id: 'act-new-task',
      group: 'Action',
      title: 'Create new task',
      subtitle: 'Jump to Tasks and open quick composer',
      shortcut: 'N',
      run: () => this.router.navigate(['/tasks'], { queryParams: { new: '1' } })
    },
    {
      id: 'act-new-note',
      group: 'Action',
      title: 'Create new note',
      subtitle: 'Jump to Notes and open editor',
      run: () => this.router.navigate(['/notes'], { queryParams: { new: '1' } })
    },
    {
      id: 'act-go-overview',
      group: 'Action',
      title: 'Go to Overview',
      subtitle: 'Dashboard, stats & 7-day activity',
      run: () => this.router.navigate(['/overview'])
    },
    {
      id: 'act-go-tasks',
      group: 'Action',
      title: 'Go to Tasks',
      subtitle: 'View and manage tasks',
      run: () => this.router.navigate(['/tasks'])
    },
    {
      id: 'act-go-notes',
      group: 'Action',
      title: 'Go to Notes',
      subtitle: 'Browse tagged notes',
      run: () => this.router.navigate(['/notes'])
    },
    {
      id: 'act-go-transcripts',
      group: 'Action',
      title: 'Go to Transcripts',
      subtitle: 'Whisper speech-to-text history',
      run: () => this.router.navigate(['/transcripts'])
    },
    {
      id: 'act-theme',
      group: 'Action',
      title: 'Toggle Light / Dark theme',
      subtitle: 'Switch appearance mode',
      run: () => this.ui.toggleTheme()
    },
    {
      id: 'act-export',
      group: 'Action',
      title: 'Export workspace to Markdown',
      subtitle: 'Download tasks, notes & transcripts (.md)',
      run: () => this.ui.exportWorkspaceMarkdown(this.tasks(), this.notes(), this.transcripts())
    },
    {
      id: 'act-logout',
      group: 'Action',
      title: 'Log out',
      subtitle: 'End current session',
      run: () => this.auth.logout()
    }
  ];

  results = computed<PaletteEntry[]>(() => {
    const q = this.query().trim().toLowerCase();
    if (!q) return this.baseActions;

    const matchedActions = this.baseActions.filter(a =>
      a.title.toLowerCase().includes(q) || (a.subtitle?.toLowerCase().includes(q) ?? false)
    );

    const matchedTasks: PaletteEntry[] = this.tasks()
      .filter(t => t.title.toLowerCase().includes(q))
      .slice(0, 6)
      .map(t => ({
        id: `task-${t.id}`,
        group: 'Task',
        title: t.title,
        subtitle: `${t.status}${t.dueAt ? ' · Due ' + new Date(t.dueAt).toLocaleDateString() : ''}`,
        run: () => this.router.navigate(['/tasks'], { queryParams: { q: t.title } })
      }));

    const matchedNotes: PaletteEntry[] = this.notes()
      .filter(n => n.text.toLowerCase().includes(q) || n.tags.toLowerCase().includes(q))
      .slice(0, 6)
      .map(n => ({
        id: `note-${n.id}`,
        group: 'Note',
        title: n.text.split('\n')[0].slice(0, 90),
        subtitle: n.tags ? `#${n.tags.split(',').map(x => x.trim()).filter(Boolean).join(' #')}` : 'Note',
        run: () => this.router.navigate(['/notes'], { queryParams: { q: this.query().trim() } })
      }));

    const matchedTranscripts: PaletteEntry[] = this.transcripts()
      .filter(tr => (tr.transcript ?? '').toLowerCase().includes(q))
      .slice(0, 5)
      .map(tr => ({
        id: `tr-${tr.id}`,
        group: 'Transcript',
        title: (tr.transcript ?? '').slice(0, 90),
        subtitle: `${tr.status} · ${new Date(tr.createdAt).toLocaleDateString()}`,
        run: () => this.router.navigate(['/transcripts'], { queryParams: { q: this.query().trim() } })
      }));

    return [...matchedActions, ...matchedTasks, ...matchedNotes, ...matchedTranscripts].slice(0, 18);
  });

  ngOnInit() {
    setTimeout(() => this.searchInput?.nativeElement.focus(), 10);

    forkJoin({
      tasks: this.tasksApi.list().pipe(catchError(() => of([]))),
      notes: this.notesApi.list().pipe(catchError(() => of([]))),
      transcripts: this.notesApi.transcripts().pipe(catchError(() => of([])))
    }).subscribe(res => {
      this.tasks.set(res.tasks);
      this.notes.set(res.notes);
      this.transcripts.set(res.transcripts);
      this.loading.set(false);
    });
  }

  onQuery(v: string) {
    this.query.set(v);
    this.activeIndex.set(0);
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(e: KeyboardEvent) {
    const items = this.results();
    if (e.key === 'Escape') {
      e.preventDefault();
      this.ui.closeCommandPalette();
    } else if (e.key === 'ArrowDown' && items.length > 0) {
      e.preventDefault();
      this.activeIndex.update(i => (i + 1) % items.length);
    } else if (e.key === 'ArrowUp' && items.length > 0) {
      e.preventDefault();
      this.activeIndex.update(i => (i - 1 + items.length) % items.length);
    } else if (e.key === 'Enter' && items.length > 0) {
      e.preventDefault();
      const target = items[this.activeIndex()] ?? items[0];
      if (target) this.execute(target);
    }
  }

  execute(entry: PaletteEntry) {
    this.ui.closeCommandPalette();
    entry.run();
  }
}