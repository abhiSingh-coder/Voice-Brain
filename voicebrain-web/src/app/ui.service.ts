import { Injectable, inject, signal } from '@angular/core';
import { NoteDto, NotesService, TranscriptDto } from './notes.service';
import { TaskDto } from './tasks.service';

export type ThemeMode = 'light' | 'dark';

export interface ToastItem {
  id: number;
  message: string;
  type: 'success' | 'error' | 'info';
}

export interface ConfirmOptions {
  title: string;
  message: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
}

interface ConfirmState extends ConfirmOptions {
  resolve: (result: boolean) => void;
}

export interface VoicePreviewState {
  id: number;
  loading: boolean;
  transcript: TranscriptDto | null;
  error: string;
}

const THEME_KEY = 'vb_theme';

@Injectable({ providedIn: 'root' })
export class UiService {
  private notesApi = inject(NotesService);

  theme = signal<ThemeMode>(this.readInitialTheme());
  toasts = signal<ToastItem[]>([]);
  confirmState = signal<ConfirmState | null>(null);
  commandOpen = signal(false);
  voicePreview = signal<VoicePreviewState | null>(null);

  private nextId = 1;
  private transcriptCache: TranscriptDto[] | null = null;

  constructor() {
    this.applyTheme(this.theme());
  }

  toggleTheme() {
    const next: ThemeMode = this.theme() === 'dark' ? 'light' : 'dark';
    this.theme.set(next);
    localStorage.setItem(THEME_KEY, next);
    this.applyTheme(next);
  }

  toast(message: string, type: ToastItem['type'] = 'success', duration = 3200) {
    const id = this.nextId++;
    this.toasts.update(list => [...list, { id, message, type }]);
    setTimeout(() => this.dismissToast(id), duration);
  }

  dismissToast(id: number) {
    this.toasts.update(list => list.filter(t => t.id !== id));
  }

  confirm(options: ConfirmOptions): Promise<boolean> {
    return new Promise(resolve => {
      this.confirmState.set({
        confirmText: 'Confirm',
        cancelText: 'Cancel',
        danger: false,
        ...options,
        resolve
      });
    });
  }

  resolveConfirm(result: boolean) {
    const state = this.confirmState();
    if (!state) return;
    this.confirmState.set(null);
    state.resolve(result);
  }

  openCommandPalette() {
    this.commandOpen.set(true);
  }

  closeCommandPalette() {
    this.commandOpen.set(false);
  }

  previewTranscript(voiceInputId: number) {
    const cached = this.transcriptCache?.find(t => t.id === voiceInputId) ?? null;
    if (cached) {
      this.voicePreview.set({ id: voiceInputId, loading: false, transcript: cached, error: '' });
      return;
    }

    this.voicePreview.set({ id: voiceInputId, loading: true, transcript: null, error: '' });
    this.notesApi.transcripts().subscribe({
      next: list => {
        this.transcriptCache = list;
        const found = list.find(t => t.id === voiceInputId) ?? null;
        this.voicePreview.set({
          id: voiceInputId,
          loading: false,
          transcript: found,
          error: found ? '' : `Transcript #${voiceInputId} was not found.`
        });
      },
      error: () => {
        this.voicePreview.set({
          id: voiceInputId,
          loading: false,
          transcript: null,
          error: 'Could not load the original transcript.'
        });
      }
    });
  }

  closeVoicePreview() {
    this.voicePreview.set(null);
  }

  downloadMarkdown(filename: string, content: string) {
    const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  exportWorkspaceMarkdown(tasks: TaskDto[], notes: NoteDto[], transcripts: TranscriptDto[]) {
    const lines: string[] = [
      `# VoiceBrain Export`,
      `_Exported on ${new Date().toLocaleString()}_`,
      '',
      `## Tasks (${tasks.length})`
    ];

    if (tasks.length === 0) {
      lines.push('_No tasks._');
    } else {
      for (const t of tasks) {
        const mark = t.status === 'Done' ? 'x' : ' ';
        const due = t.dueAt ? ` — due ${new Date(t.dueAt).toLocaleString()}` : '';
        lines.push(`- [${mark}] ${t.title} _(${t.status}${due})_`);
      }
    }

    lines.push('', `## Notes (${notes.length})`);
    if (notes.length === 0) {
      lines.push('_No notes._');
    } else {
      for (const n of notes) {
        const tags = n.tags
          .split(',')
          .map(x => x.trim())
          .filter(Boolean)
          .map(x => `#${x}`)
          .join(' ');
        lines.push(`### ${new Date(n.createdAt).toLocaleDateString()}${tags ? ' · ' + tags : ''}`);
        lines.push(n.text, '');
      }
    }

    lines.push('', `## Transcripts (${transcripts.length})`);
    if (transcripts.length === 0) {
      lines.push('_No transcripts._');
    } else {
      for (const tr of transcripts) {
        lines.push(`- **${tr.status}** (${new Date(tr.createdAt).toLocaleString()}): ${tr.transcript ?? '(empty)'}`);
      }
    }

    const stamp = new Date().toISOString().slice(0, 10);
    this.downloadMarkdown(`voicebrain-export-${stamp}.md`, lines.join('\n'));
    this.toast('Workspace exported as Markdown');
  }

  private readInitialTheme(): ThemeMode {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  private applyTheme(mode: ThemeMode) {
    document.documentElement.setAttribute('data-theme', mode);
  }
}