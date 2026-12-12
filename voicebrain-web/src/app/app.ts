import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { AuthService } from './auth.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    @if (auth.session()) {
      <header>
        <div class="bar">
          <a class="brand" routerLink="/tasks">
            <span class="dot"></span> VoiceBrain
          </a>
          <nav>
            <a routerLink="/tasks" routerLinkActive="active">Tasks</a>
            <a routerLink="/notes" routerLinkActive="active">Notes</a>
            <a routerLink="/transcripts" routerLinkActive="active">Transcripts</a>
          </nav>
          <button class="btn btn-sm" (click)="auth.logout()">Log out</button>
        </div>
      </header>
    }
    <router-outlet />
  `,
  styles: `
    header { background: var(--surface); border-bottom: 1px solid var(--border); }
    .bar {
      max-width: 880px; margin: 0 auto; padding: 0 20px; height: 56px;
      display: flex; align-items: center; gap: 28px;
    }
    .brand { display: flex; align-items: center; gap: 8px; font-weight: 600; color: var(--text); text-decoration: none; }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: var(--accent); }
    nav { display: flex; gap: 4px; flex: 1; }
    nav a {
      padding: 6px 12px; border-radius: 8px; color: var(--muted);
      text-decoration: none; font-weight: 500;
    }
    nav a:hover { background: var(--bg); color: var(--text); }
    nav a.active { background: var(--accent-soft); color: var(--accent); }
  `
})
export class App {
  auth = inject(AuthService);
}