import { describe, expect, it } from 'vitest';
import { buildAdvice } from '@/lib/domain/advice';
import { ROLE } from '@/lib/domain/categories';
import { Model } from '@/lib/domain/model';
import { noticeCount, periodTimeline, upcomingEvents, upcomingPlan } from '@/lib/domain/notice';
import { buildToday } from '@/lib/domain/today';
import type { CalendarDay, Dataset } from '@/lib/domain/types';
import { parseDataset } from '@/lib/storage/schema';
import { demoFiles } from '@/lib/storage/demoData';
import { parsePushFile, removeDevice, stringifyPushFile, upsertDevice, deviceName } from '@/lib/push';

const base = parseDataset(demoFiles());
const day = (date: string, p: Partial<CalendarDay> = {}): CalendarDay => ({ date, hen_ho: false, xe: false, ban_be: false, event: '', ...p });
const withCal = (cal: CalendarDay[]): Dataset => ({ ...base, calendar: cal });

describe('Tab Thông báo', () => {
  const D = '2026-12-15';
  const data = withCal([
    day('2026-12-14', { hen_ho: true, event: 'Đã qua' }),
    day('2026-12-15', { xe: true, event: 'Hôm nay có việc' }),
    day('2026-12-20', { hen_ho: true, xe: true, event: 'Xem phim' }),
    day('2026-12-24', { ban_be: true }),
    day('2026-12-26', { hen_ho: true, event: 'Sang kỳ sau' }),
    day('2026-12-30', { event: 'Quá 14 ngày' }),
  ]);
  const m = new Model(data, D);
  const d = buildToday(m, D);

  it('lịch chi sắp tới: từ hôm nay đến hết kỳ, mức mỗi lần = cột "Mức mỗi ngày / lần"', () => {
    const p = upcomingPlan(m, d);
    expect(p.map((x) => x.date)).toEqual(['2026-12-15', '2026-12-20', '2026-12-24']);
    expect(p[1].items.map((i) => i.order)).toEqual([ROLE.dating, ROLE.vehicle]);
    const G = (o: number) => d.rows.find((r) => r.order === o)!.G;
    expect(p[1].items[0].per).toBe(G(ROLE.dating));
    expect(p[2].items).toEqual([expect.objectContaining({ order: ROLE.friends, per: G(ROLE.friends) })]);
  });

  it('khoản đổi sang "Hằng ngày" thì không còn trong lịch chi', () => {
    const daily: Dataset = { ...data, categories: data.categories.map((c) => (c.order === ROLE.dating ? { ...c, spend: 'daily' } : c)) };
    const m2 = new Model(daily, D);
    const p = upcomingPlan(m2, buildToday(m2, D));
    expect(p.flatMap((x) => x.items.map((i) => i.order))).not.toContain(ROLE.dating);
  });

  it('nhắc việc: sự kiện trong 14 ngày tới, không giới hạn 5 dòng', () => {
    expect(upcomingEvents(m, D).map((e) => e.event)).toEqual(['Hôm nay có việc', 'Xem phim', 'Sang kỳ sau']);
    expect(upcomingEvents(m, D, 30)).toHaveLength(4);
  });

  it('số trên biểu tượng = số cảnh báo hôm nay (sự kiện không đánh dấu đọc nên không đếm)', () => {
    expect(noticeCount(d)).toBe(buildAdvice(d).length);
  });
});

describe('push.json', () => {
  const dev = (id: string, endpoint: string) => ({ id, name: 'Android · Chrome', endpoint, p256dh: 'k', auth: 'a', created_at: '2026-12-15T00:00:00Z' });

  it('đọc file trống/hỏng thành danh sách rỗng', () => {
    expect(parsePushFile(undefined)).toEqual({ devices: [] });
    expect(parsePushFile('{oops')).toEqual({ devices: [] });
  });

  it('bật lại trên cùng điện thoại thì thay, không nhân đôi; tắt thì xoá đúng thiết bị', () => {
    let f = upsertDevice({ devices: [] }, dev('a', 'https://fcm/1'));
    f = upsertDevice(f, dev('b', 'https://fcm/2'));
    f = upsertDevice(f, { ...dev('a', 'https://fcm/1'), created_at: '2026-12-16T00:00:00Z' });
    expect(f.devices.map((x) => x.id)).toEqual(['b', 'a']);
    expect(removeDevice(f, 'https://fcm/2').devices.map((x) => x.id)).toEqual(['a']);
    expect(parsePushFile(stringifyPushFile(f))).toEqual(f);
  });

  it('tên thiết bị', () => {
    expect(deviceName('Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36')).toBe('Android · Chrome');
    expect(deviceName('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36 Edg/131.0')).toBe('Windows · Edge');
  });
});

describe('Time-Line (Hôm nay)', () => {
  const D = '2026-12-15';
  const m = new Model(withCal([
    day('2026-12-14', { hen_ho: true, event: 'Đã qua' }),
    day('2026-12-16', { xe: true }),
    day('2026-12-20', { hen_ho: true, ban_be: true, event: 'Xem phim' }),
  ]), D);
  const d = buildToday(m, D);
  const tl = periodTimeline(m, d);

  it('phủ cả kỳ, đánh dấu hôm nay và ngày đã qua', () => {
    expect(tl[0].date).toBe(d.start);
    expect(tl[tl.length - 1].date).toBe(d.end);
    expect(tl.filter((x) => x.isToday).map((x) => x.date)).toEqual([D]);
    expect(tl.find((x) => x.date === '2026-12-14')!.isPast).toBe(true);
  });

  it('ngày có lịch chi và nhắc việc; mức mỗi lần chỉ từ hôm nay', () => {
    const t20 = tl.find((x) => x.date === '2026-12-20')!;
    expect(t20.spend.map((s) => s.order)).toEqual([ROLE.dating, ROLE.friends]);
    expect(t20.event).toBe('Xem phim');
    expect(t20.spend[0].per).toBe(d.rows.find((r) => r.order === ROLE.dating)!.G);
    const past = tl.find((x) => x.date === '2026-12-14')!;
    expect(past.spend[0].per).toBeUndefined();
    expect(tl.find((x) => x.date === '2026-12-17')!.spend).toEqual([]);
  });
});
