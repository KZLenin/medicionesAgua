/* supabase.service.ts */
import { Injectable } from '@angular/core';
import { createClient, type SupabaseClient, type Session } from '@supabase/supabase-js';
import { BehaviorSubject } from 'rxjs';
import { environment } from '../../environments/environment';

@Injectable({ providedIn: 'root' })
export class SupabaseService {
  private supabase: SupabaseClient;
  private _session$ = new BehaviorSubject<Session | null>(null);
  session$ = this._session$.asObservable();

  constructor() {
    this.supabase = createClient(environment.supabaseUrl, environment.supabaseKey);

    this.supabase.auth.getSession().then(({ data }) => this._session$.next(data.session));
    this.supabase.auth.onAuthStateChange((_event, session) => {
      this._session$.next(session);
    });
  }

  get client() {
    return this.supabase;
  }

  /* ---------- Auth ---------- */
  async signIn(email: string, password: string) {
    const { data, error } = await this.supabase.auth.signInWithPassword({ email, password });
    if (error) throw error;
    return data;
  }

  async signUp(email: string, password: string) {
    const { data, error } = await this.supabase.auth.signUp({ email, password });
    if (error) throw error;
    return data;
  }

  async signOut() {
    const { error } = await this.supabase.auth.signOut();
    if (error) throw error;
  }

  async getCurrentSession() {
    const { data } = await this.supabase.auth.getSession();
    return data.session;
  }

  /* ---------- Storage: upload imagen (base64 o blob) ---------- */
  async uploadImage(path: string, file: Blob | File, bucket = 'readings') {
    // path: 'readings/<user_id>/<uuid>.jpg'
    const { data, error } = await this.supabase.storage.from(bucket).upload(path, file, {
      cacheControl: '3600',
      upsert: false,
      contentType: file.type || 'image/jpeg'
    });
    if (error) throw error;
    return data; // contiene path y metadata
  }

  async getPublicUrl(path: string, bucket = 'readings') {
    // Si bucket es público, puedes usar getPublicUrl. Si es privado, usa createSignedUrl
    const { data } = this.supabase.storage.from(bucket).getPublicUrl(path);
    return data?.publicUrl || null;
  }

  async createSignedUrl(path: string, expiresIn = 60 * 60 /*1h*/, bucket = 'readings') {
    const { data, error } = await this.supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
    if (error) throw error;
    return data.signedUrl;
  }

  /* ---------- Lecturas ---------- */
  async createReading(payload: {
    user_id: string,
    meter_value: number,
    observations?: string,
    meter_photo_path?: string,
    facade_photo_path?: string,
    latitude?: number,
    longitude?: number
  }) {
    const googleLink = payload.latitude != null && payload.longitude != null
      ? `https://www.google.com/maps/search/?api=1&query=${payload.latitude},${payload.longitude}`
      : null;

    const record = {
      user_id: payload.user_id,
      meter_value: payload.meter_value,
      observations: payload.observations || null,
      meter_photo_path: payload.meter_photo_path || null,
      facade_photo_path: payload.facade_photo_path || null,
      latitude: payload.latitude || null,
      longitude: payload.longitude || null,
      google_maps_link: googleLink
    };

    const { data, error } = await this.supabase.from('readings').insert([record]).select();
    if (error) throw error;
    return data[0];
  }

  async getReadingsForCurrentUser() {
    // usa sesión
    const session = await this.getCurrentSession();
    if (!session?.user?.id) return [];
    const { data, error } = await this.supabase
      .from('readings')
      .select('*')
      .eq('user_id', session.user.id)
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }

  async getAllReadingsAdmin() {
    // Requiere que el usuario sea admin (RLS lo validará)
    const { data, error } = await this.supabase
      .from('readings')
      .select('*')
      .order('created_at', { ascending: false });
    if (error) throw error;
    return data;
  }

  /* Optional: obtener profile / role */
  async getProfile(userId?: string) {
    const uid = userId ?? (await this.getCurrentSession())?.user?.id;
    if (!uid) return null;
    const { data, error } = await this.supabase.from('profiles').select('*').eq('id', uid).single();
    if (error) throw error;
    return data;
  }
}
