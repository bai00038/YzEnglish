export interface BookListenEntry { bookNo: number; part: string; sceneId: string }

// First-volume table of contents. These numbers belong to the book, not the scene library.
export const bookListenIndex: readonly BookListenEntry[] = [
  { bookNo: 1, part: '落地安家', sceneId: 'NCP-001' },
  { bookNo: 2, part: '落地安家', sceneId: 'HO-01-001' },
  { bookNo: 3, part: '落地安家', sceneId: 'HO-01-003' },
  { bookNo: 4, part: '落地安家', sceneId: 'HO-01-004' },
  { bookNo: 5, part: '落地安家', sceneId: 'HO-03-005' },
  { bookNo: 6, part: '落地安家', sceneId: 'HO-02-001' },
  { bookNo: 7, part: '落地安家', sceneId: 'CA-01-001' },
  { bookNo: 8, part: '落地安家', sceneId: 'TR-02-003' },
  { bookNo: 9, part: '落地安家', sceneId: 'HO-03-003' },
  { bookNo: 10, part: '落地安家', sceneId: 'HO-03-006' },
  { bookNo: 11, part: '吃喝日常', sceneId: 'SH-01-005' },
  { bookNo: 12, part: '吃喝日常', sceneId: 'FD-01-001' },
  { bookNo: 13, part: '吃喝日常', sceneId: 'FD-01-002' },
  { bookNo: 14, part: '吃喝日常', sceneId: 'FD-01-003' },
  { bookNo: 15, part: '吃喝日常', sceneId: 'DL-01-007' },
  { bookNo: 16, part: '吃喝日常', sceneId: 'FD-01-005' },
  { bookNo: 17, part: '吃喝日常', sceneId: 'FD-01-011' },
  { bookNo: 18, part: '吃喝日常', sceneId: 'DL-01-010' },
  { bookNo: 19, part: '吃喝日常', sceneId: 'DL-01-001' },
  { bookNo: 20, part: '吃喝日常', sceneId: 'DL-02-009' },
  { bookNo: 21, part: '购物退换', sceneId: 'SH-01-007' },
  { bookNo: 22, part: '购物退换', sceneId: 'SH-01-009' },
  { bookNo: 23, part: '购物退换', sceneId: 'SH-01-010' },
  { bookNo: 24, part: '购物退换', sceneId: 'SH-01-011' },
  { bookNo: 25, part: '购物退换', sceneId: 'SH-01-012' },
  { bookNo: 26, part: '购物退换', sceneId: 'SH-02-001' },
  { bookNo: 27, part: '购物退换', sceneId: 'SH-02-002' },
  { bookNo: 28, part: '购物退换', sceneId: 'SH-02-004' },
  { bookNo: 29, part: '购物退换', sceneId: 'SH-03-003' },
  { bookNo: 30, part: '购物退换', sceneId: 'SH-01-006' },
  { bookNo: 31, part: '育儿家校', sceneId: 'PE-02-003' },
  { bookNo: 32, part: '育儿家校', sceneId: 'SF-01-001' },
  { bookNo: 33, part: '育儿家校', sceneId: 'SF-02-002' },
  { bookNo: 34, part: '育儿家校', sceneId: 'SF-02-003' },
  { bookNo: 35, part: '育儿家校', sceneId: 'SF-03-001' },
  { bookNo: 36, part: '育儿家校', sceneId: 'SF-03-003' },
  { bookNo: 37, part: '育儿家校', sceneId: 'SF-04-003' },
  { bookNo: 38, part: '育儿家校', sceneId: 'SF-04-002' },
  { bookNo: 39, part: '看病就医', sceneId: 'HC-02-001' },
  { bookNo: 40, part: '看病就医', sceneId: 'HC-01-002' },
  { bookNo: 41, part: '看病就医', sceneId: 'HC-04-002' },
  { bookNo: 42, part: '看病就医', sceneId: 'HC-03-004' },
  { bookNo: 43, part: '看病就医', sceneId: 'HC-03-006' },
  { bookNo: 44, part: '看病就医', sceneId: 'HC-06-003' },
  { bookNo: 45, part: '看病就医', sceneId: 'HC-06-001' },
  { bookNo: 46, part: '看病就医', sceneId: 'HC-01-004' },
  { bookNo: 47, part: '看病就医', sceneId: 'HC-05-003' },
  { bookNo: 48, part: '社交闲聊', sceneId: 'ST-01-002' },
  { bookNo: 49, part: '社交闲聊', sceneId: 'ST-01-004' },
  { bookNo: 50, part: '社交闲聊', sceneId: 'ST-06-004' },
];

export interface BookListenTrack extends BookListenEntry { title: string; titleEn: string; duration: string }

export function resolveBookListenTracks(manifest: readonly { externalId: string; titleZh: string; titleEn: string; duration: string }[]): BookListenTrack[] {
  const entries = new Map(manifest.map(entry => [entry.externalId, entry]));
  return bookListenIndex.map(entry => {
    const scene = entries.get(entry.sceneId);
    // Fail visibly rather than silently skipping a book number or inventing lesson metadata.
    if (!scene) throw new Error('书目音频目录暂不完整，请稍后重试。');
    return { ...entry, title: scene.titleZh || scene.titleEn, titleEn: scene.titleEn, duration: scene.duration };
  });
}

export function filterBookListenTracks(tracks: readonly BookListenTrack[], query: string): BookListenTrack[] {
  const term = query.trim().toLocaleLowerCase();
  return tracks.filter(track => String(track.bookNo).includes(term)
    || track.title.toLocaleLowerCase().includes(term) || track.titleEn.toLocaleLowerCase().includes(term));
}

export function bookAudioPath(sceneId: string): string {
  return `/content/${sceneId}/${sceneId}-audio.mp3`;
}

// Only book numbers are accepted from printed QR links; malformed links open the top.
export function bookListenEpisode(search: string): number | null {
  const value = new URLSearchParams(search).get('ep');
  if (!value || !/^\d+$/.test(value)) return null;
  const bookNo = Number(value);
  return bookListenIndex.some(entry => entry.bookNo === bookNo) ? bookNo : null;
}
