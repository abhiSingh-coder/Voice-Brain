import { Component, HostListener, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './auth.service';
import { CommandPaletteComponent } from './command-palette';
import { UiService } from './ui.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, DatePipe, CommandPaletteComponent],
  template: `
    @if (auth.session()) {
      <header>
        <div class="bar">
          <a class="brand" routerLink="/overview">
            <span class="logo-mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                <path d="M12 3v18M7 8v8M17 6v12M3 11v2M21 10v4" />
              </svg>
            </span>
            <span class="brand-name">VoiceBrain</span>
          </a>

          <nav aria-label="Primary">
            <a routerLink="/overview" routerLinkActive="active">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <rect x="3" y="3" width="7" height="9" rx="1" />
                <rect x="14" y="3" width="7" height="5" rx="1" />
                <rect x="14" y="12" width="7" height="9" rx="1" />
                <rect x="3" y="16" width="7" height="5" rx="1" />
              </svg>
              <span>Overview</span>
            </a>
            <a routerLink="/tasks" routerLinkActive="active">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 11l3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
              </svg>
              <span>Tasks</span>
            </a>
            <a routerLink="/notes" routerLinkActive="active">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              <span>Notes</span>
            </a>
            <a routerLink="/transcripts" routerLinkActive="active">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3z" />
                <path d="M19 10v2a7 7 0 0 1-14 0v-2" />
                <line x1="12" y1="19" x2="12" y2="22" />
              </svg>
              <span>Transcripts</span>
            </a>
          </nav>

          <div class="header-actions">
            <button
              class="btn btn-sm cmd-trigger"
              type="button"
              (click)="ui.openCommandPalette()"
              title="Command palette (Ctrl+K)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <span class="cmd-label">Search</span>
              <kbd class="cmd-kbd">⌘K</kbd>
            </button>

            <button
              class="btn btn-ghost btn-icon"
              type="button"
              (click)="ui.toggleTheme()"
              [attr.aria-label]="ui.theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
              [title]="ui.theme() === 'dark' ? 'Light mode' : 'Dark mode'"
            >
              @if (ui.theme() === 'dark') {
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <circle cx="12" cy="12" r="4" />
                  <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
                </svg>
              } @else {
                <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                  <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
                </svg>
              }
            </button>

            <button class="btn btn-sm logout-btn" type="button" (click)="auth.logout()" title="Log out">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" y1="12" x2="9" y2="12" />
              </svg>
              <span class="logout-label">Log out</span>
            </button>
          </div>
        </div>
      </header>
    }

    <router-outlet />

    @if (ui.commandOpen() && auth.session()) {
      <app-command-palette />
    }

    @if (ui.voicePreview(); as vp) {
      <div class="backdrop" (click)="ui.closeVoicePreview()">
        <div class="card modal voice-modal" (click)="$event.stopPropagation()" role="dialog" aria-modal="true">
          <div class="modal-head">
            <div class="voice-modal-title">
              <span class="voice-badge">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                  <path d="M12 3v18M7 8v8M17 6v12M3 11v2M21 10v4" />
                </svg>
              </span>
              <h2>Original Voice Transcript</h2>
            </div>
            <button type="button" class="btn btn-ghost btn-icon" (click)="ui.closeVoicePreview()" aria-label="Close">×</button>
          </div>

          @if (vp.loading) {
            <div class="skeleton-card" style="height: 82px;"></div>
          } @else if (vp.error) {
            <div class="alert alert-error">{{ vp.error }}</div>
          } @else if (vp.transcript; as tr) {
            <div class="voice-quote">“{{ tr.transcript || 'Empty transcript' }}”</div>
            <div class="voice-meta">
              <span [class]="'badge ' + voiceBadgeClass(tr.status)">{{ tr.status }}</span>
              <span class="muted">{{ tr.createdAt | date: 'EEE d MMM, h:mm a' }}</span>
            </div>
          }
        </div>
      </div>
    }

    @if (ui.confirmState(); as c) {
      <div class="backdrop" (click)="ui.resolveConfirm(false)">
        <div class="card modal confirm-modal" (click)="$event.stopPropagation()" role="alertdialog" aria-modal="true">
          <h2>{{ c.title }}</h2>
          <p class="confirm-msg">{{ c.message }}</p>
          <div class="confirm-actions">
            <button type="button" class="btn" (click)="ui.resolveConfirm(false)">{{ c.cancelText }}</button>
            <button
              type="button"
              class="btn"
              [class.btn-danger-solid]="c.danger"
              [class.btn-primary]="!c.danger"
              (click)="ui.resolveConfirm(true)"
            >
              {{ c.confirmText }}
            </button>
          </div>
        </div>
      </div>
    }

    @if (ui.toasts().length > 0) {
      <div class="toast-stack" aria-live="polite">
        @for (t of ui.toasts(); track t.id) {
          <div class="card toast" [class]="'toast toast-' + t.type" (click)="ui.dismissToast(t.id)">
            <span class="toast-dot"></span>
            <span>{{ t.message }}</span>
          </div>
        }
      </div>
    }
  `,
  styles: `
    header {
      position: sticky;
      top: 0;
      z-index: 30;
      background: var(--surface-glass);
      backdrop-filter: blur(14px);
      -webkit-backdrop-filter: blur(14px);
      border-bottom: 1px solid var(--border);
    }

    .bar {
      max-width: 960px;
      margin: 0 auto;
      padding: 0 20px;
      height: 60px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
    }

    .brand {
      display: flex;
      align-items: center;
      gap: 10px;
      font-family: 'Plus Jakarta Sans', 'Inter', sans-serif;
      font-weight: 700;
      font-size: 1.05rem;
      letter-spacing: -0.02em;
      color: var(--text);
      text-decoration: none;
      flex-shrink: 0;
    }

    .logo-mark {
      width: 32px;
      height: 32px;
      border-radius: 10px;
      background: var(--accent-gradient);
      color: #fff;
      display: grid;
      place-items: center;
      box-shadow: 0 3px 10px rgba(79, 70, 229, 0.28);
    }

    nav {
      display: flex;
      align-items: center;
      gap: 3px;
      padding: 4px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 12px;
    }

    nav a {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 6px 11px;
      border-radius: 8px;
      color: var(--muted);
      text-decoration: none;
      font-size: 0.84rem;
      font-weight: 500;
      transition: background-color 0.15s, color 0.15s, box-shadow 0.15s;
    }

    nav a:hover { color: var(--text); }

    nav a.active {
      background: var(--surface);
      color: var(--accent);
      font-weight: 600;
      box-shadow: var(--shadow-sm);
    }

    .header-actions {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }

    .cmd-trigger {
      color: var(--muted);
      padding: 5px 10px;
    }

    .cmd-kbd {
      font-family: inherit;
      font-size: 0.7rem;
      font-weight: 600;
      padding: 1px 5px;
      border-radius: 5px;
      border: 1px solid var(--border-strong);
      background: var(--surface-subtle);
      color: var(--muted);
    }

    .voice-modal { max-width: 480px; }

    .voice-modal-title {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .voice-badge {
      width: 30px;
      height: 30px;
      border-radius: 9px;
      background: var(--accent-soft);
      color: var(--accent);
      display: grid;
      place-items: center;
    }

    .voice-quote {
      padding: 14px 16px;
      border-radius: 10px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      font-size: 0.94rem;
      line-height: 1.6;
    }

    .voice-meta {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 0.82rem;
    }

    .confirm-modal {
      max-width: 400px;
      gap: 12px;
    }

    .confirm-msg {
      margin: 0;
      color: var(--muted);
      font-size: 0.92rem;
    }

    .confirm-actions {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 6px;
    }

    .toast-stack {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 60;
      display: grid;
      gap: 8px;
      max-width: 340px;
    }

    .toast {
      display: flex;
      align-items: center;
      gap: 10px;
      padding: 11px 15px;
      font-size: 0.86rem;
      font-weight: 500;
      box-shadow: var(--shadow-lg);
      cursor: pointer;
      animation: modalIn 0.18s ease-out;
    }

    .toast-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
      background: var(--accent);
    }
    .toast-success .toast-dot { background: var(--success); }
    .toast-error .toast-dot { background: var(--danger); }

    @media (max-width: 820px) {
      .brand-name, .logout-label, .cmd-label, .cmd-kbd {
        display: none;
      }
      .bar { padding: 0 12px; }
    }

    @media (max-width: 560px) {
      nav a span { display: none; }
      nav a { padding: 7px 11px; }
    }
  `
})
export class App {
  auth = inject(AuthService);
  ui = inject(UiService);

  voiceBadgeClass(status: string): string {
    return status === 'Confirmed' ? 'badge-done'
      : status === 'Failed' ? 'badge-missed'
      : status === 'Structured' ? 'badge-pending'
      : '';
  }

  @HostListener('document:keydown', ['$event'])
  onGlobalKeydown(e: KeyboardEvent) {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
      if (!this.auth.session()) return;
      e.preventDefault();
      this.ui.commandOpen.update(v => !v);
      return;
    }

    if (e.key === 'Escape') {
      if (this.ui.confirmState()) this.ui.resolveConfirm(false);
      else if (this.ui.voicePreview()) this.ui.closeVoicePreview();
    }
  }
}