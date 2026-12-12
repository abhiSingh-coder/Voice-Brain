import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { API_URL } from './config';

export interface NoteDto {
  id: number;
  text: string;
  tags: string;            // comma-separated, e.g. "idea,api"
  createdAt: string;
  voiceInputId: number | null;
}

export interface TranscriptDto {
  id: number;
  transcript: string | null;
  status: string;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class NotesService {
  private http = inject(HttpClient);

  list(q?: string) {
    let params = new HttpParams();
    if (q) params = params.set('q', q);
    return this.http.get<NoteDto[]>(`${API_URL}/notes`, { params });
  }

  create(text: string, tags: string) {
    return this.http.post<NoteDto>(`${API_URL}/notes`, { text, tags });
  }

  update(id: number, text: string, tags: string) {
    return this.http.put<NoteDto>(`${API_URL}/notes/${id}`, { text, tags });
  }

  remove(id: number) {
    return this.http.delete<void>(`${API_URL}/notes/${id}`);
  }

  transcripts(q?: string) {
    let params = new HttpParams();
    if (q) params = params.set('q', q);
    return this.http.get<TranscriptDto[]>(`${API_URL}/transcripts`, { params });
  }
}