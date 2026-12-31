import type { ReactNode } from 'react';
import { problems } from '../../core/engine.js';
import { flows as shippedFlows } from '../../seed/flows.js';
import { skills as shippedSkills } from '../../seed/skills.js';
import { Icon } from './bits';
import type { Flow, Skill } from './types';

export const DYE: Record<string, string> = { claude: '--madder', codex: '--jade', cursor: '--ecru', copilot: '--sky', antigravity: '--weld', grok: '--dim' };
export const callFor = (call: string, pack: string, flow: string) => call.replace('{pack}', pack).replace('{flow}', flow);
export const okFlow = (f: Flow) => problems(f).every((p: any) => p.level !== 'error') && f.nodes.every((n) => n.status === 'approved');
export const cameWith = (s: Skill) => shippedSkills.some((x) => x.id === s.id && x.body === s.body);
export const cameWithFlow = (f: Flow) => shippedFlows.some((x) => x.id === f.id && x.name === f.name);

/** One command, taken apart, so nobody has to guess what goes where. */
export function Anatomy({ call, pack, what, task, kind = 'workflow' }: { call: string; pack: string; what: string; task: string; kind?: string }) {
  const [before, middle] = call.split('{pack}'), [join] = (middle || '').split('{flow}');
  return (
    <div className="anatomy" role="img" aria-label={`Type ${callFor(call, pack, what)} and then your task`}>
      <span><code>{before}{pack}</code><small>your plugin</small></span><span className="join"><code>{join}</code></span>
      <span><code>{what}</code><small>the {kind}</small></span><span className="say"><code>{task}</code><small>what you want done, in your words</small></span>
    </div>
  );
}

/** One line of orientation at the top of each page. */
export const Lead = ({ title, children, aside }: { title: string; children: ReactNode; aside?: ReactNode }) => (
  <header className="lead"><div><h1>{title}</h1><p>{children}</p></div>{aside}</header>
);
export const Next = ({ children, to }: { children: ReactNode; to: string }) => <a className="nextup" href={to}><span>{children}</span><Icon name="go" size={18} /></a>;
