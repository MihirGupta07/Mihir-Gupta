// What each place says. Every fact comes from src/data/constants.js, so the game never needs its own copy.
import { PROJECTS, EXPERIENCE, SKILLS } from '@/data/constants';

const PLACE_PROJECT = { luce: 'Luce', vows: 'vows.rsvp', calo: 'calo', geohide: 'GeoHide' };
const PLACE_COMPANY = { ivory: 'Ivory', almond: 'Almond', byjus: 'BYJU’S' };
export const projectFor = (place) => PROJECTS.find((p) => p.title === PLACE_PROJECT[place]);
export const jobFor = (place) => EXPERIENCE.find((e) => e.company === PLACE_COMPANY[place]);

// The four with a building in the city come first
const mapped = Object.values(PLACE_PROJECT);
export const BLACKLIST = [...mapped.map((t) => PROJECTS.find((p) => p.title === t)), ...PROJECTS.filter((p) => !mapped.includes(p.title))].filter(Boolean);
export const placeOfProject = (p) => Object.keys(PLACE_PROJECT).find((k) => PLACE_PROJECT[k] === p.title);

// Skills are shown with evidence from the data (projects and jobs that name them) rather than a made-up percentage.
const words = (name) => name.toLowerCase().split(/[/(),]/).map((w) => w.trim().replace(/\.js$/, '').replace(/s$/, '')).filter((w) => w.length > 2 && w !== 'es6+');
const names = (text, name) => { const s = ` ${text.toLowerCase().replace(/\.js/g, '').replace(/js\b/g, '')} `; return words(name).some((w) => new RegExp(`[^a-z]${w.replace(/[^a-z0-9 ]/g, '.')}s?[^a-z]`).test(s)); };
const evidence = (name) => ({
  name,
  used: PROJECTS.filter((p) => p.technologies.some((t) => names(t, name))).map((p) => p.title),
  jobs: EXPERIENCE.filter((e) => names([e.description, ...(e.achievements ?? [])].join(' '), name)).map((e) => e.company),
});
export const SKILL_GROUPS = [['Frontend engineering', 'frontend'], ['Backend and data', 'backend'], ['AI systems', 'ai_systems'], ['Cloud and tools', 'tools']]
  .map(([title, k]) => ({ title, skills: SKILLS[k].map((s) => evidence(s.name)) }));
