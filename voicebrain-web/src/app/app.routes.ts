import { Routes } from '@angular/router';
import { authGuard } from './auth.guard';
import { LoginComponent } from './login';
import { TasksComponent } from './tasks';
import { NotesComponent } from './notes';
import { TranscriptsComponent } from './transcripts';

export const routes: Routes = [
  { path: 'login', component: LoginComponent },
  { path: 'tasks', component: TasksComponent, canActivate: [authGuard] },
  { path: 'notes', component: NotesComponent, canActivate: [authGuard] },
  { path: 'transcripts', component: TranscriptsComponent, canActivate: [authGuard] },
  { path: '', pathMatch: 'full', redirectTo: 'tasks' },
  { path: '**', redirectTo: 'tasks' }
];