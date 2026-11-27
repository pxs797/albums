import { describe, expect, it } from 'vitest';
import worker from './index';
import type { Env } from './env';

function makeEnv(localBypass = false): Env {
  return {
    ASSETS: { fetch: () => Promise.resolve(new Response('admin page')) } as unknown as Fetcher,
    DB: {} as D1Database,
    PHOTOS: {} as R2Bucket,
    ACCESS_TEAM_DOMAIN: 'https://team.cloudflareaccess.com',
    ACCESS_AUDIENCE: 'audience',
    PHOTO_BASE_URL: 'https://photos.example.com',
    R2_ACCOUNT_ID: 'account',
    R2_ACCESS_KEY_ID: 'key',
    R2_SECRET_ACCESS_KEY: 'secret',
    R2_BUCKET_NAME: 'album-photos',
    LOCAL_ADMIN_BYPASS: localBypass ? 'true' : 'false',
  };
}

describe('管理入口鉴权', () => {
  it('拒绝没有 Access JWT 的管理 API', async () => {
    const response = await worker.fetch(
      new Request('https://albums.example.com/api/admin/albums'),
      makeEnv(),
    );
    expect(response.status).toBe(401);
  });

  it('拒绝没有 Access JWT 的管理页面', async () => {
    const response = await worker.fetch(new Request('https://albums.example.com/admin'), makeEnv());
    expect(response.status).toBe(401);
  });

  it('非本机请求不能使用本地绕过开关', async () => {
    const response = await worker.fetch(new Request('https://albums.example.com/admin'), makeEnv(true));
    expect(response.status).toBe(401);
  });

  it('仅本机开发环境可以绕过 Access', async () => {
    const response = await worker.fetch(new Request('http://localhost:8787/admin'), makeEnv(true));
    expect(response.status).toBe(200);
    expect(await response.text()).toBe('admin page');
  });
});
