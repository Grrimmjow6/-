// Where jobs and media live: Supabase when configured, the local data/ folder otherwise.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { config } from './config.js';

const BUCKET = 'media';
const LINK_SECONDS = 24 * 60 * 60;

function supabaseStore() {
  const client = createClient(config.supabaseUrl, config.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  // Sign in once per instance; supabase-js renews an expired session on the next request.
  let login = null;
  const connect = async () => {
    if (config.supabaseLogin) {
      login ||= client.auth.signInWithPassword(config.supabaseLogin).then(({ error }) => {
        if (error) throw new Error(`Supabase login: ${error.message}`);
      });
      await login.catch((err) => {
        login = null; // let the next request try again
        throw err;
      });
    }
    return client;
  };
  const ok = ({ data, error }) => {
    if (error) throw new Error(`Supabase: ${error.message}`);
    return data;
  };
  return {
    async getJob(id) {
      const row = ok(await (await connect()).from('jobs').select('data').eq('id', id).maybeSingle());
      return row?.data || null;
    },
    async saveJob(job) {
      job.updatedAt = Date.now();
      ok(await (await connect()).from('jobs').upsert({
        id: job.id, source: job.source, owner: job.owner, status: job.status, data: job,
        created_at: new Date(job.createdAt).toISOString(),
        updated_at: new Date(job.updatedAt).toISOString(),
      }));
    },
    async listJobs(limit) {
      return ok(await (await connect()).from('jobs').select('data').order('created_at', { ascending: false }).limit(limit)).map((r) => r.data);
    },
    async listByStatus(status, limit) {
      return ok(await (await connect()).from('jobs').select('data').eq('status', status).order('updated_at').limit(limit)).map((r) => r.data);
    },
    async deleteJob(id) {
      const bucket = (await connect()).storage.from(BUCKET);
      const files = ok(await bucket.list(id, { limit: 1000 }));
      if (files.length) ok(await bucket.remove(files.map((f) => `${id}/${f.name}`)));
      ok(await (await connect()).from('jobs').delete().eq('id', id));
    },
    async listCharacters() {
      return ok(await (await connect()).from('characters').select('id,name,look,file').order('created_at', { ascending: false }).limit(100));
    },
    async saveCharacter(character) {
      ok(await (await connect()).from('characters').insert(character));
    },
    async deleteCharacter(id) {
      const rows = ok(await (await connect()).from('characters').delete().eq('id', id).select('file'));
      if (rows.length) ok(await (await connect()).storage.from(BUCKET).remove(rows.map((r) => r.file)));
    },
    // One atomic UPDATE, so two function instances can never work on the same job.
    async claim(id, ms) {
      const now = new Date();
      const rows = ok(await (await connect()).from('jobs')
        .update({ lock_until: new Date(now.getTime() + ms).toISOString() })
        .eq('id', id)
        .or(`lock_until.is.null,lock_until.lt."${now.toISOString()}"`)
        .select('id'));
      return rows.length === 1;
    },
    async release(id) {
      ok(await (await connect()).from('jobs').update({ lock_until: null }).eq('id', id));
    },
    async putFile(id, name, buffer, contentType) {
      ok(await (await connect()).storage.from(BUCKET).upload(`${id}/${name}`, buffer, { contentType, upsert: true }));
    },
    async getFile(id, name) {
      return Buffer.from(await ok(await (await connect()).storage.from(BUCKET).download(`${id}/${name}`)).arrayBuffer());
    },
    async deleteFile(id, name) {
      ok(await (await connect()).storage.from(BUCKET).remove([`${id}/${name}`]));
    },
    /** paths: ["<id>/<name>"] → Map(path → temporary signed link) */
    async links(paths) {
      if (!paths.length) return new Map();
      const rows = ok(await (await connect()).storage.from(BUCKET).createSignedUrls(paths, LINK_SECONDS));
      return new Map(rows.filter((r) => r.signedUrl).map((r) => [r.path, r.signedUrl]));
    },
    /** Where the browser can send a big file directly (Vercel only accepts small requests). */
    async uploadUrl(id, name) {
      return ok(await (await connect()).storage.from(BUCKET).createSignedUploadUrl(`${id}/${name}`)).signedUrl;
    },
    async getSession(chatId) {
      return ok(await (await connect()).from('telegram_sessions').select('data').eq('chat_id', String(chatId)).maybeSingle())?.data || {};
    },
    async saveSession(chatId, data) {
      ok(await (await connect()).from('telegram_sessions').upsert({ chat_id: String(chatId), data }));
    },
  };
}

function localStore() {
  const dir = (id) => path.join(config.dataDir, 'jobs', id);
  const locks = new Map();
  const sessions = new Map();
  const readJob = async (id) => {
    try {
      return JSON.parse(await fs.readFile(path.join(dir(id), 'job.json'), 'utf8'));
    } catch {
      return null;
    }
  };
  const localJobs = async () => {
    const ids = await fs.readdir(path.join(config.dataDir, 'jobs')).catch(() => []);
    return (await Promise.all(ids.map(readJob))).filter(Boolean).sort((a, b) => b.createdAt - a.createdAt);
  };
  const charactersFile = path.join(config.dataDir, 'characters.json');
  const readCharacters = async () => JSON.parse(await fs.readFile(charactersFile, 'utf8').catch(() => '[]'));
  const writeCharacters = async (all) => {
    await fs.mkdir(config.dataDir, { recursive: true });
    await fs.writeFile(charactersFile, JSON.stringify(all, null, 2));
  };
  return {
    getJob: readJob,
    async saveJob(job) {
      job.updatedAt = Date.now();
      await fs.mkdir(dir(job.id), { recursive: true });
      const file = path.join(dir(job.id), 'job.json');
      const tmp = `${file}.${Math.random().toString(36).slice(2)}`;
      await fs.writeFile(tmp, JSON.stringify(job, null, 2));
      await fs.rename(tmp, file); // atomic: readers never see half a file
    },
    async listJobs(limit) {
      return (await localJobs()).slice(0, limit);
    },
    listByStatus: async (status, limit) => (await localJobs()).filter((j) => j.status === status).slice(0, limit),
    uploadUrl: async (id, name) => `/api/jobs/${id}/upload/${name}`,
    deleteFile: (id, name) => fs.rm(path.join(dir(id), name), { force: true }),
    deleteJob: (id) => fs.rm(dir(id), { recursive: true, force: true }),
    listCharacters: readCharacters,
    saveCharacter: async (character) => writeCharacters([character, ...(await readCharacters())]),
    async deleteCharacter(id) {
      const all = await readCharacters();
      await writeCharacters(all.filter((c) => c.id !== id));
      for (const c of all) if (c.id === id) await fs.rm(path.join(config.dataDir, 'jobs', c.file), { force: true });
    },
    async claim(id, ms) {
      if ((locks.get(id) || 0) > Date.now()) return false;
      locks.set(id, Date.now() + ms);
      return true;
    },
    async release(id) {
      locks.delete(id);
    },
    async putFile(id, name, buffer) {
      await fs.mkdir(dir(id), { recursive: true });
      await fs.writeFile(path.join(dir(id), name), buffer);
    },
    getFile: (id, name) => fs.readFile(path.join(dir(id), name)),
    links: async (paths) => new Map(paths.map((p) => [p, `/media/${p}`])),
    getSession: async (chatId) => structuredClone(sessions.get(String(chatId)) || {}),
    saveSession: async (chatId, data) => void sessions.set(String(chatId), data),
  };
}

export const usingSupabase = !!(config.supabaseUrl && config.supabaseKey && (!config.supabaseLogin || config.supabaseLogin.password));
if (config.onVercel && !usingSupabase) {
  console.error('Supabase variables are missing: jobs cannot be stored on Vercel.');
}
export const store = usingSupabase ? supabaseStore() : localStore();
