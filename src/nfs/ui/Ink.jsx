import { memo } from 'react';
import { gothic, splash, TAG } from './lettering';

/** A page name in blackletter. as: the heading level it stands for */
export const Gothic = memo(function Gothic({ as: H = 'h2', children }) {
  const { d, w } = gothic(children);
  return <H className="gothic" aria-label={children}><svg viewBox={`0 -8.4 ${w} 11.4`} style={{ '--w': w / 11.4 }} aria-hidden="true"><path d={d} /></svg></H>;
});
const BLOT = splash(41, 400, 210, { blots: 13, spray: 130, runs: 9, spiky: 0.5 }), BURST = splash(97, 400, 70, { blots: 13, spray: 60, runs: 6, spiky: 0.75 }), SMEAR = splash(23, 260, 56, { blots: 9, spray: 30, runs: 0, spiky: 0.4 });
export const Blot = () => <svg className="blot" viewBox="-240 -130 480 260" aria-hidden="true"><path d={BLOT} /></svg>;
export const Smear = () => <svg className="smear" viewBox="-140 -34 280 68" preserveAspectRatio="none" aria-hidden="true"><path d={SMEAR} /></svg>;
export const Tag = ({ className = '' }) => <svg className={`tag ${className}`} viewBox="-16 -34 160 110" aria-hidden="true"><path d={TAG} /></svg>;
export const Logo = ({ as: H = 'h1' }) => (
  <H className="logo" aria-label="Most Wanted: Mihir Gupta"><svg viewBox="-236 -64 472 128" aria-hidden="true">
    <path className="paper" d={BURST} /><path className="strip" d="M-150 -33H166L158 -14H-158Z" />
    <text className="who" x="2" y="-17">Mihir Gupta</text><text className="what" x="0" y="26">Most Wanted</text>
    <path className="slash" d="M-205 6-176 -4M-214 20-180 12M178 2 210 -9M182 17 218 8" />
  </svg></H>
);

// The carousel's icons, 48 across
const CAR = 'M9 26 14 15Q15 13 18 13H30Q33 13 34 15L39 26M9 26H39Q43 27 43 32V38H5V32Q5 27 9 26ZM7 38V42H13V38M35 38V42H41V38M10 32H16M32 32H38M20 33H28';
const ICONS = {
  continue: [CAR, 'M20 1 30 6 20 11Z'], roam: [CAR, 'M9 2V12M9 3H17L14.500 5.500 17 8H9M39 2V12M39 3H31L33.500 5.500 31 8H39'], profile: ['M24 5A10 10 0 1 0 24 25 10 10 0 1 0 24 5ZM6 44C6 33 14 30 24 30S42 33 42 44Z'],
  blacklist: ['M9 6H39V44H9ZM17 2H31V10H17ZM15 19H18M23 19H33M15 27H18M23 27H33M15 35H18M23 35H33'], career: ['M5 15H43V41H5ZM17 15V8H31V15M5 26H20M28 26H43M20 22H28V31H20Z'],
  rapsheet: ['M4 8H44V40H4ZM17 15A5 5 0 1 0 17 25 5 5 0 1 0 17 15ZM9 35C9 30 12 28 17 28S25 30 25 35M30 17H39M30 24H39M30 31H39'], resume: ['M10 4H30L39 13V44H10ZM30 4V13H39M24 19V35M17 28 24 35 31 28'],
  contact: ['M4 10H44V38H4ZM4 11 24 27 44 11M4 38 18 23M44 38 30 23'], settings: ['M24 16A8 8 0 1 0 24 32 8 8 0 1 0 24 16ZM21 4H27L28 10 32.500 12 37.500 8.500 41.500 13 38 18 39.500 22 45 23V28L39 29 37 33 40 38 35.500 42 30.500 38.500 27 40 26 45H21L20 39.500 15.500 38 10.500 41 6.500 36.500 10 32 8.500 28 3 27V21L9 20 11 15.500 7.500 10.500 12 6.500 17 10 20 8.500Z'],
  radio: ['M4 16H44V42H4ZM10 16 36 4M15 22A7 7 0 1 0 15 36 7 7 0 1 0 15 22ZM28 23H39M28 29H39M28 35H34'],
  cars: [CAR, 'M12 6H36M17 1.500 12 6 17 10.500M31 1.500 36 6 31 10.500'], resumeplay: ['M12 5 41 24 12 43Z'], reset: ['M40 24A16 16 0 1 1 34 11.5M35 3V13H25'], map: ['M4 10 17 5 31 10 44 5V38L31 43 17 38 4 43ZM17 5V38M31 10V43'], exit: ['M26 6H7V42H26M18 24H43M34 15 43 24 34 33'],
};
export const Icon = ({ name }) => <svg className="icon" viewBox="-2 -2 52 52" aria-hidden="true">{ICONS[name].map((d) => <path key={d} d={d} />)}</svg>;
/** The LOADING light bar */
export const LightBar = ({ over }) => (
  <div className={`boot ${over ? 'over' : ''}`} role="status"><div className="lightbar"><i className="blue" /><i className="clear" /><i className="red" /><p>LOADING...</p></div></div>
);
