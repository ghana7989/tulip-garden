import GUI from 'lil-gui';
import { saveSettings, clearSettings } from '../settings.js';

const PRESETS = [
  { name: 'Blush', petal: '#ffb3c7', tip: '#ffe3ea' },
  { name: 'Red', petal: '#e8253f', tip: '#ff7a7a' },
  { name: 'Purple', petal: '#7d3c98', tip: '#c9a4dd' },
  { name: 'Orange', petal: '#ff8c2a', tip: '#ffc078' },
  { name: 'Lavender', petal: '#c8b6ff', tip: '#f0e9ff' },
  { name: 'Peach', petal: '#ffbe98', tip: '#ffe6d3' },
  { name: 'Magenta', petal: '#d6247a', tip: '#ff8fc4' },
  { name: 'Night', petal: '#3b1f4a', tip: '#7a4e8c' },
];

export function createSettingsPanel(settings, { onRebuild, onWind, onVolume, onNight, onWander, onQuality, onFullscreen }) {
  const gui = new GUI({ title: '✿ Garden', width: 290 });
  gui.hide();

  let t;
  const rebuildSoon = () => { clearTimeout(t); t = setTimeout(() => { onRebuild(); saveSettings(settings); }, 180); };
  const save = () => saveSettings(settings);

  const view = gui.addFolder('View');
  view.add(settings, 'night').name('Night mode').listen().onChange(onNight);
  if (onFullscreen) view.add(settings, 'fullscreen').name('Start full screen').listen().onChange(onFullscreen);
  view.add(settings, 'autoWander').name('Auto-wander').listen().onChange(onWander);
  view.add(settings, 'walkSpeed', 0, 2, 0.01).name('Wander speed').onChange(save);
  view.add(settings, 'quality', { 'Ultra (shadows, bloom)': 'ultra', 'High (faster)': 'high' }).name('Quality')
    .onChange(() => { save(); onQuality(); });

  const colors = gui.addFolder('Tulip colours');
  const actions = {
    add() {
      const used = new Set(settings.colors.map((c) => c.name));
      const p = PRESETS.find((x) => !used.has(x.name)) || { name: `Colour ${settings.colors.length + 1}`, petal: '#ffffff', tip: '#ffffff' };
      settings.colors.push({ ...p, weight: 1 });
      renderColors();
      rebuildSoon();
    },
  };
  colors.add(actions, 'add').name('＋ Add a colour');

  function renderColors() {
    [...colors.folders].forEach((f) => f.destroy());
    settings.colors.forEach((c, i) => {
      const f = colors.addFolder(c.name || `Colour ${i + 1}`);
      f.add(c, 'name').name('Name').onFinishChange((v) => { f.title(v); save(); });
      f.addColor(c, 'petal').name('Petal').onChange(rebuildSoon);
      f.addColor(c, 'tip').name('Tip').onChange(rebuildSoon);
      f.add(c, 'weight', 0, 3, 0.05).name('How common').onChange(rebuildSoon);
      f.add({ remove() { settings.colors.splice(i, 1); renderColors(); rebuildSoon(); } }, 'remove').name('Remove');
      f.close();
    });
  }
  renderColors();

  const garden = gui.addFolder('Garden');
  garden.add(settings, 'layout', { 'Soft drifts': 'drifts', Mixed: 'mixed', 'Dutch rows': 'rows' }).name('Layout').onChange(rebuildSoon);
  garden.add(settings, 'density', 0.3, 2, 0.05).name('Density').onFinishChange(rebuildSoon);
  garden.add(settings, 'wind', 0, 2, 0.01).name('Breeze').onChange((v) => { onWind(v); save(); });

  const sound = gui.addFolder('Sound');
  sound.add(settings, 'volume', 0, 1, 0.01).name('Music volume').onChange((v) => { onVolume(v); save(); });

  gui.add({ reset() { clearSettings(); location.reload(); } }, 'reset').name('↺ Reset to config file');

  return {
    toggle() { if (gui._hidden) gui.show(); else gui.hide(); return !gui._hidden; },
  };
}
