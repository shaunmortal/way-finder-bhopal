// @vitest-environment jsdom
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { act, wireEvents } from '../src/actions';
import { initViewport } from '../src/map2d/viewport';
import { buildFloors } from '../src/map2d/draw';
import { G, crowdHour, enterSite, graphs, recompute, state } from '../src/state';
import { renderAll, renderBody } from '../src/ui/render';
import { pName, spotLabel } from '../src/ui/bound';
import { renderAiMsg, renderSugg } from '../src/ui/head';
import { loadGraph } from './helpers';

beforeAll(() => {
  const html = readFileSync(join(__dirname, '..', 'app', 'index.html'), 'utf8');
  document.body.innerHTML = html.slice(html.indexOf('<body>') + 6, html.indexOf('<script type="module"'));
  ['hospital'].forEach((id) => graphs.push(loadGraph(id)));
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as never;
  window.matchMedia ??= (() => ({ matches: false, addEventListener() {} })) as never;
  Element.prototype.scrollIntoView ??= () => {};
  initViewport();
});

const $ = (s: string) => document.querySelector(s)!;

describe.each(['hospital'])('%s renders', (id) => {
  it('home, route, nav and every view in both languages', () => {
    for (const lang of ['en', 'hi'] as const) {
      state.lang = lang;
      enterSite(id);
      buildFloors($('#floors'));
      recompute();
      renderAll();
      expect($('#floors').querySelectorAll('.room').length).toBeGreaterThan(0);
      expect($('#trip').innerHTML).toContain('data-act="navstart"');
      act({ dataset: { act: 'navstart' } });
      const steps = state.route && state.route.status === 'ok' ? state.route.steps.length : 0;
      for (let i = 0; i < steps; i++) act({ dataset: { act: 'next' } });
      expect(state.nav).toBe(false);
      // Feedback is asked only after the first arrival on this phone, never on later trips.
      expect(state.view).toBe(lang === 'en' ? 'fb' : 'home');
      for (const v of ['dir', 'floors', 'where', 'help', 'fb']) {
        act({ dataset: { act: 'view', v } });
        expect($('#body').innerHTML.length).toBeGreaterThan(50);
      }
      expect(document.body.innerHTML).not.toMatch(/undefined|\[object/);
    }
  });
});

describe('trip card', () => {
  it('starts with the speaker on', () => {
    expect(state.voice).toBe(true);
  });

  it('shows where you are and where you are going together, Start navigation under both', () => {
    state.lang = 'en';
    enterSite('hospital', '301');
    state.dest = 'G-07';
    recompute();
    renderAll();
    const trip = $('#head #trip');
    expect(trip.querySelector('.from')!.textContent).toContain(spotLabel('301'));
    expect(trip.querySelector('.to')!.textContent).toContain(pName(G().places['G-07']));
    expect(trip.lastElementChild!.getAttribute('data-act')).toBe('navstart');
    expect($('#body').innerHTML).not.toContain('data-act="navstart"'); // one Start button, not two
  });

  it('drops Start navigation when a toggle leaves no route (body-only re-render)', () => {
    state.lang = 'en';
    enterSite('hospital', '301');
    state.dest = 'G-07';
    recompute();
    renderAll();
    state.dest = null;
    recompute();
    renderBody();
    expect($('#trip .to').textContent).toContain('Search or tap a place below');
    expect($('#trip').innerHTML).not.toContain('data-act="navstart"');
  });
});

describe('navigation mic', () => {
  it('"main 205 ke paas hoon" mid-walk moves you-are-here to 205 and keeps navigating', async () => {
    state.lang = 'en';
    enterSite('hospital', '301');
    state.dest = 'G-07';
    recompute();
    renderAll();
    act({ dataset: { act: 'navstart' } });
    expect(state.nav).toBe(true);
    (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = class {
      onresult?: (e: unknown) => void;
      onend?: () => void;
      start() {
        queueMicrotask(() => {
          this.onresult?.({ resultIndex: 0, results: [Object.assign([{ transcript: 'main 205 ke paas hoon' }], { isFinal: true })] });
          this.onend?.();
        });
      }
      stop() {}
    };
    act({ dataset: { act: 'navMic' } });
    await new Promise((r) => setTimeout(r, 0));
    expect(state.start).toBe(G().site.places.find((p) => p.id === '205')!.via); // the corridor outside 205
    expect(state.nav).toBe(true);
    expect(state.stepIdx).toBe(0);
    expect(state.navNote?.en).toContain('New route from here');
    expect(document.querySelector('.nv-instr')!.textContent).not.toContain('Step out of');
  });
});

describe('moving on without Next', () => {
  const start = () => {
    enterSite('hospital', '301');
    state.dest = 'G-07';
    recompute();
    renderAll();
    act({ dataset: { act: 'navstart' } });
  };

  it('footsteps from the motion sensor move the steps on; standing still does not', () => {
    (window as unknown as { DeviceMotionEvent: unknown }).DeviceMotionEvent = class {};
    let t = 0;
    const motion = (m: number) => {
      const e = new Event('devicemotion') as Event & { accelerationIncludingGravity: unknown };
      Object.defineProperty(e, 'timeStamp', { value: (t += 50) });
      e.accelerationIncludingGravity = { x: 0, y: 0, z: m };
      window.dispatchEvent(e);
    };
    start();
    for (let k = 0; k < 200; k++) motion(9.8 + (k % 2 ? 0.2 : -0.2)); // standing: small jitter
    expect(state.sensor).toBe('yes');
    expect(state.stepIdx).toBe(0);
    // walking: ~2 footsteps a second, each a peak of ~13 m/s²
    for (let k = 0; k < 400 && state.stepIdx === 0; k++) motion(k % 10 < 3 ? 13 : 9);
    expect(state.stepIdx).toBe(1);
    act({ dataset: { act: 'navend' } });
  });

  it('a phone that sends only acceleration (no gravity) still counts footsteps', () => {
    start();
    state.sensor = 'unknown';
    let t = 1e6;
    for (let k = 0; k < 400 && state.stepIdx === 0; k++) {
      const e = new Event('devicemotion') as Event & { acceleration: unknown; accelerationIncludingGravity: unknown };
      Object.defineProperty(e, 'timeStamp', { value: (t += 50) });
      e.accelerationIncludingGravity = null;
      e.acceleration = { x: 0, y: 0, z: k < 100 ? 0.1 * (k % 2) : k % 10 < 3 ? 3 : 0 };
      window.dispatchEvent(e);
    }
    expect(state.sensor).toBe('yes');
    expect(state.stepIdx).toBe(1);
    act({ dataset: { act: 'navend' } });
  });

  it('walking back moves the dot back; walking on resumes from there', () => {
    (window as unknown as { DeviceMotionEvent: unknown }).DeviceMotionEvent = class {};
    let t = 0;
    const orient = (alpha: number) => {
      const e = new Event('deviceorientation') as Event & { alpha: number };
      e.alpha = alpha;
      window.dispatchEvent(e);
    };
    const step = () => {
      for (let k = 0; k < 10; k++) {
        const e = new Event('devicemotion') as Event & { accelerationIncludingGravity: unknown };
        Object.defineProperty(e, 'timeStamp', { value: (t += 50) });
        e.accelerationIncludingGravity = { x: 0, y: 0, z: k < 3 ? 13 : 9 };
        window.dispatchEvent(e);
      }
    };
    enterSite('hospital', 'GF-GATE3');
    state.dest = 'G-20';
    recompute();
    renderAll();
    act({ dataset: { act: 'navstart' } });
    orient(200);
    while (state.stepIdx === 0) step(); // leave the start step
    for (let k = 0; k < 4; k++) step(); // learn the heading on the first walk
    const before = state.walked,
      idx = state.stepIdx;
    orient(20); // turned round: the dot walks back with the visitor
    for (let k = 0; k < 3; k++) step();
    expect(state.stepIdx).toBe(idx);
    expect(state.walked).toBeLessThan(before);
    const back = state.walked;
    orient(200); // forward again, from where they really are
    for (let k = 0; k < 2; k++) step();
    expect(state.walked).toBeGreaterThan(back);
    expect(state.walked).toBeLessThan(before + 0.01);
    act({ dataset: { act: 'navend' } });
  });

  it('demo walk plays the route by a timer', async () => {
    const { vi } = await import('vitest');
    vi.useFakeTimers();
    try {
      start();
      act({ dataset: { act: 'demo' } });
      expect(state.stepIdx).toBe(0);
      vi.advanceTimersByTime(state.autoDur * 1000 + 10);
      expect(state.stepIdx).toBe(1);
      expect($('.nv-prog .fill')).toBeTruthy();
      act({ dataset: { act: 'demo' } });
      vi.advanceTimersByTime(600_000);
      expect(state.stepIdx).toBe(1);
      act({ dataset: { act: 'navend' } });
    } finally {
      vi.useRealTimers();
    }
  });
});

let wired = false;
const wire = () => {
  if (!wired) wireEvents(); // document listeners: add them once per file
  wired = true;
};

describe('changing where you are', () => {
  it('Change turns the search box into "where are you": suggestions and Enter set the start', () => {
    wire();
    state.lang = 'en';
    enterSite('hospital', '301');
    state.dest = null;
    recompute();
    renderAll();
    act({ dataset: { act: 'view', v: 'where' } });
    expect($('#askForm .ask-label').textContent).toBe('Search where you are');
    const q = $('#q') as HTMLInputElement;
    q.focus();
    q.value = 'registration';
    q.dispatchEvent(new Event('input', { bubbles: true }));
    expect($('#sugg').innerHTML).toContain('data-act="start"');
    expect($('#sugg').innerHTML).not.toContain('data-act="dest"');
    $('#askForm').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(state.start).toBe('GF-REG');
    expect(state.view).toBe('home');
    expect($('#askForm .ask-label').textContent).toBe('Where do you need to go?');
    expect(($('#q') as HTMLInputElement).value).toBe('');
  });

  it('suggests common spots (gates first) as chips, and a tap sets where you are', () => {
    wire();
    state.lang = 'en';
    enterSite('hospital', 'GF-GATE3');
    renderAll();
    act({ dataset: { act: 'view', v: 'where' } });
    const chips = [...document.querySelectorAll<HTMLButtonElement>('#head .quick .chip')];
    expect(chips.map((c) => c.dataset.id).slice(0, 2)).toEqual(['GF-GATE1', 'GF-GATE2']);
    expect(chips.every((c) => c.dataset.act === 'start' && c.dataset.id !== 'GF-GATE3')).toBe(true);
    chips.find((c) => c.dataset.id === 'GF-REG')!.click();
    expect(state.start).toBe('GF-REG');
    expect(state.view).toBe('home');
  });
});

describe('crowd time picker', () => {
  it('picking 10 am estimates crowds for 10 am and keeps the choice after re-render', () => {
    wire();
    state.lang = 'en';
    enterSite('hospital', 'GF-GATE3');
    state.dest = 'G-07';
    recompute();
    renderAll();
    const sel = $('#tg-hour') as HTMLSelectElement;
    sel.value = '10';
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    expect(crowdHour()).toBe(10);
    expect(($('#tg-hour') as HTMLSelectElement).value).toBe('10');
    const fresh = $('#tg-hour') as HTMLSelectElement; // the body re-rendered: a new select
    fresh.value = '';
    fresh.dispatchEvent(new Event('change', { bubbles: true }));
    expect(state.hourPick).toBeNull();
  });
});

describe('AI name on screen', () => {
  it('says Google Gemini when Gemini answers, plain AI otherwise (laptop mode)', () => {
    state.lang = 'en';
    state.view = 'home';
    enterSite('hospital');
    state.aiOn = true;
    for (const [gemini, name] of [
      [true, 'Google Gemini'],
      [false, 'AI'],
    ] as const) {
      state.aiGemini = gemini;
      renderAll();
      const q = $('#q') as HTMLInputElement;
      q.focus();
      q.value = 'blood';
      renderSugg();
      expect($('#sugg .sg-ai').textContent).toBe(`Ask ${name}: “blood”`);
      state.ai = { status: 'done', src: 'ai', en: 'Blood Bank is on the First Floor.' };
      renderAiMsg();
      expect($('#aimsg .src').textContent).toBe(name);
    }
    state.aiOn = false;
    state.ai = { status: 'idle' };
  });
});
