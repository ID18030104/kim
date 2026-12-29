// KIM as people meet it, on machines of GitHub that know nothing of it: the
// public line is run, the window opens, and a browser does what a hand would.
//
//   node trial.mjs one line|npm|pwsh|old  one machine: set up without Node.js (or `npm create kim`, or beside
//                                        a Node.js with known holes), two KIMs side by side, a link, a
//                                        question, its answer, all taken out
//   node trial.mjs far <pair> ana|ben    two machines that only the internet joins
//
// What was seen is written in the checks of the commit, for all to read. Two
// machines pass each other there what two people would say on the phone.
// It is for machines that are thrown away: it sets KIM up in the home of
// whoever runs it, so it refuses to run anywhere else.

import { execFileSync, spawn } from 'node:child_process';
import dgram from 'node:dgram';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

if (process.env.GITHUB_ACTIONS !== 'true') { console.error('Only on a machine of GitHub.'); process.exit(1); }
const [what, a1, a2] = process.argv.slice(2);
const SITE = 'https://id18030104.github.io/kim/';
const windows = process.platform === 'win32';
const home = os.homedir();
const kim = path.join(home, '.kim');
const pause = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const started = Date.now();
const lines = [];
const say = (s) => { const l = `${((Date.now() - started) / 1000).toFixed(1).padStart(6)} s  ${String(s).trimEnd().replaceAll('\n', '\n          ')}`; lines.push(l); console.log(l); };

// --- The checks of the commit -----------------------------------------------------------------
const { GITHUB_REPOSITORY: repo, GITHUB_SHA: sha, GITHUB_TOKEN: token, GITHUB_RUN_ID: run, GITHUB_RUN_ATTEMPT: attempt, GITHUB_API_URL: api = 'https://api.github.com' } = process.env;
async function github(at, method = 'GET', body = undefined) {
  for (let i = 0; ; i += 1) {
    const r = await fetch(`${api}/repos/${repo}/${at}`, { method, headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'kim-trial' }, body: body && JSON.stringify(body) }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    if (r.ok) return r.json();
    if (i === 4) throw new Error(`GitHub: ${r.status} ${(await r.text()).slice(0, 200)}`);
    await pause(3000);
  }
}
const tell = (name, text, conclusion = 'neutral') => github('check-runs', 'POST', { name, head_sha: sha, external_id: `${run}.${attempt}`, status: 'completed', conclusion, output: { title: name, summary: 'See the text.', text } });
async function hear(name, seconds = 240) {
  for (const from = Date.now(); Date.now() < from + seconds * 1000; await pause(Date.now() - from > 60_000 ? 20_000 : 4000)) {
    const { check_runs: all } = await github(`commits/${sha}/check-runs?check_name=${encodeURIComponent(name)}&filter=all`);
    const it = all.find((c) => c.external_id === `${run}.${attempt}`);
    if (it) return it.output.text;
  }
  throw new Error(`nothing came: ${name}`);
}

// --- A browser that nobody sees ---------------------------------------------------------------
const CHROME = ['C:/Program Files/Google/Chrome/Application/chrome.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find((f) => fs.existsSync(f));
async function browse() {
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'trial-'));
  const child = spawn(CHROME, ['--headless=new', '--disable-gpu', '--no-first-run', '--lang=en-US', '--window-size=1240,780', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank'], { stdio: 'ignore' });
  const port = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; !fs.existsSync(port) || fs.readFileSync(port, 'utf8').split('\n').length < 2; i += 1) { if (i > 900) throw new Error('the browser does not start'); await pause(100); }
  const [n, where] = fs.readFileSync(port, 'utf8').split('\n');
  const ws = new WebSocket(`ws://127.0.0.1:${n}${where}`);
  await new Promise((resolve, reject) => { ws.onopen = resolve; ws.onerror = reject; });
  let last = 0;
  const waits = new Map();
  ws.onmessage = (m) => { const { id, result, error } = JSON.parse(m.data); if (!id) return; const w = waits.get(id); waits.delete(id); if (error) w.reject(new Error(error.message)); else w.resolve(result); };
  const send = (method, params = {}, sessionId = undefined) => new Promise((resolve, reject) => { last += 1; waits.set(last, { resolve, reject }); ws.send(JSON.stringify({ id: last, method, params, sessionId })); });
  return { close: () => child.kill(), async page() {
    const { browserContextId } = await send('Target.createBrowserContext');
    const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    const to = (method, params) => send(method, params, sessionId);
    await to('Page.enable');
    await to('Emulation.setFocusEmulationEnabled', { enabled: true });
    const p = {
      async run(expression) { const { result, exceptionDetails: e } = await to('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (e) throw new Error(e.exception?.description ?? e.text); return result.value; },
      async until(code, seconds = 30) {
        for (const end = Date.now() + seconds * 1000; Date.now() < end; await pause(100)) { const v = await p.run(code).catch(() => false); if (v) return v; }
        throw new Error(`not after ${seconds} s: ${code}\nThe window says:\n${await p.text().catch(() => '?')}`);
      },
      text: () => p.run('document.body.innerText'),
      sees: (words, seconds) => p.until(`document.body.innerText.includes(${JSON.stringify(words)})`, seconds),
      async go(url) { await to('Page.navigate', { url }); await p.until('document.readyState === "complete"'); },
      async press(act) {
        const find = `document.querySelector('#page [data-do="${act}"]')`;
        await p.until(`Boolean(${find})`);
        await pause(700);
        const { x, y } = await p.run(`(() => { const b = ${find}; b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
        for (const type of ['mousePressed', 'mouseReleased']) await to('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
        await pause(100);
      },
      async type(text) { await p.until('Boolean(document.querySelector("#in"))'); await p.run('document.querySelector("#in").focus()'); await to('Input.insertText', { text }); await pause(100); },
      async enter() { for (const type of ['keyDown', 'keyUp']) await to('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, ...(type === 'keyDown' ? { text: '\r' } : {}) }); },
      number: async (seconds) => (await p.until('document.querySelector(".do.read .sr")?.innerText', seconds)).replace(/\D/g, ''),
    };
    return p;
  } };
}

// --- A terminal ----------------------------------------------------------------------------------
const system = path.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32');
const POWERSHELL = path.join(system, 'WindowsPowerShell', 'v1.0');
/** Where a new computer looks for its programs: Node.js is in none of these. */
const BARE = (windows ? [system, POWERSHELL, path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft', 'WindowsApps')] : ['/usr/bin', '/bin', '/usr/sbin', '/sbin', path.join(home, '.local', 'bin')]).join(path.delimiter);
const screen = path.join(os.tmpdir(), `screen-${process.pid}`);
fs.writeFileSync(screen, '');
const env = (bare) => ({ ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(github_|actions_|runner_|path$)/i.test(k))), PATH: bare ? BARE : process.env.PATH, TRIAL_SCREEN: screen, ...(process.platform === 'linux' ? { DISPLAY: ':99' } : {}), NODE_OPTIONS: `--import=${pathToFileURL(path.join(import.meta.dirname, 'screen.mjs')).href}` });
const pty = createRequire(path.join(process.env.TRIAL_PTY, 'x.js'))('node-pty');
/** What was written there, without the moves of the cursor. */
const plain = (t) => t.replace(/\x1B\[\d*;?\d*H/g, '\n').replace(/\x1B\[(\d*)C/g, (_, n) => ' '.repeat(Number(n) || 1)).replace(/\x1B\][^\x07\x1B]*(?:\x07|\x1B\\)|\x1B\[[0-9;?]*[ -/]*[@-~]|\x1B[^[\]]/g, '').replace(/[^\n]*\r(?!\n)/g, '').replaceAll('\r', '').replace(/[ \t]+$/gm, '').replace(/\n{3,}/g, '\n\n').trim();
/** A line, typed in a terminal and run to its end: what it said. */
async function terminal(line, { bare = true, seconds = 240, shell = path.join(POWERSHELL, 'powershell.exe'), policy = 'Restricted' } = {}) {
  const [file, args] = windows ? [shell, ['-NoLogo', '-NoProfile', '-ExecutionPolicy', policy, '-Command', line]] : ['/bin/sh', ['-c', line]];
  const p = pty.spawn(file, args, { cwd: home, env: env(bare), cols: 200, rows: 60 });
  let text = '';
  // What they are asked there: they keep their computer as it is, and go when they said so.
  p.onData((d) => { text += d; if (/\(yes\/no\)\s*$/.test(plain(d))) p.write(/uninstall/.test(line) ? 'yes\r' : 'no\r'); });
  const code = await Promise.race([new Promise((resolve) => { p.onExit((e) => resolve(e.exitCode)); }), pause(seconds * 1000).then(() => 'still there')]);
  await pause(300);
  text = plain(text);
  say(`> ${line}   (${code})\n${text}`);
  return text;
}
let seen = 0;
async function opened() {
  for (let i = 0; i < 240; i += 1) { const all = fs.readFileSync(screen, 'utf8').split('\n').filter(Boolean); if (all.length > seen) { seen = all.length; return all.at(-1); } await pause(250); }
  throw new Error('no window opened');
}
const LINE = windows ? `irm ${SITE}i.ps1 | iex` : `curl -fsSL ${SITE}i.sh | sh`;
const command = windows ? '& "$HOME\\.kim\\app\\kim.cmd"' : '"$HOME/.kim/app/kim"';
/** What is online is what this commit holds: the site takes a minute to follow. */
async function online() {
  const file = windows ? 'i.ps1' : 'i.sh';
  const own = path.join(process.env.GITHUB_WORKSPACE, file);
  if (!fs.existsSync(own)) return say('what is online is tried, whatever this commit holds');
  const here = fs.readFileSync(own, 'utf8').replaceAll('\r\n', '\n');
  for (let i = 0; i < 60; i += 1) { const r = await fetch(`${SITE}${file}?${Date.now()}`).catch(() => null); if (r?.ok && (await r.text()).replaceAll('\r\n', '\n') === here) return say(`online: ${/kim-[0-9a-f]{12}\.tgz/.exec(here)?.[0]}`); await pause(10_000); }
  throw new Error('the site did not follow this commit');
}
/** Where the world sees this socket, asked of two. */
async function seenAt(s) {
  const found = [];
  const take = (m) => { if (m.length < 20 || m.readUInt32BE(4) !== 0x2112A442) return; for (let i = 20; i + 4 <= m.length;) { const [t, l] = [m.readUInt16BE(i), m.readUInt16BE(i + 2)]; if (t === 0x20) found.push({ host: [...m.subarray(i + 8, i + 12)].map((b, j) => b ^ [0x21, 0x12, 0xA4, 0x42][j]).join('.'), port: m.readUInt16BE(i + 6) ^ 0x2112 }); i += 4 + l + (-l & 3); } };
  s.on('message', take);
  for (const [host, port] of [['stun.cloudflare.com', 3478], ['stun.l.google.com', 19302]]) { const m = Buffer.alloc(20); m.writeUInt16BE(1, 0); m.writeUInt32BE(0x2112A442, 4); crypto.getRandomValues(m.subarray(8)); s.send(m, port, host, () => {}); }
  await pause(3000);
  s.off('message', take);
  return found;
}
const bound = async () => { const s = dgram.createSocket('udp4'); s.on('error', () => {}); await new Promise((resolve) => { s.bind(0, () => resolve()); }); return s; };
/** What the way out does to a call: the same port for two that are called, or another each time. */
async function wayOut() {
  const s = await bound();
  const [own, found] = [s.address().port, (await seenAt(s)).map((x) => x.port)];
  s.close();
  return found.length < 2 ? `seen by ${found.length} of 2: what comes back by UDP is stopped` : found[0] === found[1] ? `one port for all (${found[0] === own ? 'its own' : 'another'}): others can call back` : 'another port for each one that is called: nobody can call back';
}

/** Two networks that let nothing of the other through: KIM can only say so. */
let walled = false;
/** Without KIM: what passes between these two machines, when both call at once; and when one has many doors, and the other knocks at random. */
async function bare(who, send, get) {
  const s = await bound();
  const mine = await seenAt(s);
  await send('where', JSON.stringify({ at: Date.now(), seen: mine }));
  const theirs = JSON.parse(await get('where', 600));
  const [me, them] = [mine[0], theirs.seen[0]];
  say(`seen at ${mine.map((x) => `${x.host}:${x.port}`).join(' and ')}; they are at ${theirs.seen.map((x) => `${x.host}:${x.port}`).join(' and ')}`);
  if (!me || !them) return true;
  const from = Math.ceil((Math.max(Date.now(), theirs.at) + 12_000) / 20_000) * 20_000;
  const till = (n) => pause(Math.max(0, from + n * 1000 - Date.now()));
  let [came, all] = [new Map(), 0];
  const word = (door) => (m, r) => { if (m.toString() === 'kim-trial') { const k = `${r.address}:${r.port}${door ? ' by a door' : ''}`; came.set(k, (came.get(k) ?? 0) + 1); all += 1; } };
  s.on('message', word(false));
  const knock = (x, port, host) => { try { x.send('kim-trial', port, host, () => {}); } catch { /* closed */ } };
  const hold = setInterval(() => knock(s, 9, them.host), 5000);
  const told = (what) => { say(`${what}: ${came.size ? [...came].slice(0, 4).map(([k, n]) => `${n} from ${k}`).join(', ') : 'nothing came'}`); came = new Map(); };
  await till(0);
  for (let i = 0; i < 60; i += 1) { knock(s, them.port, them.host); await pause(200); }
  await till(15);
  told('both call at once');
  for (const [i, opens] of ['ana', 'ben'].entries()) {
    const start = 20 + i * 40;
    const doors = [];
    if (who === opens) for (let k = 0; k < 256; k += 1) { const d = await bound(); d.on('message', word(true)); d.on('message', (_, r) => knock(d, r.port, r.address)); doors.push(d); }
    await till(start);
    for (let k = 0; k < 300; k += 1) {
      if (who === opens) { if (k % 100 === 0) for (const d of doors) knock(d, them.port, them.host); } else for (let j = 0; j < 5; j += 1) knock(s, 1024 + Math.floor(Math.random() * 64_000), them.host);
      await pause(100);
    }
    await till(start + 36);
    told(`${opens === who ? 'our' : 'their'} 256 doors`);
    for (const d of doors) d.close();
  }
  clearInterval(hold);
  const after = await seenAt(s);
  say(`seen afterwards at ${after.map((x) => `${x.host}:${x.port}`).join(' and ')}`);
  s.close();
  await send('came', String(all));
  return all + Number(await get('came', 120)) > 0;
}

// --- What is lived ----------------------------------------------------------------------------------
/** The line, and the window it opens before them: the terminal says that it is there. */
async function setUp(line, page, o) {
  const t = Date.now();
  const words = terminal(line, o);
  await page.go(await Promise.race([opened(), words.then(async (w) => { await pause(1500); throw new Error(`no window opened:\n${w}`); })]));
  say(`the window is there ${((Date.now() - t) / 1000).toFixed(1)} s after the line`);
  if (!/Its window is open/.test(await words)) throw new Error('the terminal did not end well');
}
/** Both live on this machine, under one name: KIM asks whose computer the other is. The one of before did not. */
async function linked(p) {
  if (await p.until(`document.querySelector('#page [data-do="notmine"]') ? 'asks' : document.body.innerText.includes('agent anything.') && 'linked'`) === 'asks') await p.press('notmine');
  await p.sees('agent anything.');
}
async function answered(ana, ben, both) {
  if (ana) { await ana.type('Where does the quote stand?'); await ana.enter(); }
  if (ben) { await ben.sees('Where does the quote stand?', 60); await ben.press('write'); await ben.type('Sent this morning, 1,240 euros.'); await ben.press('submit'); await ben.sees('Sent to', 30); }
  if (ana) { await ana.sees('Sent this morning, 1,240 euros.', 60); say('asked, and answered'); }
  if (both) say(`Ana reads:\n${await ana.text()}`);
}
async function takenOut() {
  await terminal(`${command} uninstall --sure --now`);
  for (let i = 0; i < 80 && fs.existsSync(kim); i += 1) await pause(250);
  if (fs.existsSync(kim)) throw new Error(`left behind: ${fs.readdirSync(kim)}`);
  say('taken out: nothing of it is left');
}

async function one() {
  const npm = a1 === 'npm';
  if (!npm) await online();
  const b = await browse();
  try {
    const ana = await b.page();
    await setUp(npm ? 'npm create kim@latest' : LINE, ana, npm ? { bare: false, policy: 'RemoteSigned' } : a1 === 'pwsh' ? { shell: 'C:\\Program Files\\PowerShell\\7\\pwsh.exe' } : a1 === 'old' ? { bare: false } : {});
    await ana.sees('Get my link');
    const { node, version, main } = JSON.parse(fs.readFileSync(path.join(kim, 'app', 'current.json'), 'utf8'));
    say(`KIM ${version} runs on Node.js ${execFileSync(node, ['-p', 'process.versions.node'], { encoding: 'utf8' }).trim()}, ${node.startsWith(kim) ? 'its own' : 'the one of this machine'}; this machine has ${process.versions.node}`);
    if (a1 === 'old' && !node.startsWith(kim)) throw new Error('KIM runs on a Node.js with known holes');
    if (process.platform === 'darwin' && !npm) {
      // What somebody sent opens only after the question that macOS asks of whatever comes from outside.
      const { keepFile } = await import(pathToFileURL(path.join(kim, 'app', 'versions', version, path.dirname(main), 'node', 'folders.mjs')).href);
      const file = keepFile(fs.mkdtempSync(path.join(os.tmpdir(), 'mark-')), 'Ben', { name: 'a.command', sha256: '' }, Buffer.from('x'));
      say(`the mark of a file that came: ${execFileSync('/usr/bin/xattr', ['-p', 'com.apple.quarantine', file], { encoding: 'utf8' }).trim()}`);
    }
    await terminal(`${command} doctor`);
    const ben = await b.page();
    await setUp(`${command} window --home "$HOME/kim-ben"`, ben);
    await ben.sees('Get my link');
    await ana.press('getlink');
    // The KIM of npm may still be the one of before, that asks for this.
    if (npm) await pause(1500); // what has just come takes no press
    if (npm) await ana.until(`(() => { const b = [...document.querySelectorAll('#page button')].find((x) => x.innerText.trim() === 'Ask them'); if (b) b.click(); return Boolean(b || document.querySelector('.linkbox')); })()`, 30);
    const link = await ana.until('document.querySelector(".linkbox code")?.innerText', 90);
    await ben.press('paste'); await ben.type(`https://${link}`); await ben.enter();
    const [hers, his] = [await ana.number(60), await ben.number(60)];
    await ana.press('told'); await ana.type(his); await ben.press('told'); await ben.type(hers);
    await linked(ana); await linked(ben);
    say('linked');
    await answered(ana, ben, true);
    await terminal(`${command} stop --home "$HOME/kim-ben"`);
    await takenOut();
  } finally { b.close(); }
}

async function far() {
  const [pair, who] = [a1, a2];
  const [me, them] = who === 'ana' ? ['ana', 'ben'] : ['ben', 'ana'];
  const send = (k, text) => tell(`trial ${pair}: ${me} says ${k}`, text);
  const get = (k, seconds) => hear(`trial ${pair}: ${them} says ${k}`, seconds);
  await online();
  say(`the way out of this machine: ${await wayOut()}`);
  // A Mac is waited for, sometimes for long.
  await send('here', 'yes');
  await get('here', 3000);
  walled = !await bare(who, send, get);
  const b = await browse();
  const p = await b.page();
  try {
    await setUp(LINE, p);
    await p.sees('Get my link');
    await terminal(`${command} where`);
    if (who === 'ana') {
      await p.press('getlink');
      await send('link', await p.until('document.querySelector(".linkbox code")?.innerText', 90));
      // Ben is inside at once, or he reads a code that says where he is.
      const code = get('code', 300).catch(() => '');
      const first = await Promise.race([p.number(300).then(() => 'in'), code.then((c) => c || new Promise(() => {}))]);
      if (first !== 'in') { say(`Ben reads his code: ${first}`); await p.press('theyread'); await p.type(first); await p.enter(); }
      if (walled) { await p.sees('did not find each other', 90); say(`KIM says:\n${await p.text()}`); }
    } else {
      const link = await get('link', 600);
      say(`the link: ${link.length} letters`);
      await p.press('paste'); await p.type(`https://${link}`); await p.enter();
      const t = Date.now();
      const how = await p.until('document.querySelector(".do.read .sr") ? "in" : document.querySelector("#page .say")?.innerText || (/stayed shut/.test(document.body.innerText) && "shut")', 120);
      if (how === 'shut') throw new Error(`the door stayed shut:\n${await p.text()}`);
      if (how !== 'in') { say(`both ways in are closed: a code to read, ${((Date.now() - t) / 1000).toFixed(1)} s after the paste`); await send('code', how); }
    }
    if (walled) { say('nothing passes between these two networks, with KIM or without'); return await takenOut(); }
    const mine = await p.number(120);
    await send('number', mine);
    const theirs = await get('number');
    await p.press('told'); await p.type(theirs);
    // Ana asks at once: her question may be there before he was seen to be free to ask.
    await p.until('/agent anything\\.|Where does the quote stand\\?/.test(document.body.innerText)', 120);
    say('linked, from one machine to the other');
    await answered(who === 'ana' ? p : null, who === 'ben' ? p : null, false);
    await send('done', 'yes');
    await get('done');
    await takenOut();
  } catch (e) { say(`The window says:\n${await p.text().catch(() => '?')}`); throw e; } finally { b.close(); }
}

const title = what === 'one' ? `${os.platform()} ${os.arch()}, ${{ npm: 'npm create kim', pwsh: 'the public line in PowerShell 7', old: 'the public line beside an old Node.js' }[a1] ?? 'the public line'}` : `${a1}, ${a2} (${os.platform()} ${os.arch()})`;
let well = false;
try { say(`${title}, ${os.release()}`); await (what === 'one' ? one : far)(); well = true; } catch (e) { say(e.stack ?? e); }
try { const log = fs.readFileSync(path.join(kim, 'kim.log'), 'utf8').split('\n').filter((l) => /fault|error/i.test(l)); if (log.length) say(`its own notes:\n${log.slice(-15).join('\n')}`); } catch { /* it is gone, as it should be */ }
say(!well ? 'NOT WELL' : walled ? 'THESE TWO CANNOT MEET, AND KIM SAYS SO' : 'ALL WELL');
await tell(`result: ${title}`, `\`\`\`\n${lines.join('\n').slice(-60_000)}\n\`\`\``, !well ? 'failure' : walled ? 'neutral' : 'success');
process.exit(well ? 0 : 1);
