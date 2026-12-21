/**
 * 💌 Personal touches. Leave everything empty ('') for a generic garden.
 *
 * If you set a name, the intro, the random love notes and the golden
 * tulip message become personal.
 */
export default {
  name: '',          // who the garden is for, e.g. 'Ananya'
  from: '',          // who it's from — signs the golden tulip message

  // Optional overrides (empty = sensible default, personalised if name is set)
  introTitle: '',
  introSubtitle: '',
  goldenMessage: '', // shown when someone clicks a golden tulip

  // Your own phrases, mixed in with the built-in languages:
  // extraPhrases: [{ text: 'You are my sunshine', lang: 'Just us' }],
  extraPhrases: [],

  nameChance: 0.35,  // how often a random note mentions the name (0 – 1)
};
