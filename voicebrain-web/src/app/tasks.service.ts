import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './config';

export type TaskStatus = 'Pending' | 'Snoozed' | 'Done' | 'Missed';

export interface TaskDto {
    id: number;
    title: string;
    dueAt: string | null;
    status: TaskStatus;
    createdAt: string;
    rowVersion: string;
    voiceInputId: number | null;
}

@Injectable({ providedIn: 'root' })
export class TasksService {
    private http = inject(HttpClient);
    private url = `${API_URL}/tasks`;

    list(status?: string, q?: string) {
        let params = new HttpParams();
        if (status) params = params.set('status', status);
        if (q) params = params.set('q', q);
        return this.http.get<TaskDto[]>(this.url, { params });
    }

    get(id: number) {
        return this.http.get<TaskDto>(`${this.url}/${id}`);
    }

    create(title: string, dueAt: string | null) {
        return this.http.post<TaskDto>(this.url, { title, dueAt });
    }

    // sends the rowVersion the page loaded; the API answers 409 if it is stale
    update(t: TaskDto, changes: Partial<Pick<TaskDto, 'title' | 'dueAt' | 'status'>>) {
        return this.http.put<TaskDto>(`${this.url}/${t.id}`, {
            title: changes.title ?? t.title,
            dueAt: changes.dueAt !== undefined ? changes.dueAt : t.dueAt,
            status: changes.status ?? t.status,
            rowVersion: t.rowVersion
        });
    }

    remove(id: number) {
        return this.http.delete<void>(`${this.url}/${id}`);
    }
}