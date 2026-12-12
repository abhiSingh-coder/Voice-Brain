import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-login',
  imports: [FormsModule],
  template: `
    <main>
      <div class="card panel">
        <div class="head">
          <span class="dot"></span>
          <h1>VoiceBrain</h1>
          <p class="muted">Sign in to see your tasks and notes</p>
        </div>
        <form (ngSubmit)="submit()">
          <label>Username
            <input name="username" [(ngModel)]="username" required autocomplete="username" />
          </label>
          <label>Password
            <input name="password" type="password" [(ngModel)]="password" required autocomplete="current-password" />
          </label>
          @if (error()) { <div class="alert alert-error">{{ error() }}</div> }
          <button class="btn btn-primary" type="submit" [disabled]="busy() || !username || !password">
            {{ busy() ? 'Signing in...' : 'Sign in' }}
          </button>
        </form>
      </div>
    </main>
  `,
  styles: `
    main { min-height: 100vh; display: grid; place-items: center; padding: 20px; }
    .panel { width: 100%; max-width: 360px; padding: 32px; }
    .head { text-align: center; margin-bottom: 24px; }
    .head p { margin: 0; font-size: 0.9rem; }
    .dot { display: inline-block; width: 14px; height: 14px; border-radius: 50%; background: var(--accent); margin-bottom: 10px; }
    form { display: grid; gap: 16px; }
    .btn-primary { padding: 10px; }
  `
})
export class LoginComponent {
  private auth = inject(AuthService);
  private router = inject(Router);

  username = '';
  password = '';
  busy = signal(false);
  error = signal('');

  submit() {
    this.busy.set(true);
    this.error.set('');
    this.auth.login(this.username, this.password).subscribe({
      next: () => this.router.navigate(['/tasks']),
      error: e => {
        this.busy.set(false);
        this.error.set(e.status === 429 ? 'Too many attempts. Wait a minute.'
          : e.status === 401 ? 'Wrong username or password.'
          : 'Cannot reach the server.');
      }
    });
  }
}