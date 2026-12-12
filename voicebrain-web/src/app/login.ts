import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';
import { UiService } from './ui.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <main>
      <button
        class="btn btn-ghost btn-icon theme-corner"
        type="button"
        (click)="ui.toggleTheme()"
        [attr.aria-label]="ui.theme() === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'"
      >
        @if (ui.theme() === 'dark') {
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        } @else {
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        }
      </button>

      <div class="card panel">
        <div class="head">
          <div class="emblem">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
              <path d="M12 3v18M7 8v8M17 6v12M3 11v2M21 10v4" />
            </svg>
          </div>
          <h1>VoiceBrain</h1>
          <p class="muted">Turn voice notes into structured tasks, notes & transcripts</p>
        </div>

        <form (ngSubmit)="submit()">
          <label>Username
            <input name="username" [(ngModel)]="username" required autocomplete="username" placeholder="Enter your username" />
          </label>

          <label>Password
            <div class="pw-wrap">
              <input
                name="password"
                [type]="showPw() ? 'text' : 'password'"
                [(ngModel)]="password"
                required
                autocomplete="current-password"
                placeholder="Enter your password"
              />
              <button
                type="button"
                class="pw-toggle"
                (click)="showPw.set(!showPw())"
                [attr.aria-label]="showPw() ? 'Hide password' : 'Show password'"
              >
                @if (showPw()) {
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                    <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                    <line x1="1" y1="1" x2="23" y2="23" />
                  </svg>
                } @else {
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                    <circle cx="12" cy="12" r="3" />
                  </svg>
                }
              </button>
            </div>
          </label>

          @if (error()) {
            <div class="alert alert-error">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">
                <circle cx="12" cy="12" r="10" />
                <line x1="12" y1="8" x2="12" y2="12" />
                <line x1="12" y1="16" x2="12.01" y2="16" />
              </svg>
              <span>{{ error() }}</span>
            </div>
          }

          <button class="btn btn-primary submit-btn" type="submit" [disabled]="busy() || !username || !password">
            @if (busy()) {
              <span class="spinner"></span>
              <span>Signing in...</span>
            } @else {
              <span>Sign in</span>
            }
          </button>
        </form>

        <div class="features">
          <span>Tasks</span>
          <span>•</span>
          <span>Smart Notes</span>
          <span>•</span>
          <span>Whisper Transcripts</span>
        </div>
      </div>
    </main>
  `,
  styles: `
    main {
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 20px;
      position: relative;
    }

    .theme-corner {
      position: fixed;
      top: 18px;
      right: 18px;
    }

    .panel {
      width: 100%;
      max-width: 400px;
      padding: 36px 32px 28px;
      box-shadow: var(--shadow-lg);
      animation: modalIn 0.25s ease-out;
    }

    .head {
      text-align: center;
      margin-bottom: 26px;
    }

    .emblem {
      width: 52px;
      height: 52px;
      margin: 0 auto 14px;
      border-radius: 16px;
      background: var(--accent-gradient);
      color: #fff;
      display: grid;
      place-items: center;
      box-shadow: 0 8px 22px rgba(79, 70, 229, 0.32);
    }

    .head h1 {
      font-size: 1.55rem;
      margin-bottom: 6px;
    }

    .head p {
      margin: 0;
      font-size: 0.88rem;
      line-height: 1.45;
    }

    form {
      display: grid;
      gap: 16px;
    }

    .pw-wrap {
      position: relative;
      display: flex;
      align-items: center;
    }

    .pw-wrap input {
      padding-right: 40px;
    }

    .pw-toggle {
      position: absolute;
      right: 8px;
      width: 28px;
      height: 28px;
      display: grid;
      place-items: center;
      border: 0;
      border-radius: 6px;
      background: transparent;
      color: var(--muted);
      cursor: pointer;
    }
    .pw-toggle:hover {
      background: var(--surface-subtle);
      color: var(--text);
    }

    .submit-btn {
      padding: 11px;
      margin-top: 4px;
      font-size: 0.92rem;
    }

    .spinner {
      width: 15px;
      height: 15px;
      border: 2px solid rgba(255, 255, 255, 0.35);
      border-top-color: #fff;
      border-radius: 50%;
      animation: spin 0.7s linear infinite;
    }

    .features {
      display: flex;
      justify-content: center;
      gap: 8px;
      margin-top: 22px;
      padding-top: 18px;
      border-top: 1px solid var(--border);
      font-size: 0.78rem;
      color: var(--muted);
    }

    @keyframes spin {
      to { transform: rotate(360deg); }
    }
  `
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);
  ui = inject(UiService);

  username = '';
  password = '';
  showPw = signal(false);
  busy = signal(false);
  error = signal('');

  submit() {
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username, this.password).subscribe({
      next: () => this.router.navigate(['/overview']),
      error: e => {
        this.busy.set(false);
        this.error.set(
          e.status === 429 ? 'Too many attempts. Wait a minute.'
          : e.status === 401 ? 'Wrong username or password.'
          : 'Cannot reach the server.'
        );
      }
    });
  }
}