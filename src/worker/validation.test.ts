import { describe, expect, it } from 'vitest';
import { isCompleteOrder, MAX_PHOTO_SIZE, slugify, validatePhotoUpload } from './validation';

describe('validatePhotoUpload', () => {
  it.each([
    ['image/jpeg', 'jpg'],
    ['image/png', 'png'],
    ['image/webp', 'webp'],
  ])('接受 %s 并确定扩展名', (contentType, extension) => {
    expect(validatePhotoUpload(contentType, 1024)).toEqual({ ok: true, extension });
  });

  it('明确拒绝 HEIC', () => {
    const result = validatePhotoUpload('image/heic', 1024);
    expect(result).toMatchObject({ ok: false, status: 415 });
    expect(!result.ok && result.message.includes('HEIC')).toBe(true);
  });

  it('拒绝空文件和超大文件', () => {
    expect(validatePhotoUpload('image/jpeg', 0)).toMatchObject({ status: 400 });
    expect(validatePhotoUpload('image/jpeg', MAX_PHOTO_SIZE + 1)).toMatchObject({ status: 413 });
  });
});

describe('isCompleteOrder', () => {
  const existing = ['a', 'b', 'c'];

  it('接受全部 ID 的新顺序', () => {
    expect(isCompleteOrder(['c', 'a', 'b'], existing)).toBe(true);
  });

  it('拒绝重复、遗漏和外部 ID', () => {
    expect(isCompleteOrder(['a', 'a', 'b'], existing)).toBe(false);
    expect(isCompleteOrder(['a', 'b'], existing)).toBe(false);
    expect(isCompleteOrder(['a', 'b', 'x'], existing)).toBe(false);
  });
});

describe('slugify', () => {
  it('生成稳定短横线 URL', () => {
    expect(slugify('  Summer, 2026! ')).toBe('summer-2026');
  });

  it('非拉丁标题使用安全默认值', () => {
    expect(slugify('夏日旅行')).toBe('album');
  });
});
