interface Clip {
  file: string;
  start: number;
  end: number;
  text: string;
}


export function indexVideoClips(sceneId: string, data: unknown) {
  const files = new Map<string, Clip>();
  const clips: Clip[] = [];
  for (const row of Array.isArray(data) ? data : []) {
    if (row?.sceneId !== sceneId || typeof row.file !== 'string' ||
        !row.file.startsWith(sceneId + '@') || !/^@[0-9]+(?:\.[0-9]+)?\.mp4$/.test(row.file.slice(sceneId.length)) ||
        !Number.isFinite(row.start) || !Number.isFinite(row.end) || row.start < 0 || row.end <= row.start ||
        typeof row.text !== 'string' || !row.text.trim()) continue;
    files.set(row.file, row);
    clips.push(row);
  }
  // Normalize trailing zeros only after checking the literal filename.
  const times = new Map(clips.map(clip => [Number(clip.file.slice(sceneId.length + 1, -4)), clip]));
  return (anchor: number) => {
    const exact = files.get(`${sceneId}@${anchor}.mp4`) ?? times.get(anchor);
    if (exact) return exact;
    const containing = clips.find(clip => clip.start <= anchor && anchor < clip.end);
    if (containing) return containing;
    let nearest: Clip | undefined;
    for (const clip of clips) {
      const distance = Math.abs(clip.start - anchor);
      if (distance <= .25 && (!nearest || distance < Math.abs(nearest.start - anchor))) nearest = clip;
    }
    return nearest;
  };
}
