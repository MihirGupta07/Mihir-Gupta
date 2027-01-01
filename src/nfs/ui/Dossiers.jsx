import { useEffect, useRef } from 'react';
import { PERSONAL_INFO, SOCIAL_LINKS, CONTACT_INFO, EXPERIENCE, EDUCATION, RESEARCH, STATS, FUN_FACTS } from '@/data/constants';
import { useGame, openDossier, goBack, setWaypoint, set } from '../store';
import { placeById } from '../city';
import { projectFor, jobFor, placeOfProject, BLACKLIST, SKILL_GROUPS } from '../content';
import { click, confirm } from '../audio';
import { Gothic } from './Ink';
import { Hints } from './Menus';

const Ext = ({ href, children, main }) => (href ? <a className={main ? 'act main' : 'act'} href={href} target={href.startsWith('mailto') ? undefined : '_blank'} rel="noreferrer">{children}</a> : null);
const Resume = ({ main }) => <a className={main ? 'act main' : 'act'} href={PERSONAL_INFO.resume} download="Mihir-Gupta-Resume.pdf">Download résumé</a>;
const Chips = ({ list }) => <ul className="chips">{list.map((t) => <li key={t}>{t}</li>)}</ul>;

function Project({ id }) {
  const p = projectFor(id) ?? BLACKLIST.find((q) => q.title === id) ?? BLACKLIST[0], i = BLACKLIST.indexOf(p), n = BLACKLIST.length;
  const to = (k) => { click(); openDossier('project', BLACKLIST[(k + n) % n].title); }, place = placeOfProject(p);
  return {
    kicker: `Number ${i + 1} of ${n}`, title: p.title,
    body: (
      <div className="split">
        <figure><img src={p.image} alt={`${p.title} screenshot`} /></figure>
        <div>
          <p className="big">{p.description}</p>
          <h3>Built with</h3><Chips list={p.technologies} />
          {place && <p className="where">Parked at {placeById[place].name}.</p>}
          <div className="pager"><button onClick={() => to(i - 1)}>Previous</button><button onClick={() => { click(); openDossier('blacklist'); }}>All {n}</button><button onClick={() => to(i + 1)}>Next</button></div>
        </div>
      </div>
    ),
    acts: <><Ext href={p.liveUrl} main>View live project</Ext><Ext href={p.githubUrl}>View source code</Ext></>,
  };
}
const Blacklist = () => ({
  title: 'Projects',
  body: (
    <ol className="blacklist" data-menu>
      {BLACKLIST.map((p, i) => (
        <li key={p.title}><button onClick={() => { confirm(); openDossier('project', p.title); }}>
          <i>{i + 1}</i><img src={p.image} alt="" loading="lazy" /><span><b>{p.title}</b>{p.technologies.slice(0, 3).join(', ')}</span>
        </button></li>
      ))}
    </ol>
  ),
});
const Job = ({ e, open }) => (
  <article className={`job ${open ? 'open' : ''}`}>
    <header><h3>{e.company}</h3><p>{e.title}</p><p>{e.period}<br />{e.location}</p></header>
    <div>{e.description && <p className={open ? 'big' : ''}>{e.description}</p>}{e.achievements?.length > 0 && <ul>{e.achievements.map((a) => <li key={a}>{a}</li>)}</ul>}</div>
  </article>
);
function Career({ id }) {
  const job = jobFor(id), rest = EXPERIENCE.filter((e) => e !== job);
  return { title: job ? job.company : 'Career history', body: <>{job && <Job e={job} open />}{job && <h3 className="rule">Everywhere else</h3>}{rest.map((e) => <Job key={e.id} e={e} />)}</>, acts: <Resume main /> };
}
const Profile = () => ({
  title: PERSONAL_INFO.name,
  body: (
    <div className="split portrait">
      <figure><img src={PERSONAL_INFO.avatar} alt={PERSONAL_INFO.name} /></figure>
      <div>
        <p className="big">{PERSONAL_INFO.tagline}</p><p>{PERSONAL_INFO.description}</p>
        <dl className="stats">{STATS.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>
        <p className="where">{PERSONAL_INFO.location}. {CONTACT_INFO.availability}.</p>
      </div>
    </div>
  ),
  acts: <><Resume main /><Ext href={SOCIAL_LINKS.github}>GitHub</Ext><Ext href={SOCIAL_LINKS.linkedin}>LinkedIn</Ext><Ext href={SOCIAL_LINKS.medium}>Medium</Ext></>,
});
const Papers = () => RESEARCH.map((r) => (
  <article className="job" key={r.id}><header><h3>Paper {r.id}</h3><p>{r.publication}</p></header><div><p className="big">{r.title}</p><p>{r.abstract}</p><Ext href={r.url}>Read the paper</Ext></div></article>
));
const School = () => EDUCATION.map((e) => <article className="job" key={e.id}><header><h3>{e.school}</h3><p>{e.period}<br />{e.location}</p></header><div><p className="big">{e.degree}</p></div></article>);
const Education = () => ({ kicker: 'Rosewood', title: 'Education and research', body: <><School /><Papers /></> });
const RapSheet = () => ({
  title: 'Records',
  body: (
    <>
      <dl className="stats wide">{STATS.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>)}</dl>
      <h3 className="rule">Milestones</h3>
      {EXPERIENCE.filter((e) => e.achievements?.length).map((e) => <article className="job" key={e.id}><header><h3>{e.company}</h3><p>{e.period}</p></header><div><ul>{e.achievements.slice(0, 2).map((a) => <li key={a}>{a}</li>)}</ul></div></article>)}
      <h3 className="rule">Education</h3><School /><h3 className="rule">Published research</h3><Papers />
    </>
  ),
  acts: <Resume main />,
});
const Skills = () => ({
  kicker: 'Engineering workshop', title: 'What is under the bonnet',
  body: (
    <>
      <p className="big">No made-up percentages. Each bar is a Blacklist project that lists the part, and names are the employers where it was used.</p>
      <div className="bench">{SKILL_GROUPS.map((g) => (
        <section key={g.title}><h3>{g.title}</h3><ul>{g.skills.map((s) => (
          <li key={s.name} title={s.used.join(', ')}><span>{s.name}</span>
            {s.jobs.length > 0 && <small>{s.jobs.join(', ')}</small>}
            {s.used.length > 0 && <i role="img" aria-label={`In ${s.used.length} projects: ${s.used.join(', ')}`}>{s.used.map((u) => <u key={u} />)}</i>}</li>
        ))}</ul></section>
      ))}</div>
    </>
  ),
  acts: <button className="act main" onClick={() => { click(); openDossier('blacklist'); }}>See the projects</button>,
});
const ResumeDoc = () => ({ title: PERSONAL_INFO.name, body: <div className="sheet"><p className="big">{PERSONAL_INFO.tagline}</p><p>{PERSONAL_INFO.description}</p><p className="where">{CONTACT_INFO.availability}.</p></div>, acts: <><Resume main /><Ext href={PERSONAL_INFO.resume}>Open in a new tab</Ext><button className="act" onClick={() => { click(); openDossier('contact'); }}>Contact</button></> });
const Contact = () => ({
  kicker: 'Final destination', title: 'Hire the driver',
  body: (
    <div className="sheet">
      <p className="big">{CONTACT_INFO.availability}. {CONTACT_INFO.response_time}.</p>
      <ul className="lines">
        <li><span>Email</span><a href={SOCIAL_LINKS.email}>{PERSONAL_INFO.email}</a></li>
        <li><span>LinkedIn</span><a href={SOCIAL_LINKS.linkedin} target="_blank" rel="noreferrer">{SOCIAL_LINKS.linkedin.replace(/^https:\/\/(www\.)?/, '')}</a></li>
        <li><span>GitHub</span><a href={SOCIAL_LINKS.github} target="_blank" rel="noreferrer">{SOCIAL_LINKS.github.replace('https://', '')}</a></li>
        <li><span>Location</span>{CONTACT_INFO.location}</li>
      </ul>
    </div>
  ),
  acts: <><Ext href={SOCIAL_LINKS.email} main>Send an email</Ext><Resume /></>,
});
const Secret = () => ({ kicker: 'You were not meant to find this', title: 'The lock-up', body: <div className="sheet"><p className="big">Things that did not fit on the résumé.</p><ul className="lines plain">{FUN_FACTS.map((f) => <li key={f}>{f}</li>)}</ul></div> });

const VIEWS = { project: Project, blacklist: Blacklist, career: Career, profile: Profile, education: Education, rapsheet: RapSheet, skills: Skills, resume: ResumeDoc, contact: Contact, secret: Secret };

const PAGE = { project: 'blacklist', blacklist: 'blacklist', career: 'career', profile: 'driver profile', education: 'education', rapsheet: 'rap sheet', skills: 'workshop', resume: 'résumé', contact: 'contact', secret: 'the lock up' }; // in blackletter
export default function Dossier() {
  const { type, id } = useGame((s) => s.dossier), back = useGame((s) => s.back), ref = useRef();
  const v = VIEWS[type]({ id }), place = type === 'project' && back !== 'menu' && placeOfProject(projectFor(id) ?? BLACKLIST.find((q) => q.title === id));
  useEffect(() => { ref.current.scrollTop = 0; ref.current.focus({ preventScroll: true }); }, [type, id]);
  return (
    <div className="dossier page" role="dialog" aria-modal="true" aria-label={v.title}>
      <div className="file" ref={ref} tabIndex={-1} key={`${type}${id}`}>
        <header className="top"><Gothic as="p">{PAGE[type]}</Gothic><h2 className="title">{v.title}</h2>{v.kicker && <p>{v.kicker}</p>}</header>
        {v.body}
      </div>
      <footer>{v.acts}{place && place !== id && <button className="act" onClick={() => { confirm(); setWaypoint(place); set({ mode: 'driving', dossier: null }); }}>Drive there</button>}
        <div className="hints back"><Hints list={[['Esc', back === 'driving' ? 'Back to Rockport' : 'Back', () => { click(); goBack(); }]]} /></div></footer>
    </div>
  );
}
