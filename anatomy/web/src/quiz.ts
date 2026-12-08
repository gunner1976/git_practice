/**
 * Quiz: questions about the structures the MCAT expects, asked on the model itself. Three kinds of question:
 * name the outlined structure, pick the structure a function belongs to, or find a structure and tap it.
 */
import type { OrganMesh } from './loader';
import { TOPICS, type QuizItem, type QuizTopic, type View } from './study';

export interface QuizHost {
  /** the meshes of these references, loading their systems if need be */
  need(refs: string[]): Promise<OrganMesh[]>;
  /** draw only these, with these systems see-through behind them */
  show(meshes: OrganMesh[], ghost: string[]): void;
  outline(meshes: OrganMesh[]): void;
  frame(meshes: OrganMesh[], view: View, pad?: number): void;
  /** back to the whole body */
  leave(): void;
  /** while set, a tap on the model is an answer and goes here */
  onTap(fn: ((m: OrganMesh | null) => void) | null): void;
  open(): void;
  /** the body shown: some topics and structures are on one only */
  sex(): 'm' | 'f';
  /** topics besides those of study.ts (the microscopic scenes) */
  extra?(): QuizTopic[];
}

type Kind = 'name' | 'clue' | 'tap';
interface Question { item: QuizItem; kind: Kind; options: string[]; }
const LENGTH = 10;
const STORE = 'anatomy.quiz.v1';
const shuffle = <T>(a: T[]) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]!));

export class Quiz {
  private topic: QuizTopic | null = null;
  private questions: Question[] = [];
  private at = 0;
  private right = 0;
  private scene: OrganMesh[] = [];
  private filter: string[] | null = null;
  /** bumped whenever the quiz moves on, so a late answer to an old question is dropped */
  private turn = 0;
  get running() { return !!this.topic; }

  constructor(private el: HTMLElement, private host: QuizHost) {}
  private all() { return [...TOPICS, ...(this.host.extra?.() ?? [])]; }

  private best(): Record<string, number> { try { return JSON.parse(localStorage.getItem(STORE) ?? '{}'); } catch { return {}; } }
  private save(key: string, score: number) { try { const b = this.best(); if (!(score <= (b[key] ?? -1))) { b[key] = score; localStorage.setItem(STORE, JSON.stringify(b)); } } catch { /* private window: scores are not kept */ } }

  /** the list of topics; `only` narrows it to those of one study system */
  home(only: string[] | null = this.filter) {
    this.turn++; this.host.onTap(null);
    if (this.topic) { this.topic = null; this.host.leave(); }
    this.filter = only;
    const best = this.best();
    const here = this.all().filter((t) => !t.sex || t.sex === this.host.sex());
    const topics = only ? here.filter((t) => only.includes(t.key)) : here;
    this.el.innerHTML = `<h2>Quiz</h2><p class="lead">Ten questions on the model: name what is outlined, match a function to its structure, or find a structure and tap it.</p>
      <div class="list">${topics.map((t, i) => `${t.group && t.group !== topics[i - 1]?.group ? `<label>${esc(t.group)}</label>` : ''}<button data-topic="${t.key}">${esc(t.label)}<small>${best[t.key] !== undefined ? `best ${Math.round(best[t.key] * 100)}%` : `${t.items.length} ${t.group ? 'parts' : 'structures'}`}</small></button>`).join('')}</div>
      ${only ? '<div class="acts"><button data-all>All topics</button></div>' : ''}`;
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-topic]')) b.onclick = () => this.start(b.dataset.topic!);
    const all = this.el.querySelector<HTMLButtonElement>('[data-all]'); if (all) all.onclick = () => this.home(null);
  }

  async start(key: string) {
    const topic = this.all().find((t) => t.key === key);
    if (!topic) return;
    const turn = ++this.turn;
    this.topic = topic; this.at = 0; this.right = 0;
    this.el.innerHTML = `<h2>${esc(topic.label)}</h2><p class="lead">Loading the model…</p>`;
    this.host.open();
    // the model first: a microscopic scene learns what can be asked about its parts when it is built
    try { this.scene = await this.load(topic); }
    catch (e) { if (turn === this.turn) { this.topic = null; this.el.innerHTML = `<h2>${esc(topic.label)}</h2><p class="lead">The model for this topic did not load (${esc(String((e as Error).message ?? e))}).</p><div class="acts"><button data-back>Back</button></div>`; this.el.querySelector<HTMLButtonElement>('[data-back]')!.onclick = () => this.home(); } return; }
    if (turn !== this.turn) return;
    const pool = topic.items.filter((i) => !i.sex || i.sex === this.host.sex());
    const items = shuffle(pool).slice(0, LENGTH);
    this.questions = items.map((item, i) => {
      const kinds = ((item.inside ? ['name', 'clue'] : ['name', 'clue', 'tap']) as Kind[]).filter((k) => k !== 'clue' || !item.noClue);
      const kind = kinds[(i + Math.floor(Math.random() * kinds.length)) % kinds.length];
      const options = shuffle([item.label, ...shuffle(pool.filter((x) => x !== item).map((x) => x.label)).slice(0, 3)]);
      return { item, kind, options };
    });
    this.ask();
  }

  /** everything a topic puts on screen; the see-through layers are fetched with it */
  private async load(topic: QuizTopic) {
    await this.host.need((topic.ghost ?? []).map((g) => `sys:${g}`));
    return this.host.need([...topic.scene, ...topic.items.flatMap((i) => i.refs)]);
  }

  private async stage(item: QuizItem, reveal: boolean) {
    const topic = this.topic!;
    const target = await this.host.need(item.refs);
    const off = reveal && item.hide ? new Set(await this.host.need(item.hide)) : null;
    const shown = off ? this.scene.filter((m) => !off.has(m) || target.includes(m)) : this.scene;
    this.host.show(shown, topic.ghost ?? []);
    this.host.outline(reveal ? target : []);
    const view = reveal ? item.view ?? topic.view : topic.view;
    // a small structure in a large scene: move in on it, but keep its surroundings in the picture
    this.host.frame(reveal ? target : this.scene, view, reveal ? -1 : 1.12);
    return target;
  }

  private header() {
    const n = this.questions.length;
    return `<div class="progress"><span>${esc(this.topic!.label)}</span><span>${this.at + 1} of ${n} · ${this.right} right</span></div><div class="bar"><i style="width:${(this.at / n) * 100}%"></i></div>`;
  }

  private async ask() {
    const turn = ++this.turn;
    const q = this.questions[this.at];
    if (!q) return this.finish();
    const target = await this.stage(q.item, q.kind === 'name');
    if (turn !== this.turn) return;
    const options = `<div class="opts">${q.options.map((o) => `<button data-opt="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    if (q.kind === 'name') this.el.innerHTML = `${this.header()}<p class="ask"><small>Name it</small>What is the outlined structure?</p>${options}`;
    else if (q.kind === 'clue') this.el.innerHTML = `${this.header()}<p class="ask"><small>Which structure?</small>${esc(q.item.fact)}</p>${options}`;
    else this.el.innerHTML = `${this.header()}<p class="ask"><small>Find it</small>Tap the <b>${esc(q.item.label.toLowerCase().replace(/^(.)/, (c) => c))}</b> on the model. Turn it if you need to.</p><div class="acts"><button data-show>Show me</button></div>`;
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-opt]')) b.onclick = () => this.answer(b.dataset.opt === q.item.label, b.dataset.opt!);
    const show = this.el.querySelector<HTMLButtonElement>('[data-show]'); if (show) show.onclick = () => this.answer(false, null);
    this.host.onTap(q.kind === 'tap' ? (m) => { if (m) this.answer(target.includes(m), this.labelOf(m)); } : null);
    this.host.open();
  }

  /** what she tapped, in the topic's own words where it is one of the topic's structures */
  private labelOf(m: OrganMesh) { return m.userData.organ.name; }

  private async answer(ok: boolean, picked: string | null) {
    const turn = ++this.turn;
    this.host.onTap(null);
    const q = this.questions[this.at];
    if (ok) this.right++;
    for (const b of this.el.querySelectorAll<HTMLButtonElement>('[data-opt]')) { b.disabled = true; if (b.dataset.opt === q.item.label) b.classList.add('right'); else if (b.dataset.opt === picked) b.classList.add('wrong'); }
    this.el.querySelector('[data-show]')?.parentElement?.remove();
    await this.stage(q.item, true);
    if (turn !== this.turn) return;
    const last = this.at === this.questions.length - 1;
    const wrong = q.kind === 'tap' && picked ? `You tapped the ${esc(picked.toLowerCase())}. ` : '';
    this.el.insertAdjacentHTML('beforeend', `<p class="verdict ${ok ? 'right' : 'wrong'}">${ok ? 'Right' : picked === null ? 'Here it is' : 'Not quite'}</p><p class="fact">${ok ? '' : wrong}<b>${esc(q.item.label)}.</b> ${esc(q.item.fact)}</p><div class="acts"><button class="pri" data-next>${last ? 'See the score' : 'Next'}</button></div>`);
    this.el.querySelector<HTMLButtonElement>('[data-next]')!.onclick = () => { this.at++; this.ask(); };
    this.host.open();
    this.el.querySelector('[data-next]')!.scrollIntoView({ block: 'nearest' });
  }

  private finish() {
    const topic = this.topic!, n = this.questions.length;
    this.save(topic.key, this.right / n);
    this.host.outline([]);
    this.host.show(this.scene, topic.ghost ?? []);
    this.host.frame(this.scene, topic.view, 1.12);
    this.el.innerHTML = `<h2>${esc(topic.label)}</h2><p class="score">${this.right} / ${n}</p><p class="lead">${this.right === n ? 'All of them.' : this.right >= n * 0.7 ? 'Most of them. Go again for the ones you missed.' : 'Go through the structures in Explore, then try again.'}</p>
      <div class="acts"><button class="pri" data-again>Again</button><button data-topics>Other topics</button></div>`;
    this.el.querySelector<HTMLButtonElement>('[data-again]')!.onclick = () => this.start(topic.key);
    this.el.querySelector<HTMLButtonElement>('[data-topics]')!.onclick = () => this.home();
  }

  /** For checking the bank (scripts, the console): put one item on screen the way its answer is revealed. */
  async preview(key: string, i: number) {
    const topic = this.all().find((t) => t.key === key)!;
    this.turn++; this.topic = topic;
    this.scene = await this.load(topic);
    await this.stage(topic.items[i], true);
    return topic.items[i].label;
  }

  /** leave the quiz (another tab was opened) */
  stop() { this.turn++; this.host.onTap(null); if (this.topic) { this.topic = null; this.host.leave(); } }
}
