/**
 * 🌷 Tulip garden config — edit freely, the page hot-reloads.
 *
 * colors:  every tulip colour that can grow.
 *   name    label shown in the settings panel
 *   petal   main petal colour (hex)
 *   tip     colour the petal fades into at the tip (hex)
 *   weight  how common it is relative to the others (0 = disabled)
 *
 * Tip: you can also add colours live with the ✿ settings panel (or press G).
 * Panel changes are saved in your browser until you edit this file again.
 */
export default {
  colors: [
    { name: 'White',  petal: '#fbf8ef', tip: '#fffdf8', weight: 1 },
    { name: 'Yellow', petal: '#ffc400', tip: '#ffe75c', weight: 1 },

    // Uncomment or add your own:
    // { name: 'Blush',    petal: '#ffb3c7', tip: '#ffe3ea', weight: 0.6 },
    // { name: 'Red',      petal: '#e8253f', tip: '#ff6b6b', weight: 0.5 },
    // { name: 'Purple',   petal: '#7d3c98', tip: '#c39bd3', weight: 0.4 },
    // { name: 'Orange',   petal: '#ff8c2a', tip: '#ffc078', weight: 0.4 },
    // { name: 'Lavender', petal: '#c8b6ff', tip: '#eee6ff', weight: 0.4 },
  ],

  // How colours are arranged:
  //   'drifts' – soft natural patches of colour (default)
  //   'mixed'  – every tulip picks a random colour
  //   'rows'   – Dutch-style stripes, one colour per row
  layout: 'drifts',

  density: 1,            // 0.3 – 2   (tulips per square metre multiplier)
  wind: 1,               // 0 – 2     (breeze strength)
  autoWander: false,     // true = the camera slowly strolls on its own
  walkSpeed: 0.55,       // 0 – 2     (auto-wander speed, metres/second)
  fullscreen: true,      // go full screen when entering the garden (toggle any time with F)
  night: false,          // start in night mode (toggle any time with N)
  goldenChance: 1 / 3500, // rare golden tulips — click one for a surprise
  quality: 'ultra',      // 'ultra' (shadows, bloom, max detail) or 'high' (faster on older machines)
  volume: 0.7,           // 0 – 1     (music volume)
  loveNoteEvery: [16, 40], // seconds between random "love you" notes [min, max]
};
