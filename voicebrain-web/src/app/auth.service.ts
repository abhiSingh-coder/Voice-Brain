import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { API_URL } from './config';

interface LoginResponse { token: string; expiresAt: string; }

const TOKEN = 'vb_token';
const EXPIRES = 'vb_expires';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private http = inject(HttpClient);
  private router = inject(Router);

  session = signal(this.isLoggedIn());

  login(username: string, password: string) {
    return this.http
      .post<LoginResponse>(`${API_URL}/auth/login`, { username, password })
      .pipe(tap(r => {
        localStorage.setItem(TOKEN, r.token);
        localStorage.setItem(EXPIRES, r.expiresAt);
        this.session.set(true);
      }));
  }

  logout() {
    localStorage.removeItem(TOKEN);
    localStorage.removeItem(EXPIRES);
    this.session.set(false);
    this.router.navigate(['/login']);
  }

  get token(): string | null {
    return localStorage.getItem(TOKEN);
  }

  isLoggedIn(): boolean {
    const exp = localStorage.getItem(EXPIRES);
    return !!localStorage.getItem(TOKEN) && !!exp && new Date(exp).getTime() > Date.now();
  }
}