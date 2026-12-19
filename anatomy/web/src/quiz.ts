/**
 * Quiz: questions about the structures the MCAT expects, asked on the model itself. Three kinds of question:
 * name the outlined structure, pick the structure a function belongs to, or find a structure and tap it.
 * A scene that moves adds two more, about its phases: which phase the stopped picture shows, and what happens next.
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
  /** stop a moving scene at a moment of its motion (0 to 1), or let it go (null) */
  pose?(key: string | null, t?: number): void;
  /** the phases of a motion that is only known once its model is loaded (a motion of the body: `body:<motion>:<state>`) */
  motion?(key: string): { loop: boolean; phases: { at: number; name: string; text: string }[] } | null;
}

type Kind = 'name' | 'clue' | 'tap' | 'phase' | 'next';
/** `phase`: for the two kinds about motion, the phase that is put on screen */
interface Question { item: QuizItem; kind: Kind; options: string[]; phase?: number; }
/** how many of the ten questions are about the phases, in a scene that moves */
const PHASE_QUESTIONS = 3;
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
    this.turn++; this.host.onTap(null); this.host.pose?.(null);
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
    this.learn(topic);
    const pool = topic.items.filter((i) => !i.sex || i.sex === this.host.sex());
    const about = this.phaseQuestions(topic, topic.motion?.ask ?? PHASE_QUESTIONS);
    const items = shuffle(pool).slice(0, LENGTH - about.length);
    this.questions = items.map((item, i) => {
      const kinds = ((item.inside ? ['name', 'clue'] : ['name', 'clue', 'tap']) as Kind[]).filter((k) => k !== 'clue' || !item.noClue);
      const kind = kinds[(i + Math.floor(Math.random() * kinds.length)) % kinds.length];
      const options = shuffle([item.label, ...shuffle(pool.filter((x) => x !== item).map((x) => x.label)).slice(0, 3)]);
      return { item, kind, options } as Question;
    });
    for (const q of about) this.questions.splice(Math.floor(Math.random() * (this.questions.length + 1)), 0, q);
    this.ask();
  }

  /** Questions about a moving scene's phases. "Which phase is this": the picture is stopped in the middle of a phase.
   *  "What happens next": the same, the phase is named, and the answer is the one that follows it. */
  private phaseQuestions(topic: QuizTopic, n = PHASE_QUESTIONS): Question[] {
    const m = topic.motion;
    if (!m || m.phases.length < 4) return [];
    const names = m.phases.map((p) => p.name), out: Question[] = [];
    const shown = shuffle(m.phases.map((_, i) => i)).slice(0, n);
    shown.forEach((i, k) => {
      const last = i === m.phases.length - 1, kind: Kind = k % 2 === 1 && (!last || m.loop) && !m.unordered ? 'next' : 'phase';
      const answer = kind === 'next' ? (i + 1) % m.phases.length : i, p = m.phases[answer];
      const others = shuffle(names.filter((_, j) => j !== answer && !(kind === 'next' && j === i))).slice(0, 3);
      out.push({ item: { label: p.name, refs: [], fact: p.text, noClue: true }, kind, options: shuffle([p.name, ...others]), phase: i });
    });
    return out;
  }
  /** a motion of the body has its phases from the body it is built on: fetched once the model is there */
  private learn(topic: QuizTopic) { const m = topic.motion, live = m ? this.host.motion?.(m.key) : null; if (m && live) { m.loop = live.loop; m.phases = live.phases; } }
  /** the moment a phase is shown at: its middle */
  private middle(topic: QuizTopic, i: number) { const ph = topic.motion!.phases, w = topic.motion!.within ?? 0.5; return ph[i].at + ((ph[i + 1]?.at ?? topic.motion!.end ?? 1) - ph[i].at) * w; }
  /** put the whole scene on screen, stopped in a phase */
  private stagePhase(i: number) {
    const topic = this.topic!;
    this.host.show(this.scene, topic.ghost ?? []);
    this.host.outline([]);
    this.host.frame(this.scene, topic.view, 1.12);
    this.host.pose?.(topic.motion!.key, this.middle(topic, i));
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
    const moving = q.phase !== undefined;
    if (moving) this.stagePhase(q.phase!); else this.host.pose?.(null);
    const target = moving ? [] : await this.stage(q.item, q.kind === 'name');
    if (turn !== this.turn) return;
    const options = `<div class="opts">${q.options.map((o) => `<button data-opt="${esc(o)}">${esc(o)}</button>`).join('')}</div>`;
    const what = this.topic!.motion?.what ?? 'phase', thing = this.topic!.itemWhat;
    if (q.kind === 'phase') this.el.innerHTML = `${this.header()}<p class="ask"><small>Which ${what} is this?</small>The motion is stopped at one moment${this.topic!.motion?.key.startsWith('body:') ? ', marked on the graph' : ''}. Which ${what === 'phase' ? 'phase of it' : what} is on screen?</p>${options}`;
    else if (q.kind === 'next') this.el.innerHTML = `${this.header()}<p class="ask"><small>What happens next?</small>On screen: <b>${esc(this.topic!.motion!.phases[q.phase!].name)}</b>. Which phase follows it?</p>${options}`;
    else if (q.kind === 'name') this.el.innerHTML = `${this.header()}<p class="ask"><small>Name it</small>${thing ? `Which ${esc(thing)} does the outlined part belong to?` : 'What is the outlined structure?'}</p>${options}`;
    else if (q.kind === 'clue') this.el.innerHTML = `${this.header()}<p class="ask"><small>Which ${esc(thing ?? 'structure')}?</small>${esc(q.item.fact)}</p>${options}`;
    else this.el.innerHTML = `${this.header()}<p class="ask"><small>Find it</small>Tap the <b>${esc(/^[A-Z][a-z]/.test(q.item.label) && !/^\S+'s\b/.test(q.item.label) ? q.item.label[0].toLowerCase() + q.item.label.slice(1) : q.item.label)}</b> on the model. Turn it if you need to.</p><div class="acts"><button data-show>Show me</button></div>`;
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
    if (q.phase !== undefined) this.stagePhase(q.kind === 'next' ? (q.phase + 1) % this.topic!.motion!.phases.length : q.phase);   // the answer itself, on screen
    else await this.stage(q.item, true);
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
    this.host.pose?.(null);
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
    this.host.pose?.(null);
    await this.stage(topic.items[i], true);
    return topic.items[i].label;
  }
  /** The same for a moving scene's phases: phase `i` on screen, and the questions that would be asked about the motion. */
  async previewPhase(key: string, i: number) {
    const topic = this.all().find((t) => t.key === key)!;
    if (!topic.motion) return null;
    this.turn++; this.topic = topic;
    this.scene = await this.load(topic);
    this.learn(topic);
    this.stagePhase(i);
    return { phase: topic.motion.phases[i].name, questions: this.phaseQuestions(topic, topic.motion.phases.length).map((q) => ({ kind: q.kind, shown: topic.motion!.phases[q.phase!].name, answer: q.item.label, options: q.options })) };
  }

  /** leave the quiz (another tab was opened) */
  stop() { this.turn++; this.host.onTap(null); this.host.pose?.(null); if (this.topic) { this.topic = null; this.host.leave(); } }
}
