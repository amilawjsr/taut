export type Kind = 'start' | 'step' | 'check' | 'gate' | 'end';
export interface Outcome { id: string; when: string }
export interface FlowNode {
  id: string; kind: Kind; title: string; x?: number; y?: number; status?: 'draft' | 'approved';
  goal?: string; rules?: string[]; done?: string; handoff?: string; words?: number; budget?: number;
  where?: 'here' | 'fresh'; tier?: 'light' | 'standard' | 'deep'; skills?: string[]; reads?: string[]; outcomes?: Outcome[];
  command?: string; timeout?: number; show?: string; report?: string; tries?: number;
  history?: { at: number; step: Partial<FlowNode> }[];
}
export interface Edge { id: string; from: string; out: string; to: string }
export interface Flow { id: string; name: string; about: string; version: number; tries?: number; nodes: FlowNode[]; edges: Edge[]; publishedAt?: number; issues?: string[] }
export interface Skill { id: string; name: string; about: string; body: string }
export interface Use { setup: number; read: number; wrote: number; reread: number; replies: number }
export interface Visit { seq: number; node: string; at: number; left?: number; out?: string; note?: string; card?: number; code?: number | string; ms?: number; use: Use; models: string[] }
export interface Run {
  id: string; flow: Flow; status: 'running' | 'finished' | 'stuck' | 'stopped' | 'left'; startedAt: number; endedAt: number | null; last: number;
  cwd: string; host: string; node: string; open: boolean; waiting: boolean; steps: Visit[]; total: Use; task: string; source: string | null; instructions: number; sample?: boolean;
}
export interface Repo { dir: string; name: string; stack: string[]; commands: string[] }
