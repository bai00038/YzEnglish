import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { prefix, digest, read, seed, pack, validate } from './content.mjs';

const bucket = 'oss://yz-english-site-staging/' + prefix + '/';
const json = ['--meta','Content-Type:application/json#Cache-Control:no-store'];
function oss(args, allowMissing = false) {
  const r = spawnSync('ossutil', args, { encoding:'utf8', maxBuffer: 16 * 1024 * 1024 });
  if (r.error) throw r.error;
  if (r.status === 0) return true;
  if (allowMissing && /NoSuchKey/.test(r.stdout + r.stderr)) return false;
  throw new Error('OSS ' + args[0] + ' failed: ' + (r.stderr + r.stdout).slice(-400));
}

export function publish([command, arg, ...extra]) {
  const init = command === '--atlas-init';
  if (extra.length || (init ? arg : !arg) || !['--atlas-init','--atlas-publish','--atlas-hide','--atlas-restore','--atlas-check'].includes(command)) {
    throw new Error('Expected --atlas-init, --atlas-check <folder>, --atlas-publish <folder>, --atlas-hide <slug> or --atlas-restore <revision>');
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(),'atlas-publish-'));
  const out = path.join(temp, 'upload');
  const current = bucket + 'manifest.json';
  const load = (name, dest, optional = false) => {
    const file = path.join(temp, dest);
    if (!oss(['cp', name, file, '-f'], optional)) return null;
    const data = read(file);
    if (data.schema !== 1 || digest(JSON.stringify(data.topics)) !== data.revision) throw new Error('Invalid catalogue revision');
    validate(data.topics);
    return data;
  };
  try {
    if (command === '--atlas-check') {
      const t = pack(arg);
      console.log('Valid:', t.slug, t.word_count, 'words');
      return;
    }
    const old = load(current, 'previous.json', init);
    if (init && old) throw new Error('Already initialized. Publish one scene instead.');
    let topics = old?.topics.slice() || [];
    if (init) {
      topics = seed('public-staging/atlas-demo', out);
    } else if (command === '--atlas-publish') {
      const item = pack(arg, out);
      const i = topics.findIndex(t => t.slug === item.slug);
      if (i < 0) topics.push(item);
      else topics[i] = item;
    } else if (command === '--atlas-hide') {
      if (!topics.some(t => t.slug === arg)) throw new Error('Unknown scene');
      topics = topics.filter(t => t.slug !== arg);
    } else {
      if (!/^[a-f0-9]{20}$/.test(arg)) throw new Error('Invalid revision');
      topics = load(bucket + 'history/' + arg + '.json','restore.json').topics;
    }
    validate(topics);
    const revision = digest(JSON.stringify(topics));
    console.log('Staging atlas:', old?.revision || 'empty', '->', revision, topics.length, 'scenes');
    if (revision === old?.revision) return;
    const file = path.join(temp, 'manifest.json');
    fs.writeFileSync(file, JSON.stringify({schema:1, revision, updated_at:new Date().toISOString(),topics}));
    // Upload immutable objects before publishing the single index used by readers.
    if (fs.existsSync(out)) {
      oss(['sync', out + '/', bucket, '--update', '--meta', 'Cache-Control:max-age=31536000,immutable']);
    }
    oss(['cp',file,bucket+'history/'+revision+'.json','-f',...json]);
    if (load(current,'check.json',init)?.revision !== old?.revision) throw new Error('Catalogue changed during upload. Retry.');
    oss(['cp',file,current,'-f',...json]);
    if (load(current,'verify.json').revision !== revision) throw new Error('Publication verification failed');
    console.log('Verified', revision);
  } finally {
    fs.rmSync(temp,{recursive:true,force:true});
  }
}
