// Loaded first in each program of the trial (`--import`): the address KIM
// would open in the browser of the person is written in a file, and the trial
// opens it in a browser of its own. Nothing else of KIM is changed.

import child from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';

const { spawn } = child;
const file = process.env.TRIAL_SCREEN;
if (file) {
  child.spawn = (program, args, o) => {
    const url = (Array.isArray(args) ? args : []).map((a) => /^(?:--app=)?(https?:.*|mailto:.*)$/s.exec(String(a))?.[1]).find(Boolean);
    if (!url || !/(?:chrome|msedge|rundll32)\.exe$|(?:open|xdg-open)$/i.test(program)) return spawn(program, args, o);
    fs.appendFileSync(file, `${url}\n`);
    return Object.assign(new EventEmitter(), { unref() {}, kill() {} });
  };
  syncBuiltinESMExports();
}
